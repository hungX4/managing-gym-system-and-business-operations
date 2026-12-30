import {
    ForbiddenException,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GoogleGenAI, type Content, type Part } from '@google/genai';
import { ConversationType, MessageSenderType, Role } from '@gym/shared';
import { Conversation } from 'src/modules/chat/entities/conversation.entity';
import { Message } from 'src/modules/chat/entities/message.entity';
import { SendAiMessageDto } from './dto/send-message.dto';
import { GetAiHistoryQueryDto } from './dto/get-history-query.dto';
import { getSystemPromptByRole } from './prompts/role-system-prompts';
import { getToolDeclarationsForRole } from './tools/ai-tools.registry';
import { AiToolsExecutor } from './tools/ai-tools.executor';

export type AiStreamEvent =
    | { type: 'tool'; toolName: string }
    | { type: 'chunk'; text: string }
    | { type: 'done'; payload: Record<string, any> }
    | { type: 'error'; message: string };

@Injectable()
export class AiChatService {
    private readonly logger = new Logger(AiChatService.name);
    private readonly ai: GoogleGenAI | null;
    private readonly modelName: string;
    private readonly CONTEXT_MESSAGE_LIMIT = 15;
    private readonly MAX_TOOL_ROUNDS = 4;

    constructor(
        @InjectRepository(Conversation)
        private readonly conversationRepo: Repository<Conversation>,

        @InjectRepository(Message)
        private readonly messageRepo: Repository<Message>,

        private readonly toolsExecutor: AiToolsExecutor,
        private readonly configService: ConfigService,
    ) {
        const apiKey = this.configService.get<string>('GEMINI_API_KEY');
        this.ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
        this.modelName = this.configService.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    }

