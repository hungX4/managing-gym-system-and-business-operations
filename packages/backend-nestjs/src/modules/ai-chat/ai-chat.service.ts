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
import { GoogleGenAI } from '@google/genai';
import { ConversationType, MessageSenderType, Role } from '@gym/shared';
import { Conversation } from 'src/modules/chat/entities/conversation.entity';
import { Message } from 'src/modules/chat/entities/message.entity';
import { SendAiMessageDto } from './dto/send-message.dto';
import { GetAiHistoryQueryDto } from './dto/get-history-query.dto';
import { getSystemPromptByRole } from './prompts/role-system-prompts';

@Injectable()
export class AiChatService {
    private readonly logger = new Logger(AiChatService.name);
    private readonly ai: GoogleGenAI | null;
    private readonly modelName: string;
    private readonly CONTEXT_MESSAGE_LIMIT = 15;

    constructor(
        @InjectRepository(Conversation)
        private readonly conversationRepo: Repository<Conversation>,

        @InjectRepository(Message)
        private readonly messageRepo: Repository<Message>,

        private readonly configService: ConfigService,
    ) {
        const apiKey = this.configService.get<string>('GEMINI_API_KEY');
        this.ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
        this.modelName = this.configService.get<string>('GEMINI_MODEL', 'gemini-2.5-flash');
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

        const historyContents = recentMessages.reverse().map((msg) => ({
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

        // 4. Gọi Gemini với System Prompt theo đúng Role từ JWT
        let replyText: string;
        try {
            const response = await this.ai.models.generateContent({
                model: this.modelName,
                contents: [
                    ...historyContents,
                    { role: 'user', parts: [{ text: userMessage.content }] },
                ],
                config: {
                    systemInstruction: getSystemPromptByRole(userRole),
                },
            });

            replyText =
                response.text?.trim() ||
                'Xin lỗi, hiện tôi chưa thể tạo câu trả lời. Bạn vui lòng thử lại sau.';
        } catch (error) {
            this.logger.error('Lỗi khi gọi Gemini API', error);
            throw new InternalServerErrorException('AI_SERVICE_UNAVAILABLE');
        }

        // 5. Lưu phản hồi của AI và cập nhật thời gian conversation
        const assistantMessage = await this.messageRepo.save(
            this.messageRepo.create({
                conversationId: conversation.conversationId,
                senderType: MessageSenderType.MODEL,
                senderId: null,
                content: replyText,
            }),
        );

        await this.conversationRepo.update(
            { conversationId: conversation.conversationId },
            { updatedAt: new Date() },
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
                createdAt: assistantMessage.createdAt,
            },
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
}
