import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from 'src/modules/auth/auth.module';
import { ChatModule } from 'src/modules/chat/chat.module';
import { User } from 'src/modules/user/entities/user.entity';
import { PtChatController } from './pt-chat.controller';
import { PtChatService } from './pt-chat.service';
import { PtChatGateway } from './pt-chat.gateway';

@Module({
    imports: [AuthModule, ChatModule, TypeOrmModule.forFeature([User])],
    controllers: [PtChatController],
    providers: [PtChatService, PtChatGateway],
    exports: [PtChatService],
})
export class PtChatModule { }
