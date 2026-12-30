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
    conversationTitle?: string | null;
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

export interface AiConversation {
    conversationId: number;
    title: string | null;
    createdAt: string;
    updatedAt: string;
}

export type AiStreamEvent =
    | { type: 'tool'; toolName: string }
    | { type: 'chunk'; text: string }
    | { type: 'done'; payload: SendAiMessageResponse }
    | { type: 'error'; message: string };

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

    getConversation: async (): Promise<AiConversation[]> => {
        return await axiosClient.get('/ai-chat/conversations');
    },

    createConversation: async (): Promise<AiConversation> => {
        return await axiosClient.post('/ai-chat/conversations');
    },

    deleteConversation: async (conversationId: number): Promise<{ deleted: boolean, conversationId: number }> => {
        return await axiosClient.delete(`/ai-chat/conversations/${conversationId}`);
    },

    sendMessageStream: async (
        message: string,
        conversationId: number | undefined,
        onEvent: (event: AiStreamEvent) => void,
    ): Promise<void> => {
        const baseURL = axiosClient.defaults.baseURL || 'http://localhost:3000/api/v1';

        const doFetch = (token: string | null) =>
            fetch(`${baseURL}/ai-chat/send-stream`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                credentials: 'include',
                body: JSON.stringify({
                    message,
                    ...(conversationId ? { conversationId } : {}),
                }),
            });

        let response = await doFetch(localStorage.getItem('accessToken'));

        // Nếu accessToken vừa hết hạn (401), thử refresh 1 lần rồi gọi lại
        if (response.status === 401) {
            const userId = localStorage.getItem('userId');
            if (userId) {
                const refreshed: any = await axiosClient.post(
                    '/auth/refresh',
                    { userId },
                    { withCredentials: true },
                );
                if (refreshed?.accessToken) {
                    localStorage.setItem('accessToken', refreshed.accessToken);
                    response = await doFetch(refreshed.accessToken);
                }
            }
        }

        if (!response.ok) {
            let errData: any = null;
            try {
                errData = await response.json();
            } catch {
                // ignore non-JSON error body
            }
            const err: any = new Error(errData?.message || 'AI_STREAM_ERROR');
            err.response = { status: response.status, data: errData };
            throw err;
        }

        if (!response.body) {
            throw new Error('ReadableStream không được hỗ trợ trên trình duyệt này.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

            // Mỗi gói SSE kết thúc bằng 2 dấu xuống dòng (\n\n)
            const frames = buffer.split('\n\n');
            // Phần tử cuối có thể chưa nhận đủ gói TCP -> giữ lại trong buffer cho lần đọc tiếp
            buffer = frames.pop() ?? '';

            for (const frame of frames) {
                const dataLines = frame
                    .split('\n')
                    .filter((line) => line.startsWith('data:'))
                    .map((line) => line.slice(5).trim());

                if (dataLines.length === 0) continue;

                const rawJson = dataLines.join('\n');
                try {
                    const parsed = JSON.parse(rawJson) as AiStreamEvent;
                    onEvent(parsed);
                } catch {
                    // bỏ qua frame không hợp lệ
                }
            }
        }
    },
};
