import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class SendAiMessageDto {
    @IsString()
    @IsNotEmpty({ message: 'Nội dung tin nhắn không được để trống' })
    @MaxLength(2000, { message: 'Tin nhắn tối đa 2000 ký tự' })
    message!: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    conversationId?: number;
}