    async sendMessage(userId: string, userRole: Role, dto: SendAiMessageDto) {
        if (!this.ai) {
            throw new InternalServerErrorException('GEMINI_API_KEY_MISSING');
        }

        // 1. Lấy hoặc tạo conversation AI mặc định cho user
        const conversation = await this.resolveAiConversation(userId, dto.conversationId);

        // 2. Lấy các tin nhắn gần nhất làm ngữ cảnh trước khi lưu tin nhắn mới
        const recentMessages = await this.messageRepo.find({
            where: { conversationId: conversation.conversationId },
            order: { createdAt: 'DESC', messageId: 'DESC' },
            take: this.CONTEXT_MESSAGE_LIMIT,
        });

        const contents: Content[] = recentMessages.reverse().map((msg) => ({
            role: msg.senderType === MessageSenderType.USER ? 'user' : 'model',
            parts: [{ text: msg.content }],
        }));

        // 3. Lưu tin nhắn của user vào DB
        const userMessage = await this.messageRepo.save(
            this.messageRepo.create({
                conversationId: conversation.conversationId,
                senderType: MessageSenderType.USER,
                senderId: userId,
                content: dto.message.trim(),
            }),
        );

        contents.push({
            role: 'user',
            parts: [{ text: userMessage.content }],
        });

        // 4. Gọi Gemini với System Prompt & Tools đã lọc theo Role từ JWT (vòng lặp Function Calling)
        const roleToolDeclarations = getToolDeclarationsForRole(userRole);
        const systemInstruction = getSystemPromptByRole(userRole);
        const toolsUsed = new Set<string>();

        let replyText = '';
        try {
            for (let round = 0; round < this.MAX_TOOL_ROUNDS; round++) {
                const response = await this.ai.models.generateContent({
                    model: this.modelName,
                    contents,
                    config: {
                        systemInstruction,
                        tools:
                            roleToolDeclarations.length > 0
                                ? [{ functionDeclarations: roleToolDeclarations }]
                                : undefined,
                    },
                });

                const functionCalls = response.functionCalls;
                if (!functionCalls || functionCalls.length === 0) {
                    replyText = response.text?.trim() || '';
                    break;
                }

                // Lưu nguyên turn của model (giữ thoughtSignature / functionCall parts)
                const modelContent = response.candidates?.[0]?.content;
                if (modelContent) {
                    contents.push(modelContent);
                } else {
                    contents.push({
                        role: 'model',
                        parts: functionCalls.map((call) => ({
                            functionCall: {
                                id: call.id,
                                name: call.name,
                                args: call.args,
                            },
                        })),
                    });
                }

                // Thực thi từng tool qua lớp bảo mật 2 (AiToolsExecutor)
                const responseParts: Part[] = [];
                for (const call of functionCalls) {
                    const toolName = call.name ?? '';
                    toolsUsed.add(toolName);

                    const result = await this.toolsExecutor.execute(
                        toolName,
                        call.args as Record<string, any> | undefined,
                        { userId, userRole },
                    );

                    responseParts.push({
                        functionResponse: {
                            id: call.id,
                            name: toolName,
                            response: { result },
                        },
                    });
                }

                contents.push({
                    role: 'user',
                    parts: responseParts,
                });
            }

            if (!replyText) {
                replyText =
                    'Xin lỗi, hiện tôi chưa thể tổng hợp câu trả lời. Bạn vui lòng thử lại sau.';
            }
        } catch (error) {
            this.logger.error('Lỗi khi gọi Gemini API / Function Calling', error);
            throw new InternalServerErrorException('AI_SERVICE_UNAVAILABLE');
        }

        // 5. Lưu phản hồi của AI (kèm metadata toolsUsed) và cập nhật thời gian conversation
        const metadata = toolsUsed.size > 0 ? { toolsUsed: Array.from(toolsUsed) } : null;

        const assistantMessage = await this.messageRepo.save(
            this.messageRepo.create({
                conversationId: conversation.conversationId,
                senderType: MessageSenderType.MODEL,
                senderId: null,
                content: replyText,
                metadata,
            }),
        );

        const isDefaultTitle = !conversation.title
            || conversation.title === 'Trợ lý AI Gym'
            || conversation.title === 'Cuộc trò chuyện mới';

        let nextTitle: string | undefined;

        if (isDefaultTitle) {
            nextTitle = userMessage.content.length > 50 ?
                `${userMessage.content.slice(0, 50)}...` : userMessage.content;
        }

        const udpatePayload: Partial<Conversation> = {
            updatedAt: new Date()
        }

        if (nextTitle) {
            udpatePayload.title = nextTitle;
        }

        await this.conversationRepo.update(
            { conversationId: conversation.conversationId },
            udpatePayload,
        );

        return {
            conversationId: conversation.conversationId,
            userMessage: {
                messageId: userMessage.messageId,
                senderType: userMessage.senderType,
                content: userMessage.content,
                createdAt: userMessage.createdAt,
            },
            assistantMessage: {
                messageId: assistantMessage.messageId,
                senderType: assistantMessage.senderType,
                content: assistantMessage.content,
                metadata: assistantMessage.metadata ?? null,
                createdAt: assistantMessage.createdAt,
            },
            conversationTitle: nextTitle ?? conversation.title
        };
    }

    async getHistory(userId: string, query: GetAiHistoryQueryDto) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;

        let conversation: Conversation | null;
        if (query.conversationId) {
            conversation = await this.conversationRepo.findOne({
                where: {
                    conversationId: query.conversationId,
                    type: ConversationType.AI_ASSISTANT,
                },
            });

            if (!conversation) {
                throw new NotFoundException('CONVERSATION_NOT_FOUND');
            }
            if (String(conversation.ownerId) !== String(userId)) {
                throw new ForbiddenException('FORBIDDEN_CONVERSATION_ACCESS');
            }
        } else {
            conversation = await this.conversationRepo.findOne({
                where: {
                    ownerId: userId,
                    type: ConversationType.AI_ASSISTANT,
                },
                order: { updatedAt: 'DESC' },
            });
        }

        if (!conversation) {
            return {
                data: {
                    conversationId: null,
                    messages: [],
                },
                meta: {
                    page,
                    limit,
                    total: 0,
                    totalPages: 0,
                },
            };
        }

