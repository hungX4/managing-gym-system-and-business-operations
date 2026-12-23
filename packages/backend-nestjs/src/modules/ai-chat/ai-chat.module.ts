import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatModule } from 'src/modules/chat/chat.module';
import { RevenueModule } from 'src/modules/revenue/revenue.module';
import { Package } from 'src/modules/subscription/entities/package.entity';
import { MemberSubscription } from 'src/modules/subscription/entities/member-subscription.entity';
import { Booking } from 'src/modules/booking/entities/booking.entity';
import { UsageLog } from 'src/modules/attendance/entities/usage-log.entity';
import { TrialLead } from 'src/modules/lead/entities/trial-lead.entity';
import { Salary } from 'src/modules/payroll/entities/salary.entity';
import { CoachProfile } from 'src/modules/user/entities/coachProfile.entity';
import { AiChatController } from './ai-chat.controller';
import { AiChatService } from './ai-chat.service';
import { AiToolsExecutor } from './tools/ai-tools.executor';

@Module({
    imports: [
        ChatModule,
        RevenueModule,
        TypeOrmModule.forFeature([
            Package,
            MemberSubscription,
            Booking,
            UsageLog,
            TrialLead,
            Salary,
            CoachProfile,
        ]),
    ],
    controllers: [AiChatController],
    providers: [AiChatService, AiToolsExecutor],
    exports: [AiChatService],
})
export class AiChatModule { }
