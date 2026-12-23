import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { format } from 'date-fns';
import {
    BookingStatus,
    CoachType,
    MemberSubscriptionStatus,
    PackageType,
    Role,
    TrialStatus,
} from '@gym/shared';
import { Package } from 'src/modules/subscription/entities/package.entity';
import { MemberSubscription } from 'src/modules/subscription/entities/member-subscription.entity';
import { Booking } from 'src/modules/booking/entities/booking.entity';
import { UsageLog } from 'src/modules/attendance/entities/usage-log.entity';
import { TrialLead } from 'src/modules/lead/entities/trial-lead.entity';
import { Salary } from 'src/modules/payroll/entities/salary.entity';
import { CoachProfile } from 'src/modules/user/entities/coachProfile.entity';
import { RevenueService } from 'src/modules/revenue/revenue.service';
import { formatLocalDateTime } from 'src/common/utils/time.util';
import { isToolAllowedForRole } from './ai-tools.registry';

export interface ToolExecutionContext {
    userId: string;
    userRole: Role;
}

@Injectable()
export class AiToolsExecutor {
    private readonly logger = new Logger(AiToolsExecutor.name);

    constructor(
        @InjectRepository(Package)
        private readonly packageRepo: Repository<Package>,

        @InjectRepository(MemberSubscription)
        private readonly subscriptionRepo: Repository<MemberSubscription>,

        @InjectRepository(Booking)
        private readonly bookingRepo: Repository<Booking>,

        @InjectRepository(UsageLog)
        private readonly usageLogRepo: Repository<UsageLog>,

        @InjectRepository(TrialLead)
        private readonly trialLeadRepo: Repository<TrialLead>,

        @InjectRepository(Salary)
        private readonly salaryRepo: Repository<Salary>,

        @InjectRepository(CoachProfile)
        private readonly coachProfileRepo: Repository<CoachProfile>,

        private readonly revenueService: RevenueService,
    ) { }

    async execute(
        toolName: string,
        args: Record<string, any> | undefined,
        ctx: ToolExecutionContext,
    ): Promise<Record<string, any>> {
        // Lớp bảo mật 2: Chặn cứng mọi lời gọi tool không thuộc quyền của role hiện tại
        if (!isToolAllowedForRole(toolName, ctx.userRole)) {
            this.logger.warn(
                `Blocked unauthorized tool call "${toolName}" by userId=${ctx.userId} (role=${ctx.userRole})`,
            );
            return {
                error: 'FORBIDDEN',
                message: `Vai trò ${ctx.userRole} không có quyền sử dụng công cụ ${toolName}.`,
            };
        }

        const safeArgs = args ?? {};

        try {
            switch (toolName) {
                case 'getAvailablePackages':
                    return await this.getAvailablePackages(safeArgs.type);
                case 'getCoachesList':
                    return await this.getCoachesList(safeArgs.type);
                case 'getMySubscriptions':
                    return await this.getMySubscriptions(ctx.userId);
                case 'getMySchedule':
                    return await this.getMySchedule(ctx.userId, ctx.userRole, safeArgs);
                case 'getMyAttendanceHistory':
                    return await this.getMyAttendanceHistory(ctx.userId, safeArgs.limit);
                case 'getMySalary':
                    return await this.getMySalary(ctx.userId, safeArgs.month, safeArgs.year);
                case 'getCheckinLogsByDate':
                    return await this.getCheckinLogsByDate(safeArgs.date);
                case 'getTrialLeadsSummary':
                    return await this.getTrialLeadsSummary(safeArgs.status, safeArgs.limit);
                case 'getDailyRevenue':
                    return await this.getDailyRevenue(safeArgs.date);
                case 'getMonthlyRevenue':
                    return await this.getMonthlyRevenue(safeArgs.month, safeArgs.year);
                default:
                    return { error: 'UNKNOWN_TOOL', message: `Công cụ ${toolName} không tồn tại.` };
            }
        } catch (error) {
            this.logger.error(`Error executing tool "${toolName}"`, error);
            return {
                error: 'TOOL_EXECUTION_FAILED',
                message: 'Không thể truy vấn dữ liệu lúc này, vui lòng thử lại sau.',
            };
        }
    }

    private async getAvailablePackages(type?: PackageType) {
        const where: Record<string, any> = { isActive: true };
        if (type && Object.values(PackageType).includes(type)) {
            where.type = type;
        }

        const packages = await this.packageRepo.find({
            where,
            order: { price: 'ASC' },
        });

        return {
            total: packages.length,
            packages: packages.map((pkg) => ({
                packageId: pkg.packageId,
                name: pkg.name,
                type: pkg.type,
                priceVnd: Number(pkg.price),
                durationDays: pkg.durationDays,
                totalSessions: pkg.totalSession,
            })),
        };
    }

