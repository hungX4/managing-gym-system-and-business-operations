import { MessageSenderType } from '@gym/shared';
import axiosClient from '../axiosClient';

export interface AiChatMessage {
    messageId: number;
    senderType: MessageSenderType;
    content: string;
    metadata?: {
        toolsUsed?: string[];
    } | null;
    createdAt: string;
}

export interface SendAiMessageResponse {
    conversationId: number;
    userMessage: AiChatMessage;
    assistantMessage: AiChatMessage;
}

export interface AiChatHistoryMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface AiChatHistoryResult {
    conversationId: number | null;
    messages: AiChatMessage[];
    meta: AiChatHistoryMeta;
}

export const aiChatApi = {
    sendMessage: async (
        message: string,
        conversationId?: number,
    ): Promise<SendAiMessageResponse> => {
        return await axiosClient.post('/ai-chat/send', {
            message,
            ...(conversationId ? { conversationId } : {}),
        });
    },

    getHistory: async (params?: {
        conversationId?: number;
        page?: number;
        limit?: number;
    }): Promise<AiChatHistoryResult> => {
        const res: any = await axiosClient.get('/ai-chat/history', { params });

        // axiosClient trả về { items: { conversationId, messages }, meta } khi response có meta
        const payload = res?.items ?? res;
        return {
            conversationId: payload?.conversationId ?? null,
            messages: payload?.messages ?? [],
            meta: res?.meta ?? {
                page: params?.page ?? 1,
                limit: params?.limit ?? 20,
                total: 0,
                totalPages: 0,
            },
        };
    },
};
