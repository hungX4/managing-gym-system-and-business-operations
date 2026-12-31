import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
    ConnectedSocket,
    MessageBody,
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Role } from '@gym/shared';
import { PtChatService } from './pt-chat.service';

interface SocketUser {
    userId: string;
    role: Role;
}

@WebSocketGateway({
    namespace: '/pt-chat',
    cors: {
        origin: 'http://localhost:5173',
        credentials: true,
    },
})
export class PtChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server!: Server;

    private readonly logger = new Logger(PtChatGateway.name);

    constructor(
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
        private readonly ptChatService: PtChatService,
    ) { }

    async handleConnection(client: Socket) {
        try {
            const token = this.extractToken(client);
            if (!token) {
                client.disconnect();
                return;
            }

            const payload: any = this.jwtService.verify(token, {
                secret: this.configService.get<string>('JWT_SECRET'),
            });

            const userId = String(payload.sub);
            const role = payload.roles as Role;

            if (![Role.MEMBER, Role.COACH].includes(role)) {
                client.disconnect();
                return;
            }

            client.data.user = { userId, role } as SocketUser;

            // Mỗi user join room riêng để nhận tin nhắn realtime ở mọi tab & cập nhật danh sách hội thoại
            await client.join(this.getUserRoom(userId));
            this.logger.log(`Socket connected: userId=${userId} (${role}), socketId=${client.id}`);
        } catch (error) {
            this.logger.warn(`Socket auth failed (${client.id}): ${(error as Error)?.message}`);
            client.disconnect();
        }
    }

    handleDisconnect(client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        if (user) {
            this.logger.log(`Socket disconnected: userId=${user.userId}, socketId=${client.id}`);
        }
    }

    @SubscribeMessage('send_message')
    async handleSendMessage(
        @ConnectedSocket() client: Socket,
        @MessageBody() payload: { conversationId: number; content: string },
    ) {
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            return { ok: false, error: 'UNAUTHORIZED' };
        }

        const conversationId = Number(payload?.conversationId);
        const content = typeof payload?.content === 'string' ? payload.content : '';

        if (!conversationId || !content.trim()) {
            return { ok: false, error: 'INVALID_PAYLOAD' };
        }

        try {
            const result = await this.ptChatService.saveMessage(
                user.userId,
                conversationId,
                content,
            );

            const eventData = {
                conversationId: result.conversationId,
                message: result.message,
            };

            // Phát tới cả người nhận và các tab khác của người gửi
            this.server.to(this.getUserRoom(result.recipientId)).emit('new_message', eventData);
            this.server.to(this.getUserRoom(user.userId)).emit('new_message', eventData);

            return { ok: true, ...eventData };
        } catch (error: any) {
            return {
                ok: false,
                error: error?.message || 'SEND_MESSAGE_FAILED',
            };
        }
    }

    @SubscribeMessage('typing')
    async handleTyping(
        @ConnectedSocket() client: Socket,
        @MessageBody() payload: { conversationId: number; isTyping: boolean },
    ) {
        const user = client.data.user as SocketUser | undefined;
        if (!user) return;

        const conversationId = Number(payload?.conversationId);
        if (!conversationId) return;

        try {
            const conv = await this.ptChatService.assertParticipant(user.userId, conversationId);
            const recipientId =
                String(conv.ownerId) === String(user.userId)
                    ? String(conv.peerId)
                    : String(conv.ownerId);

            this.server.to(this.getUserRoom(recipientId)).emit('partner_typing', {
                conversationId,
                userId: user.userId,
                isTyping: Boolean(payload?.isTyping),
            });
        } catch {
            // Bỏ qua sự kiện typing không hợp lệ
        }
    }

    private extractToken(client: Socket): string | null {
        const authToken = client.handshake.auth?.token;
        if (typeof authToken === 'string' && authToken.trim()) {
            return authToken.replace(/^Bearer\s+/i, '').trim();
        }

        const headerAuth = client.handshake.headers?.authorization;
        if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
            return headerAuth.slice(7).trim();
        }

        return null;
    }

    private getUserRoom(userId: string): string {
        return `user:${userId}`;
    }
}
