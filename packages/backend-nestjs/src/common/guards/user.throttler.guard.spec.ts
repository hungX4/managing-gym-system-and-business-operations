import { UserThrottlerGuard } from './user.throttler.guard';

describe('UserThrottlerGuard (Per-User Rate Limit Tracker)', () => {
    let guard: UserThrottlerGuard;

    beforeEach(() => {
        // Tạo instance trực tiếp để test riêng logic getTracker
        guard = Object.create(UserThrottlerGuard.prototype);
    });

    it('dùng user:<subId> khi request đã xác thực JWT (tránh khóa nhầm chung Wi-Fi)', async () => {
        const trackerA = await (guard as any).getTracker({
            user: { sub: '42' },
            ip: '192.168.1.10',
        });
        const trackerB = await (guard as any).getTracker({
            user: { sub: '99' },
            ip: '192.168.1.10', // cùng IP Wi-Fi phòng gym
        });

        expect(trackerA).toBe('user:42');
        expect(trackerB).toBe('user:99');
        expect(trackerA).not.toBe(trackerB);
    });

    it('fallback về req.ip khi request chưa đăng nhập', async () => {
        const tracker = await (guard as any).getTracker({
            ip: '203.0.113.5',
        });

        expect(tracker).toBe('203.0.113.5');
    });
});
