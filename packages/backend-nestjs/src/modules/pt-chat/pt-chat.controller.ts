import {
    Body,
    Controller,
    Get,
    Param,
    ParseIntPipe,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { Role } from '@gym/shared';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/modules/auth/guards/roles.guad.guard';
import { Roles } from 'src/modules/auth/decorator/roles.decorator';
import { CurrentUser } from 'src/modules/user/decorator/user.decorator';
import { PtChatService } from './pt-chat.service';
import { CreatePtConversationDto } from './dto/create-pt-conversation.dto';
import { SendPtMessageDto } from './dto/send-pt-message.dto';
import { GetPtMessagesQueryDto } from './dto/get-pt-messages-query.dto';

@Controller('pt-chat')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PtChatController {
    constructor(private readonly ptChatService: PtChatService) { }

    // Hội viên mở phòng với HLV (coachId) hoặc HLV mở phòng với Hội viên (memberId)
    @Post('conversations')
    @Roles(Role.MEMBER, Role.COACH)
    async openConversation(
        @CurrentUser('sub') userId: string,
        @CurrentUser('roles') userRole: Role,
        @Body() dto: CreatePtConversationDto,
    ) {
        return await this.ptChatService.openConversation(userId, userRole, dto);
    }

    // Lấy danh sách phòng chat PT–Member của chính mình (Member hoặc Coach)
    @Get('conversations')
    @Roles(Role.MEMBER, Role.COACH)
    async listMyConversations(@CurrentUser('sub') userId: string) {
        return await this.ptChatService.listMyConversations(userId);
    }

    // Lấy lịch sử tin nhắn của 1 phòng chat (có phân trang & kiểm tra quyền tham gia)
    @Get('conversations/:id/messages')
    @Roles(Role.MEMBER, Role.COACH)
    async getMessages(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseIntPipe) conversationId: number,
        @Query() query: GetPtMessagesQueryDto,
    ) {
        return await this.ptChatService.getMessages(userId, conversationId, query);
    }

    // Gửi tin nhắn qua REST (dùng để test hoặc fallback khi chưa bật Socket.IO)
    @Post('conversations/:id/messages')
    @Roles(Role.MEMBER, Role.COACH)
    async sendMessage(
        @CurrentUser('sub') userId: string,
        @Param('id', ParseIntPipe) conversationId: number,
        @Body() dto: SendPtMessageDto,
    ) {
        return await this.ptChatService.saveMessage(userId, conversationId, dto.content);
    }
}
