import { FunctionDeclaration, Type } from '@google/genai';
import { BookingStatus, CoachType, PackageType, Role, TrialStatus } from '@gym/shared';

export interface RbacToolDefinition {
    allowedRoles: Role[];
    declaration: FunctionDeclaration;
}

const ALL_ROLES: Role[] = [Role.ADMIN, Role.STAFF, Role.COACH, Role.MEMBER];

export const AI_TOOL_DEFINITIONS: Record<string, RbacToolDefinition> = {
    getAvailablePackages: {
        allowedRoles: ALL_ROLES,
        declaration: {
            name: 'getAvailablePackages',
            description:
                'Lấy danh sách các gói tập hiện đang mở bán (isActive = true) kèm giá, thời hạn và số buổi tập.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    type: {
                        type: Type.STRING,
                        enum: Object.values(PackageType),
                        description: 'Lọc theo loại gói tập (tùy chọn): MEMBERSHIP, COACHING hoặc DANCE.',
                    },
                },
            },
        },
    },

    getCoachesList: {
        allowedRoles: ALL_ROLES,
        declaration: {
            name: 'getCoachesList',
            description:
                'Lấy danh sách các huấn luyện viên (PT/Coach) đang hoạt động kèm chuyên môn, cấp bậc và giới thiệu.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    type: {
                        type: Type.STRING,
                        enum: Object.values(CoachType),
                        description: 'Lọc theo bộ môn (tùy chọn): GYM, DANCE hoặc YOGA.',
                    },
                },
            },
        },
    },

    getMySubscriptions: {
        allowedRoles: ALL_ROLES,
        declaration: {
            name: 'getMySubscriptions',
            description:
                'Xem danh sách các gói tập đã mua của chính người dùng đang đăng nhập (trạng thái, ngày bắt đầu, ngày hết hạn, số buổi còn lại).',
            parameters: {
                type: Type.OBJECT,
                properties: {},
            },
        },
    },

    getMySchedule: {
        allowedRoles: [Role.MEMBER, Role.COACH],
        declaration: {
            name: 'getMySchedule',
            description:
                'Xem lịch tập 1-1 của chính người dùng hiện tại (hội viên xem lịch tập của mình; HLV xem lịch dạy của mình).',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    startDate: {
                        type: Type.STRING,
                        description: 'Ngày bắt đầu lọc theo định dạng YYYY-MM-DD (tùy chọn).',
                    },
                    endDate: {
                        type: Type.STRING,
                        description: 'Ngày kết thúc lọc theo định dạng YYYY-MM-DD (tùy chọn).',
                    },
                    status: {
                        type: Type.STRING,
                        enum: Object.values(BookingStatus),
                        description: 'Lọc theo trạng thái lịch (tùy chọn): CONFIRMED, COMPLETED, CANCELLED, LATE_CANCEL.',
                    },
                },
            },
        },
    },

    getMyAttendanceHistory: {
        allowedRoles: [Role.MEMBER],
        declaration: {
            name: 'getMyAttendanceHistory',
            description:
                'Xem lịch sử check-in tập luyện gần đây của chính hội viên đang đăng nhập.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    limit: {
                        type: Type.INTEGER,
                        description: 'Số bản ghi gần nhất muốn lấy (mặc định 10, tối đa 30).',
                    },
                },
            },
        },
    },

    getMySalary: {
        allowedRoles: [Role.COACH, Role.STAFF, Role.ADMIN],
        declaration: {
            name: 'getMySalary',
            description:
                'Xem bảng lương cá nhân của chính nhân viên/HLV đang đăng nhập theo tháng/năm (hoặc các tháng gần nhất).',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    month: {
                        type: Type.INTEGER,
                        description: 'Tháng cần tra cứu (1-12, tùy chọn).',
                    },
                    year: {
                        type: Type.INTEGER,
                        description: 'Năm cần tra cứu (VD: 2026, tùy chọn).',
                    },
                },
            },
        },
    },

    getCheckinLogsByDate: {
        allowedRoles: [Role.ADMIN, Role.STAFF],
        declaration: {
            name: 'getCheckinLogsByDate',
            description:
                'Xem thống kê và danh sách check-in (tự tập & PT) của toàn phòng tập trong một ngày cụ thể.',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    date: {
                        type: Type.STRING,
                        description: 'Ngày cần tra cứu theo định dạng YYYY-MM-DD (mặc định là hôm nay nếu bỏ trống).',
                    },
                },
            },
        },
    },

    getTrialLeadsSummary: {
        allowedRoles: [Role.ADMIN, Role.STAFF],
        declaration: {
            name: 'getTrialLeadsSummary',
            description:
                'Xem thống kê số lượng và danh sách khách hàng đăng ký tập thử (Trial Leads).',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    status: {
                        type: Type.STRING,
                        enum: Object.values(TrialStatus),
                        description: 'Lọc theo trạng thái chăm sóc (tùy chọn): UNCONTACTED, CONTACTED, TRIALING, CONVERTED, FAILED.',
                    },
                    limit: {
                        type: Type.INTEGER,
                        description: 'Số lượng lead mới nhất cần lấy (mặc định 15, tối đa 30).',
                    },
                },
            },
        },
    },

    getDailyRevenue: {
        allowedRoles: [Role.ADMIN],
        declaration: {
            name: 'getDailyRevenue',
            description:
                'Xem doanh thu thực thu và số giao dịch hợp lệ của phòng tập trong một ngày cụ thể (chỉ dành cho ADMIN).',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    date: {
                        type: Type.STRING,
                        description: 'Ngày cần xem doanh thu theo định dạng YYYY-MM-DD (mặc định là hôm nay nếu bỏ trống).',
                    },
                },
            },
        },
    },

    getMonthlyRevenue: {
        allowedRoles: [Role.ADMIN],
        declaration: {
            name: 'getMonthlyRevenue',
            description:
                'Xem báo cáo doanh thu theo tháng, tỷ lệ tăng trưởng so với tháng trước, doanh số theo nhân viên và cơ cấu gói tập (chỉ dành cho ADMIN).',
            parameters: {
                type: Type.OBJECT,
                properties: {
                    month: {
                        type: Type.INTEGER,
                        description: 'Tháng (1-12, mặc định tháng hiện tại nếu bỏ trống).',
                    },
                    year: {
                        type: Type.INTEGER,
                        description: 'Năm (VD: 2026, mặc định năm hiện tại nếu bỏ trống).',
                    },
                },
            },
        },
    },
};

/**
 * Lớp bảo mật 1: Chỉ trả về danh sách Tool Declarations mà Role được phép nhìn thấy.
 */
export function getToolDeclarationsForRole(role: Role): FunctionDeclaration[] {
    return Object.values(AI_TOOL_DEFINITIONS)
        .filter((tool) => tool.allowedRoles.includes(role))
        .map((tool) => tool.declaration);
}

/**
 * Lớp bảo mật 2: Kiểm tra cứng quyền thực thi trước khi chạy bất kỳ Tool nào.
 */
export function isToolAllowedForRole(toolName: string, role: Role): boolean {
    const def = AI_TOOL_DEFINITIONS[toolName];
    return !!def && def.allowedRoles.includes(role);
}
