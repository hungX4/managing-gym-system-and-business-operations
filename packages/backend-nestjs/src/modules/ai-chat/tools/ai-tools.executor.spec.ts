import { Role } from '@gym/shared';
import { AiToolsExecutor } from './ai-tools.executor';

describe('AiToolsExecutor (RBAC Execution & Query Guards)', () => {
    let executor: AiToolsExecutor;
    let packageRepo: any;
    let subscriptionRepo: any;
    let bookingRepo: any;
    let usageLogRepo: any;
    let trialLeadRepo: any;
    let salaryRepo: any;
    let coachProfileRepo: any;
    let revenueService: any;

    // Helper tạo mock QueryBuilder cho TypeORM
    const createMockQueryBuilder = (result: any[] = []) => {
        const qb: any = {
            leftJoinAndSelect: jest.fn().mockReturnThis(),
            innerJoinAndSelect: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            take: jest.fn().mockReturnThis(),
            getMany: jest.fn().mockResolvedValue(result),
        };
        return qb;
    };

    beforeEach(() => {
        packageRepo = { find: jest.fn().mockResolvedValue([]) };
        subscriptionRepo = { find: jest.fn().mockResolvedValue([]) };
        bookingRepo = { createQueryBuilder: jest.fn() };
        usageLogRepo = { find: jest.fn().mockResolvedValue([]) };
        trialLeadRepo = { createQueryBuilder: jest.fn(), find: jest.fn().mockResolvedValue([]) };
        salaryRepo = { find: jest.fn().mockResolvedValue([]) };
        coachProfileRepo = { createQueryBuilder: jest.fn() };
        revenueService = { getFullDashboardData: jest.fn() };

        executor = new AiToolsExecutor(
            packageRepo,
            subscriptionRepo,
            bookingRepo,
            usageLogRepo,
            trialLeadRepo,
            salaryRepo,
            coachProfileRepo,
            revenueService,
        );
    });

    it('chặn cứng MEMBER gọi getDailyRevenue và không chạm vào DB', async () => {
        const res = await executor.execute(
            'getDailyRevenue',
            { date: '2026-12-23' },
            { userId: '10', userRole: Role.MEMBER },
        );

        expect(res.error).toBe('FORBIDDEN');
        expect(subscriptionRepo.find).not.toHaveBeenCalled();
    });

    it('chặn cứng STAFF gọi getMonthlyRevenue và không gọi RevenueService', async () => {
        const res = await executor.execute(
            'getMonthlyRevenue',
            { month: 12, year: 2026 },
            { userId: '5', userRole: Role.STAFF },
        );

        expect(res.error).toBe('FORBIDDEN');
        expect(revenueService.getFullDashboardData).not.toHaveBeenCalled();
    });

    it('getMySchedule luôn lọc theo member_id từ JWT khi user là MEMBER', async () => {
        const qb = createMockQueryBuilder([]);
        bookingRepo.createQueryBuilder.mockReturnValue(qb);

        await executor.execute(
            'getMySchedule',
            { memberId: '999', startDate: '2026-12-23' }, // cố tình truyền memberId giả
            { userId: '42', userRole: Role.MEMBER },
        );

        expect(qb.where).toHaveBeenCalledWith('b.member_id = :userId', { userId: '42' });
        expect(qb.andWhere).toHaveBeenCalledWith('DATE(b.start_time) >= :startDate', {
            startDate: '2026-12-23',
        });
    });

    it('getMySchedule luôn lọc theo coach_id từ JWT khi user là COACH', async () => {
        const qb = createMockQueryBuilder([]);
        bookingRepo.createQueryBuilder.mockReturnValue(qb);

        await executor.execute(
            'getMySchedule',
            { startDate: 'sai-dinh-dang' },
            { userId: '7', userRole: Role.COACH },
        );

        expect(qb.where).toHaveBeenCalledWith('b.coach_id = :userId', { userId: '7' });
        // Ngày sai định dạng phải bị bỏ qua, không truyền vào query
        expect(qb.andWhere).not.toHaveBeenCalled();
    });

    it('getMyAttendanceHistory chặn limit tối đa 30 để tránh nổ token', async () => {
        await executor.execute(
            'getMyAttendanceHistory',
            { limit: 9999 },
            { userId: '42', userRole: Role.MEMBER },
        );

        expect(usageLogRepo.find).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { member: { userId: '42' } },
                take: 30,
            }),
        );
    });

    it('ADMIN gọi getMonthlyRevenue sẽ gọi RevenueService và trả đúng format gọn', async () => {
        revenueService.getFullDashboardData.mockResolvedValue({
            totalRevenue: 15000000,
            monthlyTarget: 800000000,
            growthRate: 25,
            employeeSales: [],
            detailedPackages: [],
            yearly: { revenueByType: { MEMBERSHIP: 15000000 } },
        });

        const res = await executor.execute(
            'getMonthlyRevenue',
            { month: 12, year: 2026 },
            { userId: '1', userRole: Role.ADMIN },
        );

        expect(revenueService.getFullDashboardData).toHaveBeenCalledWith(12, 2026);
        expect(res.totalRevenueVnd).toBe(15000000);
        expect(res.growthRatePercent).toBe(25);
    });
});
