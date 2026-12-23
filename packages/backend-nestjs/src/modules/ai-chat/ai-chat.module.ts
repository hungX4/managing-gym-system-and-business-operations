import { Module } from '@nestjs/common';
import { ChatModule } from 'src/modules/chat/chat.module';
import { AiChatController } from './ai-chat.controller';
import { AiChatService } from './ai-chat.service';

@Module({
    imports: [ChatModule],
    controllers: [AiChatController],
    providers: [AiChatService],
    exports: [AiChatService],
})
export class AiChatModule { }
