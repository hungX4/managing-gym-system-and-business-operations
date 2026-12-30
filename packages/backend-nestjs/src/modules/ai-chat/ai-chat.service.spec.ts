import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConversationType } from '@gym/shared';
import { AiChatService } from './ai-chat.service';

describe('AiChatService (IDOR & Conversation Security)', () => {
    let service: AiChatService;
    let conversationRepo: any;
    let messageRepo: any;
    let toolsExecutor: any;
    let configService: any;

    beforeEach(() => {
        conversationRepo = {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn((x) => x),
            save: jest.fn(),
            remove: jest.fn(),
            update: jest.fn(),
        };
        messageRepo = {
            find: jest.fn(),
            findAndCount: jest.fn(),
            create: jest.fn((x) => x),
            save: jest.fn(),
        };
        toolsExecutor = { execute: jest.fn() };
        configService = { get: jest.fn(() => undefined) };

        service = new AiChatService(
            conversationRepo,
            messageRepo,
            toolsExecutor,
            configService,
        );
    });

    describe('deleteConversation (chống IDOR)', () => {
        it('chặn user B xóa cuộc trò chuyện thuộc về user A (403 Forbidden)', async () => {
            conversationRepo.findOne.mockResolvedValue({
                conversationId: 10,
                ownerId: '1',
                type: ConversationType.AI_ASSISTANT,
            });

            await expect(service.deleteConversation('2', 10)).rejects.toThrow(
                new ForbiddenException('FORBIDDEN_CONVERSATION_ACCESS'),
            );
            expect(conversationRepo.remove).not.toHaveBeenCalled();
        });

        it('ném 404 NotFound khi cuộc trò chuyện không tồn tại', async () => {
            conversationRepo.findOne.mockResolvedValue(null);

            await expect(service.deleteConversation('1', 999)).rejects.toThrow(
                new NotFoundException('CONVERSATION_NOT_FOUND'),
            );
            expect(conversationRepo.remove).not.toHaveBeenCalled();
        });

        it('cho phép đúng chủ sở hữu xóa cuộc trò chuyện của mình', async () => {
            const conv = {
                conversationId: 10,
                ownerId: '1',
                type: ConversationType.AI_ASSISTANT,
            };
            conversationRepo.findOne.mockResolvedValue(conv);
            conversationRepo.remove.mockResolvedValue(conv);

            const res = await service.deleteConversation('1', 10);

            expect(conversationRepo.remove).toHaveBeenCalledWith(conv);
            expect(res).toEqual({ deleted: true, conversationId: 10 });
        });
    });

    describe('getHistory (chống IDOR)', () => {
        it('chặn user B đọc lịch sử conversationId của user A (403 Forbidden)', async () => {
            conversationRepo.findOne.mockResolvedValue({
                conversationId: 10,
                ownerId: '1',
                type: ConversationType.AI_ASSISTANT,
            });

            await expect(
                service.getHistory('2', { conversationId: 10, page: 1, limit: 20 }),
            ).rejects.toThrow(new ForbiddenException('FORBIDDEN_CONVERSATION_ACCESS'));

            expect(messageRepo.findAndCount).not.toHaveBeenCalled();
        });

        it('ném 404 NotFound khi truyền conversationId không tồn tại', async () => {
            conversationRepo.findOne.mockResolvedValue(null);

            await expect(
                service.getHistory('1', { conversationId: 999, page: 1, limit: 20 }),
            ).rejects.toThrow(new NotFoundException('CONVERSATION_NOT_FOUND'));
        });

        it('trả về danh sách rỗng nếu user chưa từng có cuộc trò chuyện nào', async () => {
            conversationRepo.findOne.mockResolvedValue(null);

            const res = await service.getHistory('1', { page: 1, limit: 20 });

            expect(res.data).toEqual({ conversationId: null, messages: [] });
            expect(res.meta.total).toBe(0);
        });
    });

    describe('listConversation', () => {
        it('luôn lọc đúng ownerId của user hiện tại và loại AI_ASSISTANT', async () => {
            conversationRepo.find.mockResolvedValue([]);

            await service.listConversation('42');

            expect(conversationRepo.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { ownerId: '42', type: ConversationType.AI_ASSISTANT },
                    order: { updatedAt: 'DESC' },
                    take: 20,
                }),
            );
        });
    });
});