    private async getCoachesList(type?: CoachType) {
        const qb = this.coachProfileRepo
            .createQueryBuilder('profile')
            .innerJoinAndSelect('profile.user', 'user')
            .where('user.status = :status', { status: true });

        if (type && Object.values(CoachType).includes(type)) {
            qb.andWhere('profile.type = :type', { type });
        }

        const profiles = await qb.getMany();

        return {
            total: profiles.length,
            coaches: profiles.map((p) => ({
                coachId: p.user.userId,
                fullName: p.user.fullName,
                type: p.type,
                level: p.level,
                bio: p.bio ?? null,
            })),
        };
    }

    private async getMySubscriptions(userId: string) {
        const subs = await this.subscriptionRepo.find({
            where: { member: { userId } },
            relations: ['package', 'seller'],
            order: { createdAt: 'DESC' },
            take: 15,
        });

        return {
            total: subs.length,
            subscriptions: subs.map((sub) => ({
                subscriptionId: sub.subscriptionId,
                packageName: sub.package?.name ?? null,
                packageType: sub.package?.type ?? null,
                status: sub.status,
                startDate: sub.startDate,
                endDate: sub.endDate,
                remainingSession: sub.remainingSession,
                actualPaidVnd: Number(sub.actualPaid || 0),
                sellerName: sub.seller?.fullName ?? null,
            })),
        };
    }

    private async getMySchedule(
        userId: string,
        userRole: Role,
        args: { startDate?: string; endDate?: string; status?: BookingStatus },
    ) {
        const qb = this.bookingRepo
            .createQueryBuilder('b')
            .leftJoinAndSelect('b.coach', 'coach')
            .leftJoinAndSelect('b.member', 'member')
            .orderBy('b.startTime', 'ASC')
            .take(30);

        // Ép cứng phạm vi theo userId từ JWT
        if (userRole === Role.COACH) {
            qb.where('b.coach_id = :userId', { userId });
        } else {
            qb.where('b.member_id = :userId', { userId });
        }

        if (args.startDate && this.isValidDateString(args.startDate)) {
            qb.andWhere('DATE(b.start_time) >= :startDate', { startDate: args.startDate });
        }
        if (args.endDate && this.isValidDateString(args.endDate)) {
            qb.andWhere('DATE(b.start_time) <= :endDate', { endDate: args.endDate });
        }
        if (args.status && Object.values(BookingStatus).includes(args.status)) {
            qb.andWhere('b.status = :status', { status: args.status });
        }

        const bookings = await qb.getMany();

        return {
            total: bookings.length,
            bookings: bookings.map((b) => ({
                bookingId: b.bookingId,
                startTime: formatLocalDateTime(b.startTime),
                endTime: formatLocalDateTime(b.endTime),
                type: b.type,
                status: b.status,
                coachName: b.coach?.fullName ?? null,
                memberName: b.member?.fullName ?? null,
            })),
        };
    }

    private async getMyAttendanceHistory(userId: string, rawLimit?: number) {
        const limit = this.clampLimit(rawLimit, 10, 30);

        const logs = await this.usageLogRepo.find({
            where: { member: { userId } },
            relations: ['subscription', 'subscription.package', 'workLog', 'workLog.coach'],
            order: { checkinTime: 'DESC' },
            take: limit,
        });

        return {
            totalReturned: logs.length,
            logs: logs.map((log) => ({
                checkinTime: formatLocalDateTime(log.checkinTime),
                packageName: log.subscription?.package?.name ?? null,
                mode: log.workLog ? `PT (${log.workLog.status})` : 'SELF_CHECKIN',
                coachName: log.workLog?.coach?.fullName ?? null,
            })),
        };
    }

    private async getMySalary(userId: string, month?: number, year?: number) {
        const where: Record<string, any> = { employee: { userId } };
        if (month && month >= 1 && month <= 12) {
            where.month = month;
        }
        if (year && year >= 2000 && year <= 2100) {
            where.year = year;
        }

        const salaries = await this.salaryRepo.find({
            where,
            order: { year: 'DESC', month: 'DESC' },
            take: 6,
        });

        return {
            total: salaries.length,
            salaries: salaries.map((s) => ({
                month: s.month,
                year: s.year,
                baseSalaryVnd: Number(s.baseSalarySnapshot || 0),
                totalWorkIncomeVnd: Number(s.totalWorkIncome || 0),
                totalCommissionVnd: Number(s.totalCommission || 0),
                bonusVnd: Number(s.bonus || 0),
                deductionVnd: Number(s.deduction || 0),
                finalAmountVnd: Number(s.finalAmount || 0),
                status: s.status,
                paidAt: s.paidAt ? formatLocalDateTime(s.paidAt) : null,
            })),
        };
    }

