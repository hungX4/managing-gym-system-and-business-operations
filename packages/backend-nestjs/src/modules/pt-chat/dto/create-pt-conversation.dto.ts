import { IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePtConversationDto {
    @IsOptional()
    @Type(() => String)
    @IsString()
    coachId?: string;

    @IsOptional()
    @Type(() => String)
    @IsString()
    memberId?: string;
}
