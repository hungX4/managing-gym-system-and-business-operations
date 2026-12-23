import { Role } from '@gym/shared';
import {
    AI_TOOL_DEFINITIONS,
    getToolDeclarationsForRole,
    isToolAllowedForRole,
} from './ai-tools.registry';

describe('AI Tools Registry (RBAC Layer 1 & Layer 2)', () => {
    const getToolNames = (role: Role) =>
        getToolDeclarationsForRole(role).map((decl) => decl.name);

    describe('Layer 1: getToolDeclarationsForRole', () => {
        it('MEMBER chỉ được thấy đúng 5 tool cá nhân/công khai, không thấy tool quản trị hay lương', () => {
            const tools = getToolNames(Role.MEMBER);

            expect(tools).toEqual(
                expect.arrayContaining([
                    'getAvailablePackages',
                    'getCoachesList',
                    'getMySubscriptions',
                    'getMySchedule',
                    'getMyAttendanceHistory',
                ]),
            );
            expect(tools).toHaveLength(5);

            // Tuyệt đối không có tool nhạy cảm
            expect(tools).not.toContain('getDailyRevenue');
            expect(tools).not.toContain('getMonthlyRevenue');
            expect(tools).not.toContain('getTrialLeadsSummary');
            expect(tools).not.toContain('getCheckinLogsByDate');
            expect(tools).not.toContain('getMySalary');
        });

        it('COACH thấy lịch dạy & lương cá nhân, nhưng không thấy doanh thu hay trial leads', () => {
            const tools = getToolNames(Role.COACH);

            expect(tools).toContain('getMySchedule');
            expect(tools).toContain('getMySalary');
            expect(tools).not.toContain('getDailyRevenue');
            expect(tools).not.toContain('getMonthlyRevenue');
            expect(tools).not.toContain('getTrialLeadsSummary');
            expect(tools).not.toContain('getCheckinLogsByDate');
        });

        it('STAFF thấy check-in & trial leads, nhưng không thấy doanh thu', () => {
            const tools = getToolNames(Role.STAFF);

            expect(tools).toContain('getCheckinLogsByDate');
            expect(tools).toContain('getTrialLeadsSummary');
            expect(tools).toContain('getMySalary');
            expect(tools).not.toContain('getDailyRevenue');
            expect(tools).not.toContain('getMonthlyRevenue');
        });

        it('ADMIN được thấy các tool doanh thu, vận hành và lương cá nhân', () => {
            const tools = getToolNames(Role.ADMIN);

            expect(tools).toContain('getDailyRevenue');
            expect(tools).toContain('getMonthlyRevenue');
            expect(tools).toContain('getTrialLeadsSummary');
            expect(tools).toContain('getCheckinLogsByDate');
            expect(tools).toContain('getMySalary');
        });
    });

    describe('Layer 2: isToolAllowedForRole', () => {
        it('chặn MEMBER gọi tool doanh thu hoặc leads', () => {
            expect(isToolAllowedForRole('getDailyRevenue', Role.MEMBER)).toBe(false);
            expect(isToolAllowedForRole('getMonthlyRevenue', Role.MEMBER)).toBe(false);
            expect(isToolAllowedForRole('getTrialLeadsSummary', Role.MEMBER)).toBe(false);
        });

        it('chặn tên tool bịa đặt / không tồn tại với mọi role', () => {
            for (const role of Object.values(Role)) {
                expect(isToolAllowedForRole('deleteAllUsers', role)).toBe(false);
                expect(isToolAllowedForRole('', role)).toBe(false);
            }
        });

        it('cho phép đúng role gọi đúng tool', () => {
            expect(isToolAllowedForRole('getDailyRevenue', Role.ADMIN)).toBe(true);
            expect(isToolAllowedForRole('getTrialLeadsSummary', Role.STAFF)).toBe(true);
            expect(isToolAllowedForRole('getMySchedule', Role.COACH)).toBe(true);
            expect(isToolAllowedForRole('getMySubscriptions', Role.MEMBER)).toBe(true);
        });
    });

    describe('Schema safety: các tool cá nhân không cho AI tự truyền userId', () => {
        const personalTools = [
            'getMySubscriptions',
            'getMySchedule',
            'getMyAttendanceHistory',
            'getMySalary',
        ];

        it.each(personalTools)('tool %s không khai báo tham số userId/memberId/coachId', (name) => {
            const props = Object.keys(AI_TOOL_DEFINITIONS[name].declaration.parameters?.properties ?? {});

            expect(props).not.toContain('userId');
            expect(props).not.toContain('memberId');
            expect(props).not.toContain('coachId');
        });
    });
});
