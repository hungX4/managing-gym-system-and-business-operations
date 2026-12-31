import { io, type Socket } from 'socket.io-client';
import { MessageSenderType, Role, type MemberSearchResponseDto } from '@gym/shared';
import axiosClient from '../axiosClient';

export interface PtPartner {
    userId: string;
    fullName: string;
    avatarUrl: string | null;
    role: Role;
}

export interface PtChatMessage {
    messageId: number;
    senderId: string | null;
    senderType?: MessageSenderType;
    content: string;
    createdAt: string;
}

export interface PtConversationItem {
    conversationId: number;
    partner: PtPartner | null;
    lastMessage?: {
        messageId: number;
        senderId: string | null;
        content: string;
        createdAt: string;
    } | null;
    updatedAt: string;
}

export interface PtMessagesResult {
    conversationId: number;
    messages: PtChatMessage[];
    meta: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export const ptChatApi = {
        openConversation: async (
            payload: { coachId?: string; memberId?: string },
        ): Promise<PtConversationItem> => {
            return await axiosClient.post('/pt-chat/conversations', payload);
        },

            searchMembers: async (keyword: string): Promise<MemberSearchResponseDto[]> => {
                return await axiosClient.get('/user/search', { params: { keyword } });
            },

                getConversations: async (): Promise<PtConversationItem[]> => {
                    return await axiosClient.get('/pt-chat/conversations');
                },

                    getMessages: async (
                        conversationId: number,
                        params?: { page?: number; limit?: number },
                    ): Promise<PtMessagesResult> => {
                        const res: any = await axiosClient.get(
                            `/pt-chat/conversations/${conversationId}/messages`,
                            { params },
                        );
                        const payload = res?.items ?? res;
                        return {
                            conversationId: payload?.conversationId ?? conversationId,
                            messages: payload?.messages ?? [],
                            meta: res?.meta ?? {
                                page: params?.page ?? 1,
                                limit: params?.limit ?? 20,
                                total: 0,
                                totalPages: 0,
                            },
                        };
                    },

                        sendMessageRest: async (
                            conversationId: number,
                            content: string,
                        ): Promise<{ conversationId: number; message: PtChatMessage }> => {
                            return await axiosClient.post(
                                `/pt-chat/conversations/${conversationId}/messages`,
                                { content },
                            );
                        },
};

    export function createPtChatSocket(): Socket {
        const apiBase = axiosClient.defaults.baseURL || 'http://localhost:3000/api/v1';
const serverOrigin = apiBase.replace(/\/api\/v1\/?$/, '');

return io(`${serverOrigin}/pt-chat`, {
    // Dùng callback để mỗi lần reconnect đều đọc accessToken mới nhất sau khi axiosClient refresh
    auth: (cb) => {
        cb({ token: localStorage.getItem('accessToken') });
    },
    withCredentials: true,
    transports: ['websocket', 'polling'],
});
}
