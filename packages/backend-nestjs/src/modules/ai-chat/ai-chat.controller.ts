import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { Role } from '@gym/shared';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/modules/user/decorator/user.decorator';
import { SkipTransform } from 'src/common/decorators/skip-transform.decorator';
import { AiChatService } from './ai-chat.service';
import { SendAiMessageDto } from './dto/send-message.dto';
import { GetAiHistoryQueryDto } from './dto/get-history-query.dto';
import { UserThrottlerGuard } from 'src/common/guards/user.throttler.guard';

@Controller('ai-chat')
@UseGuards(JwtAuthGuard)
export class AiChatController {
    constructor(private readonly aiChatService: AiChatService) { }
    @UseGuards(UserThrottlerGuard)
    @Post('send')
    async sendMessage(
        @CurrentUser('sub') userId: string,
        @CurrentUser('roles') userRole: Role,
        @Body() dto: SendAiMessageDto,
    ) {
        return await this.aiChatService.sendMessage(userId, userRole, dto);
    }

    @UseGuards(UserThrottlerGuard)
    @SkipTransform()
    @Post('send-stream')
    async sendMessageStream(
        @CurrentUser('sub') userId: string,
        @CurrentUser('roles') userRole: Role,
        @Body() dto: SendAiMessageDto,
        @Res() res: Response,
    ) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        const writeEvent = (event: unknown) => {
            res.write(`data: ${JSON.stringify(event)}\n\n`);
        };

        try {
            await this.aiChatService.sendMessageStream(userId, userRole, dto, writeEvent);
        } catch (error) {
            writeEvent({
                type: 'error',
                message: 'Trợ lý AI đang bận, vui lòng thử lại sau.',
            });
        } finally {
            res.end();
        }
    }

    @Get('history')
    async getHistory(
        @CurrentUser('sub') userId: string,
        @Query() query: GetAiHistoryQueryDto,
    ) {
        return await this.aiChatService.getHistory(userId, query);
    }

    @Get('conversations')
    async listConversation(@CurrentUser('sub') userId: string) {
        return await this.aiChatService.listConversation(userId);
    }

    @Post('conversations')
    async createConversation(@CurrentUser('sub') userId: string) {
        return await this.aiChatService.createConversation(userId);
    }

    @Delete('conversations/:id')
    async deleteConversation(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseIntPipe) conversationId: number) {
        return await this.aiChatService.deleteConversation(userId, conversationId);
    }
}
