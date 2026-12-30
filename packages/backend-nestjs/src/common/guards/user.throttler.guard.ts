import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";

@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
    protected async getTracker(req: Record<string, any>): Promise<string> {
        return req.user?.sub ? `user:${req.user.sub}` : req.ip;
    }

    protected errorMessage = 'Bạn đang gửi tin nhắn quá nhanh, vui lòng đợi 1 phút rồi thử lại.';
}