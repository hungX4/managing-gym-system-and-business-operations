import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SendPtMessageDto {
    @IsString()
    @IsNotEmpty({ message: 'Nội dung tin nhắn không được để trống.' })
    @MaxLength(2000, { message: 'Tin nhắn tối đa 2000 ký tự.' })
    content!: string;
}