    private async getCheckinLogsByDate(dateInput?: string) {
        const targetDate = this.resolveDateString(dateInput);
        const startOfDay = new Date(`${targetDate}T00:00:00.000`);
        const endOfDay = new Date(`${targetDate}T23:59:59.999`);

        const logs = await this.usageLogRepo.find({
            where: { checkinTime: Between(startOfDay, endOfDay) },
            relations: ['member', 'subscription', 'subscription.package', 'workLog', 'workLog.coach'],
            order: { checkinTime: 'DESC' },
        });

        const ptCheckinCount = logs.filter((l) => !!l.workLog).length;
        const selfCheckinCount = logs.length - ptCheckinCount;

        return {
            date: targetDate,
            totalCheckins: logs.length,
            selfCheckinCount,
            ptCheckinCount,
            recentLogs: logs.slice(0, 30).map((log) => ({
                checkinTime: formatLocalDateTime(log.checkinTime),
                memberName: log.member?.fullName ?? null,
                packageName: log.subscription?.package?.name ?? null,
                type: log.workLog ? 'COACH_CHECKIN' : 'SELF_CHECKIN',
                coachName: log.workLog?.coach?.fullName ?? null,
            })),
        };
    }

    private async getTrialLeadsSummary(status?: TrialStatus, rawLimit?: number) {
        const limit = this.clampLimit(rawLimit, 15, 30);

        const rawCounts = await this.trialLeadRepo
            .createQueryBuilder('lead')
            .select('lead.status', 'status')
            .addSelect('COUNT(*)', 'count')
            .groupBy('lead.status')
            .getRawMany();

        const countByStatus: Record<string, number> = {};
        let totalLeads = 0;
        for (const row of rawCounts) {
            const count = Number(row.count || 0);
            countByStatus[row.status] = count;
            totalLeads += count;
        }

        const where: Record<string, any> = {};
        if (status && Object.values(TrialStatus).includes(status)) {
            where.status = status;
        }

        const leads = await this.trialLeadRepo.find({
            where,
            relations: ['assignedTo'],
            order: { createdAt: 'DESC' },
            take: limit,
        });

        return {
            totalLeads,
            countByStatus,
            filteredStatus: status ?? 'ALL',
            recentLeads: leads.map((lead) => ({
                id: lead.id,
                fullName: lead.fullName,
                phoneNumber: lead.phoneNumber,
                status: lead.status,
                guestNote: lead.guestNote ?? null,
                adminNote: lead.adminNote ?? null,
                assignedTo: lead.assignedTo?.fullName ?? null,
                createdAt: formatLocalDateTime(lead.createdAt),
            })),
        };
    }

    private async getDailyRevenue(dateInput?: string) {
        const targetDate = this.resolveDateString(dateInput);
        const startOfDay = new Date(`${targetDate}T00:00:00.000`);
        const endOfDay = new Date(`${targetDate}T23:59:59.999`);

        const validStatuses = [
            MemberSubscriptionStatus.ACTIVE,
            MemberSubscriptionStatus.EXPIRATED,
            MemberSubscriptionStatus.RESERVE,
        ];

        const subs = await this.subscriptionRepo.find({
            where: {
                createdAt: Between(startOfDay, endOfDay),
                status: In(validStatuses),
            },
            relations: ['package', 'member', 'seller'],
            order: { createdAt: 'DESC' },
        });

        const totalRevenueVnd = subs.reduce((sum, sub) => sum + Number(sub.actualPaid || 0), 0);

        return {
            date: targetDate,
            totalRevenueVnd,
            transactionCount: subs.length,
            transactions: subs.slice(0, 20).map((sub) => ({
                subscriptionId: sub.subscriptionId,
                memberName: sub.member?.fullName ?? 'Khách lẻ',
                packageName: sub.package?.name ?? null,
                packageType: sub.package?.type ?? null,
                sellerName: sub.seller?.fullName ?? null,
                paymentMethod: sub.paymentMethod,
                actualPaidVnd: Number(sub.actualPaid || 0),
                createdAt: formatLocalDateTime(sub.createdAt),
            })),
        };
    }

    private async getMonthlyRevenue(month?: number, year?: number) {
        const now = new Date();
        const targetMonth = month && month >= 1 && month <= 12 ? month : now.getMonth() + 1;
        const targetYear = year && year >= 2000 && year <= 2100 ? year : now.getFullYear();

        const dashboard = await this.revenueService.getFullDashboardData(targetMonth, targetYear);

        return {
            month: targetMonth,
            year: targetYear,
            totalRevenueVnd: dashboard.totalRevenue,
            monthlyTargetVnd: dashboard.monthlyTarget,
            growthRatePercent: dashboard.growthRate,
            employeeSales: dashboard.employeeSales,
            revenueByTypeThisYear: dashboard.yearly?.revenueByType ?? {},
            recentTransactions: dashboard.detailedPackages,
        };
    }

    private isValidDateString(value: string): boolean {
        return /^\d{4}-\d{2}-\d{2}$/.test(value);
    }

    private resolveDateString(dateInput?: string): string {
        if (dateInput && this.isValidDateString(dateInput)) {
            return dateInput;
        }
        return format(new Date(), 'yyyy-MM-dd');
    }

    private clampLimit(raw: number | undefined, fallback: number, max: number): number {
        if (!raw || isNaN(raw)) return fallback;
        return Math.min(Math.max(Math.floor(raw), 1), max);
    }
}