        const [messages, total] = await this.messageRepo.findAndCount({
            where: { conversationId: conversation.conversationId },
            order: { createdAt: 'DESC', messageId: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return {
            data: {
                conversationId: conversation.conversationId,
                messages: messages.reverse().map((msg) => ({
                    messageId: msg.messageId,
                    senderType: msg.senderType,
                    content: msg.content,
                    metadata: msg.metadata ?? null,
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

    private async resolveAiConversation(
        userId: string,
        conversationId?: number,
    ): Promise<Conversation> {
        if (conversationId) {
            const existing = await this.conversationRepo.findOne({
                where: {
                    conversationId,
                    type: ConversationType.AI_ASSISTANT,
                },
            });

            if (!existing) {
                throw new NotFoundException('CONVERSATION_NOT_FOUND');
            }
            if (String(existing.ownerId) !== String(userId)) {
                throw new ForbiddenException('FORBIDDEN_CONVERSATION_ACCESS');
            }
            return existing;
        }

        let defaultConversation = await this.conversationRepo.findOne({
            where: {
                ownerId: userId,
                type: ConversationType.AI_ASSISTANT,
            },
            order: { updatedAt: 'DESC' },
        });

        if (!defaultConversation) {
            defaultConversation = await this.conversationRepo.save(
                this.conversationRepo.create({
                    type: ConversationType.AI_ASSISTANT,
                    ownerId: userId,
                    peerId: null,
                    title: 'Trợ lý AI Gym',
                }),
            );
        }

        return defaultConversation;
    }

    async listConversation(userId: string) {
        return await this.conversationRepo.find({
            where: { ownerId: userId, type: ConversationType.AI_ASSISTANT },
            order: { updatedAt: 'DESC' },
            take: 20,
            select: ['conversationId', 'title', 'createdAt', 'updatedAt']
        })
    }

    async createConversation(userId: string) {
        const created = await this.conversationRepo.save(
            this.conversationRepo.create({
                type: ConversationType.AI_ASSISTANT,
                ownerId: userId,
                peerId: null,
                title: 'Cuộc trò chuyện mới'
            }),
        );

        return {
            conversationId: created.conversationId,
            title: created.title,
            createdAt: created.createdAt,
            updatedAt: created.updatedAt
        };
    }

    async deleteConversation(userId: string, conversationId: number) {
        const conv = await this.conversationRepo.findOne({
            where: { conversationId, type: ConversationType.AI_ASSISTANT },
        });

        if (!conv) throw new NotFoundException('CONVERSATION_NOT_FOUND');

        if (String(conv.ownerId) !== String(userId)) {
            throw new ForbiddenException('FORBIDDEN_CONVERSATION_ACCESS')
        };

        await this.conversationRepo.remove(conv);
        return { deleted: true, conversationId }
    }

    async sendMessageStream(
        userId: string,
        userRole: Role,
        dto: SendAiMessageDto,
        onEvent: (event: AiStreamEvent) => void,
    ) {
        if (!this.ai) {
            throw new InternalServerErrorException('GEMINI_API_KEY_MISSING');
        }

        const conversation = await this.resolveAiConversation(userId, dto.conversationId);
        const recentMessages = await this.messageRepo.find({
            where: { conversationId: conversation.conversationId },
            order: { createdAt: 'DESC', messageId: 'DESC' },
            take: this.CONTEXT_MESSAGE_LIMIT,
        });

        const contents: Content[] = recentMessages.reverse().map((msg) => ({
            role: msg.senderType === MessageSenderType.USER ? 'user' : 'model',
            parts: [{ text: msg.content }],
        }));

        const userMessage = await this.messageRepo.save(
            this.messageRepo.create({
                conversationId: conversation.conversationId,
                senderType: MessageSenderType.USER,
                senderId: userId,
                content: dto.message.trim(),
            }),
        );

        contents.push({
            role: 'user',
            parts: [{ text: userMessage.content }],
        });

        const roleToolDeclarations = getToolDeclarationsForRole(userRole);
        const systemInstruction = getSystemPromptByRole(userRole);
        const toolsUsed = new Set<string>();
        let replyText = '';

        try {
            for (let round = 0; round < this.MAX_TOOL_ROUNDS; round++) {
                const stream = await this.ai.models.generateContentStream({
                    model: this.modelName,
                    contents,
                    config: {
                        systemInstruction,
                        tools:
                            roleToolDeclarations.length > 0
                                ? [{ functionDeclarations: roleToolDeclarations }]
                                : undefined,
                    },
                });

                const collectedCalls: any[] = [];
                let modelContent: Content | undefined;

                for await (const chunk of stream) {
                    if (chunk.text) {
                        replyText += chunk.text;
                        onEvent({ type: 'chunk', text: chunk.text });
                    }
                    if (chunk.functionCalls && chunk.functionCalls.length > 0) {
                        collectedCalls.push(...chunk.functionCalls);
                        if (chunk.candidates?.[0]?.content) {
                            modelContent = chunk.candidates[0].content;
                        }
                    }
                }

                if (collectedCalls.length === 0) {
                    break;
                }

                contents.push(
                    modelContent ?? {
                        role: 'model',
                        parts: collectedCalls.map((call) => ({
                            functionCall: {
                                id: call.id,
                                name: call.name,
                                args: call.args,
                            },
                        })),
                    },
                );

                const responseParts: Part[] = [];
                for (const call of collectedCalls) {
                    const toolName = call.name ?? '';
                    toolsUsed.add(toolName);
                    onEvent({ type: 'tool', toolName });

                    const result = await this.toolsExecutor.execute(
                        toolName,
                        call.args as Record<string, any> | undefined,
                        { userId, userRole },
                    );

                    responseParts.push({
                        functionResponse: {
                            id: call.id,
                            name: toolName,
                            response: { result },
                        },
                    });
                }

                contents.push({
                    role: 'user',
                    parts: responseParts,
                });
            }

            if (!replyText.trim()) {
                replyText =
                    'Xin lỗi, hiện tôi chưa thể tổng hợp câu trả lời. Bạn vui lòng thử lại sau.';
                onEvent({ type: 'chunk', text: replyText });
            }
        } catch (error) {
            this.logger.error('Lỗi khi gọi Gemini API Stream / Function Calling', error);
            throw new InternalServerErrorException('AI_SERVICE_UNAVAILABLE');
        }

        // Lưu phản hồi của AI và cập nhật auto-title
        const metadata = toolsUsed.size > 0 ? { toolsUsed: Array.from(toolsUsed) } : null;

        const assistantMessage = await this.messageRepo.save(
            this.messageRepo.create({
                conversationId: conversation.conversationId,
                senderType: MessageSenderType.MODEL,
                senderId: null,
                content: replyText,
                metadata,
            }),
        );

        const isDefaultTitle =
            !conversation.title ||
            conversation.title === 'Trợ lý AI Gym' ||
            conversation.title === 'Cuộc trò chuyện mới';

        let nextTitle: string | undefined;
        if (isDefaultTitle) {
            nextTitle =
                userMessage.content.length > 50
                    ? `${userMessage.content.slice(0, 50)}...`
                    : userMessage.content;
        }

        const updatePayload: Partial<Conversation> = { updatedAt: new Date() };
        if (nextTitle) {
            updatePayload.title = nextTitle;
        }

        await this.conversationRepo.update(
            { conversationId: conversation.conversationId },
            updatePayload,
        );

        onEvent({
            type: 'done',
            payload: {
                conversationId: conversation.conversationId,
                conversationTitle: nextTitle ?? conversation.title,
                userMessage: {
                    messageId: userMessage.messageId,
                    senderType: userMessage.senderType,
                    content: userMessage.content,
                    createdAt: userMessage.createdAt,
                },
                assistantMessage: {
                    messageId: assistantMessage.messageId,
                    senderType: assistantMessage.senderType,
                    content: assistantMessage.content,
                    metadata: assistantMessage.metadata ?? null,
                    createdAt: assistantMessage.createdAt,
                },
            },
        });
    }
}
