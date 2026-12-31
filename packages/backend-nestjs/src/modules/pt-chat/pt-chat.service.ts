import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConversationType, MessageSenderType, Role } from '@gym/shared';
import { Conversation } from 'src/modules/chat/entities/conversation.entity';
import { Message } from 'src/modules/chat/entities/message.entity';
import { User } from 'src/modules/user/entities/user.entity';
import { GetPtMessagesQueryDto } from './dto/get-pt-messages-query.dto';

@Injectable()
export class PtChatService {
    constructor(
        @InjectRepository(Conversation)
        private readonly conversationRepo: Repository<Conversation>,

        @InjectRepository(Message)
        private readonly messageRepo: Repository<Message>,

        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
    ) { }

    async openConversation(
        currentUserId: string,
        currentUserRole: Role,
        dto: { coachId?: string; memberId?: string },
    ) {
        let memberId: string;
        let coachId: string;
        let partner: User;

        if (currentUserRole === Role.MEMBER) {
            if (!dto.coachId) {
                throw new BadRequestException('COACH_ID_REQUIRED');
            }
            if (String(currentUserId) === String(dto.coachId)) {
                throw new BadRequestException('CANNOT_CHAT_WITH_YOURSELF');
            }
            const coach = await this.userRepo.findOne({
                where: { userId: dto.coachId, role: Role.COACH, status: true },
            });
            if (!coach) {
                throw new NotFoundException('COACH_NOT_FOUND');
            }
            memberId = currentUserId;
            coachId = dto.coachId;
            partner = coach;
        } else if (currentUserRole === Role.COACH) {
            if (!dto.memberId) {
                throw new BadRequestException('MEMBER_ID_REQUIRED');
            }
            if (String(currentUserId) === String(dto.memberId)) {
                throw new BadRequestException('CANNOT_CHAT_WITH_YOURSELF');
            }
            const member = await this.userRepo.findOne({
                where: { userId: dto.memberId, role: Role.MEMBER, status: true },
            });
            if (!member) {
                throw new NotFoundException('MEMBER_NOT_FOUND');
            }
            memberId = dto.memberId;
            coachId = currentUserId;
            partner = member;
        } else {
            throw new ForbiddenException('ROLE_NOT_ALLOWED_FOR_PT_CHAT');
        }

        // Quy ước cứng: luôn lưu ownerId = memberId, peerId = coachId để cả 2 chiều dùng chung 1 phòng duy nhất
        let conversation = await this.conversationRepo.findOne({
            where: {
                type: ConversationType.PT_MEMBER,
                ownerId: memberId,
                peerId: coachId,
            },
            relations: ['owner', 'peer'],
        });

        if (!conversation) {
            const created = await this.conversationRepo.save(
                this.conversationRepo.create({
                    type: ConversationType.PT_MEMBER,
                    ownerId: memberId,
                    peerId: coachId,
                    title: partner.fullName,
                }),
            );

            conversation = await this.conversationRepo.findOne({
                where: { conversationId: created.conversationId },
                relations: ['owner', 'peer'],
            });
        }

        return {
            conversationId: conversation!.conversationId,
            partner: {
                userId: String(partner.userId),
                fullName: partner.fullName,
                avatarUrl: partner.avatarUrl ?? null,
                role: partner.role,
            },
            createdAt: conversation!.createdAt,
            updatedAt: conversation!.updatedAt,
        };
    }

    async listMyConversations(userId: string) {
        const conversations = await this.conversationRepo
            .createQueryBuilder('c')
            .leftJoinAndSelect('c.owner', 'owner')
            .leftJoinAndSelect('c.peer', 'peer')
            .where('c.type = :type', { type: ConversationType.PT_MEMBER })
            .andWhere('(c.owner_id = :userId OR c.peer_id = :userId)', { userId })
            .orderBy('c.updatedAt', 'DESC')
            .take(30)
            .getMany();

        const results = await Promise.all(
            conversations.map(async (conv) => {
                const isOwner = String(conv.ownerId) === String(userId);
                const partnerUser = isOwner ? conv.peer : conv.owner;

                const lastMessage = await this.messageRepo.findOne({
                    where: { conversationId: conv.conversationId },
                    order: { createdAt: 'DESC', messageId: 'DESC' },
                });

                return {
                    conversationId: conv.conversationId,
                    partner: partnerUser
                        ? {
                              userId: String(partnerUser.userId),
                              fullName: partnerUser.fullName,
                              avatarUrl: partnerUser.avatarUrl ?? null,
                              role: partnerUser.role,
                          }
                        : null,
                    lastMessage: lastMessage
                        ? {
                              messageId: lastMessage.messageId,
                              senderId: lastMessage.senderId ? String(lastMessage.senderId) : null,
                              content: lastMessage.content,
                              createdAt: lastMessage.createdAt,
                          }
                        : null,
                    updatedAt: conv.updatedAt,
                };
            }),
        );

        return results;
    }

    async getMessages(userId: string, conversationId: number, query: GetPtMessagesQueryDto) {
        await this.assertParticipant(userId, conversationId);

        const page = query.page ?? 1;
        const limit = query.limit ?? 20;

        const [messages, total] = await this.messageRepo.findAndCount({
            where: { conversationId },
            order: { createdAt: 'DESC', messageId: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return {
            data: {
                conversationId,
                messages: messages.reverse().map((msg) => ({
                    messageId: msg.messageId,
                    senderId: msg.senderId ? String(msg.senderId) : null,
                    senderType: msg.senderType,
                    content: msg.content,
                    createdAt: msg.createdAt,
                })),
            },
            meta: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    async saveMessage(userId: string, conversationId: number, rawContent: string) {
        const conv = await this.assertParticipant(userId, conversationId);

        const content = rawContent.trim();
        if (!content) {
            throw new BadRequestException('EMPTY_MESSAGE');
        }

        const saved = await this.messageRepo.save(
            this.messageRepo.create({
                conversationId,
                senderType: MessageSenderType.USER,
                senderId: userId,
                content,
            }),
        );

        await this.conversationRepo.update(
            { conversationId },
            { updatedAt: new Date() },
        );

        const recipientId =
            String(conv.ownerId) === String(userId)
                ? String(conv.peerId)
                : String(conv.ownerId);

        return {
            conversationId,
            recipientId,
            message: {
                messageId: saved.messageId,
                senderId: saved.senderId ? String(saved.senderId) : null,
                senderType: saved.senderType,
                content: saved.content,
                createdAt: saved.createdAt,
            },
        };
    }

    async assertParticipant(userId: string, conversationId: number): Promise<Conversation> {
        const conv = await this.conversationRepo.findOne({
            where: {
                conversationId,
                type: ConversationType.PT_MEMBER,
            },
        });

        if (!conv) {
            throw new NotFoundException('CONVERSATION_NOT_FOUND');
        }

        const isParticipant =
            String(conv.ownerId) === String(userId) ||
            String(conv.peerId) === String(userId);

        if (!isParticipant) {
            throw new ForbiddenException('FORBIDDEN_CONVERSATION_ACCESS');
        }

        return conv;
    }
}
