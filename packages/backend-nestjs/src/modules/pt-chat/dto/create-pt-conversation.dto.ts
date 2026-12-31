import { IsNotEmpty, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePtConversationDto {
    @Type(() => String)
    @IsString()
    @IsNotEmpty({ message: 'Vui lòng chọn huấn luyện viên.' })
    coachId!: string;
}
