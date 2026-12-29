import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@gym/shared';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/modules/user/decorator/user.decorator';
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

    @Get('history')
    async getHistory(
        @CurrentUser('sub') userId: string,
        @Query() query: GetAiHistoryQueryDto,
    ) {
        return await this.aiChatService.getHistory(userId, query);
    }
}
