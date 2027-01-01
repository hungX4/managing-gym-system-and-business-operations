import { useEffect, useRef, useState } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    ComposedChart, Line, Cell
} from 'recharts';
import { TrendingUp, DollarSign, Users, Package, ChevronDown, Calendar, Loader2 } from 'lucide-react';
import { useRevenue } from '../../hooks/useRevenue';

const formatCurrency = (v: number) =>
    `${new Intl.NumberFormat('vi-VN').format(Math.round(v || 0))} ₫`;

const formatShortCurrency = (v: number) => {
    if (!v) return '0';
    const abs = Math.abs(v);
    if (abs >= 1_000_000_000) return `${Number((v / 1_000_000_000).toFixed(1))} tỷ`;
    if (abs >= 1_000_000) return `${Number((v / 1_000_000).toFixed(1))} tr`;
    if (abs >= 1_000) return `${Math.round(v / 1_000)}k`;
    return `${v}`;
};

// --- Custom Tooltip cho Nhân viên ---
const EmployeeTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
        const data = payload[0].payload;
        const isOverTarget = data.sold >= data.target;
        return (
            <div className="bg-[#141417] px-3.5 py-2.5 border border-zinc-800 rounded-md shadow-xl text-xs">
                <p className="font-semibold text-zinc-100 mb-1">{data.name}</p>
                <p className={`text-sm font-semibold tabular-nums ${isOverTarget ? 'text-blue-400' : 'text-red-400'}`}>
                    Đạt: {data.kpiPercent}% KPI
                </p>
                <div className="mt-1.5 space-y-0.5 text-zinc-400 tabular-nums">
                    <p>Thực tế: <span className="text-zinc-100 font-medium">{formatCurrency(data.sold)}</span></p>
                    <p>Chỉ tiêu: <span className="text-zinc-300">{formatCurrency(data.target)}</span></p>
                </div>
            </div>
        );
    }
    return null;
};

// --- Custom Tooltip cho Biểu đồ 12 Tháng (không lặp dòng, hiện rõ tỷ lệ Membership vs PT) ---
const YearlyTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        const row = payload[0]?.payload;
        const total = Number(row?.revenue || 0);
        const membership = Number(row?.membershipRevenue || 0);
        const pt = Number(row?.ptRevenue || 0);
        const membershipPct = total > 0 ? Math.round((membership / total) * 100) : 0;
        const ptPct = total > 0 ? 100 - membershipPct : 0;

        return (
            <div className="bg-[#141417] px-3.5 py-2.5 border border-zinc-800 rounded-md shadow-xl text-xs min-w-[190px]">
                <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-zinc-800">
                    <span className="font-semibold text-zinc-100">{label}</span>
                    <span className="font-semibold text-zinc-100 tabular-nums">{formatCurrency(total)}</span>
                </div>
                <div className="space-y-1 tabular-nums">
                    <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-zinc-400">
                            <span className="w-2 h-2 rounded-xs bg-[#991b1b] inline-block" />
                            Gói PT ({ptPct}%)
                        </span>
                        <span className="text-zinc-200 font-medium">{formatCurrency(pt)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5 text-zinc-400">
                            <span className="w-2 h-2 rounded-xs bg-[#2563eb] inline-block" />
                            Membership ({membershipPct}%)
                        </span>
                        <span className="text-zinc-200 font-medium">{formatCurrency(membership)}</span>
                    </div>
                </div>
            </div>
        );
    }
    return null;
};

const RevenueDashboardRedBlack = () => {
    const {
        selectedYear, setSelectedYear,
        selectedMonth, setSelectedMonth,
        data, loading
    } = useRevenue();
    const [showYearDropdown, setShowYearDropdown] = useState(false);
    const [showMonthDropdown, setShowMonthDropdown] = useState(false);
    const filterRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
                setShowMonthDropdown(false);
                setShowYearDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Loading State
    if (loading && !data) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] bg-[#0a0a0a] text-zinc-400">
                <Loader2 className="animate-spin text-[#dc2626]" size={28} />
                <span className="ml-3 text-sm font-medium">Đang tải dữ liệu...</span>
            </div>
        );
    }

    // An toàn khi data null
    if (!data) {
        return (
            <div className="p-6 bg-[#0a0a0a] text-zinc-400 min-h-full text-sm">
                Không có dữ liệu
            </div>
        );
    }

    // Tính toán chỉ số
    const totalRevenue = Number(data.totalRevenue || 0);
    const monthlyTarget = Number(data.monthlyTarget || 0);
    const progressPercent = monthlyTarget > 0
        ? Math.min((totalRevenue / monthlyTarget) * 100, 100).toFixed(1)
        : '0.0';
    const isTargetMet = monthlyTarget > 0 && totalRevenue >= monthlyTarget;
    const isGrowthUp = Number(data.growthRate || 0) >= 0;

    // Xử lý data KPI nhân viên
    const employeeKpiData = data.employeeSales?.map((emp: any) => ({
        ...emp,
        kpiPercent: emp.target > 0 ? Number(((emp.sold / emp.target) * 100).toFixed(1)) : 0
    })).sort((a: any, b: any) => b.kpiPercent - a.kpiPercent) || [];

    const yearlyChartData: Array<{ month: string; revenue: number; membershipRevenue: number; ptRevenue: number }> = (data.yearly?.chartData || []).map((item: any) => ({
        ...item,
        revenue: Number(item.revenue || 0),
        membershipRevenue: Number(item.membershipRevenue || 0),
        ptRevenue: Number(item.ptRevenue || 0),
    }));
    const maxYearlyRevenue = yearlyChartData.reduce((max, item) => Math.max(max, item.revenue), 0);

    return (
        <div className="p-4 xl:p-6 pb-20 bg-[#0a0a0a] min-h-full text-zinc-300 font-sans">
            {/* Header & Filters */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 xl:mb-6 pb-3.5 xl:pb-5 border-b border-zinc-800/90 gap-3">
                <div>
                    <h1 className="text-lg sm:text-xl xl:text-2xl font-semibold text-zinc-100 tracking-tight">
                        Dashboard Doanh Thu
                    </h1>
                    <p className="text-zinc-500 text-xs sm:text-sm mt-0.5">
                        Tổng hợp số liệu Tháng {selectedMonth}/{selectedYear}
                    </p>
                </div>

                {/* Bộ lọc Tháng & Năm */}
                <div ref={filterRef} className="flex gap-2.5">
                    {/* Lọc Tháng */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => { setShowMonthDropdown(!showMonthDropdown); setShowYearDropdown(false); }}
                            className="flex items-center gap-2 bg-[#141417] text-zinc-100 text-sm px-3.5 py-2 border border-zinc-800 rounded-md hover:bg-zinc-800/80 hover:border-zinc-700 transition-colors cursor-pointer"
                        >
                            <Calendar size={15} className="text-zinc-400" />
                            <span>Tháng {selectedMonth}</span>
                            <ChevronDown size={15} className={`transition-transform text-zinc-500 ${showMonthDropdown ? 'rotate-180' : ''}`} />
                        </button>
                        {showMonthDropdown && (
                            <div className="absolute left-0 md:left-auto md:right-0 mt-1.5 w-36 bg-[#141417] border border-zinc-800 rounded-md shadow-2xl z-50 h-64 overflow-y-auto py-1">
                                {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                                    <button
                                        type="button"
                                        key={m}
                                        className={`w-full text-left px-3.5 py-2 text-sm cursor-pointer transition-colors ${selectedMonth === m
                                                ? 'bg-[#991b1b]/20 text-red-400 font-medium'
                                                : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
                                            }`}
                                        onClick={() => { setSelectedMonth(m); setShowMonthDropdown(false); }}
                                    >
                                        Tháng {m}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Lọc Năm */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => { setShowYearDropdown(!showYearDropdown); setShowMonthDropdown(false); }}
                            className="flex items-center gap-2 bg-[#141417] text-zinc-100 text-sm px-3.5 py-2 border border-zinc-800 rounded-md hover:bg-zinc-800/80 hover:border-zinc-700 transition-colors cursor-pointer"
                        >
                            <span>Năm {selectedYear}</span>
                            <ChevronDown size={15} className={`transition-transform text-zinc-500 ${showYearDropdown ? 'rotate-180' : ''}`} />
                        </button>
                        {showYearDropdown && (
                            <div className="absolute right-0 mt-1.5 w-32 bg-[#141417] border border-zinc-800 rounded-md shadow-2xl z-50 py-1">
                                {[2027, 2026, 2025].map(year => (
                                    <button
                                        type="button"
                                        key={year}
                                        className={`w-full text-left px-3.5 py-2 text-sm cursor-pointer transition-colors ${selectedYear === year
                                                ? 'bg-[#991b1b]/20 text-red-400 font-medium'
                                                : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
                                            }`}
                                        onClick={() => { setSelectedYear(year); setShowYearDropdown(false); }}
                                    >
                                        Năm {year}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* KPI Section (Giữ nguyên cấu trúc 2 ô: 1/3 Doanh thu + 2/3 Tiến độ KPI) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 xl:gap-5 mb-4 xl:mb-6">
                <div className="bg-[#121214] p-4 xl:p-5 rounded-md border border-zinc-800">
                    <div className="flex justify-between items-center mb-3 xl:mb-4">
                        <div className="bg-[#18181b] border border-zinc-800 p-2 xl:p-2.5 rounded-md text-zinc-400">
                            <DollarSign size={16} />
                        </div>
                        <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full border tabular-nums ${isGrowthUp
                                ? 'text-blue-400 bg-blue-500/10 border-blue-500/25'
                                : 'text-red-400 bg-red-500/10 border-red-500/25'
                            }`}>
                            {isGrowthUp ? '+' : ''}{data.growthRate}%
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-400">Doanh thu T{selectedMonth}/{selectedYear}</p>
                    <h3 className="text-xl sm:text-2xl xl:text-3xl font-semibold text-zinc-100 mt-1 tabular-nums">
                        {formatCurrency(totalRevenue)}
                    </h3>
                </div>

                {/* Thanh tiến độ KPI */}
                <div className="bg-[#121214] p-4 xl:p-5 rounded-md border border-zinc-800 md:col-span-2 flex flex-col justify-center">
                    <div className="flex justify-between items-baseline mb-2.5 xl:mb-3">
                        <div>
                            <p className="text-xs sm:text-sm text-zinc-400">
                                Mục tiêu tháng ({formatShortCurrency(monthlyTarget)})
                            </p>
                            {isTargetMet && (
                                <p className="text-xs text-blue-400 mt-1 font-medium">Đã đạt chỉ tiêu tháng</p>
                            )}
                        </div>
                        <p className={`text-xl sm:text-2xl xl:text-3xl font-semibold tabular-nums ${isTargetMet ? 'text-blue-400' : 'text-zinc-100'}`}>
                            {progressPercent}%
                        </p>
                    </div>
                    <div className="w-full bg-zinc-900 h-2.5 rounded-full overflow-hidden border border-zinc-800">
                        <div
                            className={`h-full rounded-full transition-all duration-700 ${isTargetMet ? 'bg-[#2563eb]' : 'bg-[#991b1b]'}`}
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                </div>
            </div>

            {/* Charts Section: Mobile hiện Biểu đồ 12 tháng trước (order-1), PC giữ 1/3 Bảng vàng + 2/3 Biểu đồ */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 xl:gap-5 mb-4 xl:mb-6">
                {/* Biểu đồ Nhân Viên */}
                <div className="order-2 lg:order-1 bg-[#121214] p-4 xl:p-5 rounded-md border border-zinc-800 lg:col-span-1">
                    <h3 className="text-sm font-semibold text-zinc-100 mb-3.5 xl:mb-5 pb-2.5 xl:pb-3 border-b border-zinc-800/80 flex items-center gap-2">
                        <Users size={16} className="text-red-400" />
                        Bảng vàng nhân viên
                    </h3>
                    <div className="h-[220px] md:h-[240px] xl:h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={employeeKpiData} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                                <XAxis type="number" hide domain={[0, 'dataMax + 10']} />
                                <YAxis
                                    dataKey="name"
                                    type="category"
                                    width={105}
                                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                                    tickMargin={8}
                                    axisLine={false}
                                    tickLine={false}
                                    tickFormatter={(value) => value.length > 14 ? `${value.substring(0, 14)}...` : value}
                                />
                                <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} content={<EmployeeTooltip />} />
                                <Bar dataKey="kpiPercent" radius={[0, 4, 4, 0]} barSize={14}>
                                    {employeeKpiData.map((entry: any, index: number) => (
                                        <Cell key={`cell-${index}`} fill={entry.kpiPercent >= 100 ? '#2563eb' : '#991b1b'} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Biểu đồ 12 Tháng */}
                <div className="order-1 lg:order-2 bg-[#121214] p-4 xl:p-5 rounded-md border border-zinc-800 lg:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5 xl:mb-5 pb-2.5 xl:pb-3 border-b border-zinc-800/80">
                        <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                            <TrendingUp size={16} className="text-red-400" />
                            Biến động cả năm {selectedYear}
                        </h3>
                        <div className="flex items-center gap-3.5 text-xs text-zinc-400">
                            <span className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#2563eb] inline-block" />
                                Membership
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#991b1b] inline-block" />
                                Gói PT
                            </span>
                        </div>
                    </div>
                    <div className="h-[220px] md:h-[240px] xl:h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={yearlyChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#27272a" />
                                <XAxis
                                    dataKey="month"
                                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                                    axisLine={{ stroke: '#27272a' }}
                                    tickLine={false}
                                    tickMargin={10}
                                />
                                <YAxis
                                    width={56}
                                    domain={maxYearlyRevenue === 0 ? [0, 10_000_000] : [0, 'auto']}
                                    ticks={maxYearlyRevenue === 0 ? [0, 2_500_000, 5_000_000, 7_500_000, 10_000_000] : undefined}
                                    tickFormatter={formatShortCurrency}
                                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} content={<YearlyTooltip />} />
                                <Bar dataKey="membershipRevenue" stackId="revenue" name="Membership" fill="#2563eb" fillOpacity={0.85} maxBarSize={38} />
                                <Bar dataKey="ptRevenue" stackId="revenue" name="Gói PT" fill="#991b1b" fillOpacity={0.9} radius={[3, 3, 0, 0]} maxBarSize={38} />
                                <Line
                                    type="monotone"
                                    dataKey="revenue"
                                    stroke="#ef4444"
                                    strokeWidth={2}
                                    dot={{ r: 3.5, fill: '#121214', stroke: '#ef4444', strokeWidth: 2 }}
                                />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Bảng chi tiết (Giữ nguyên 6 cột gốc) */}
            <div className="bg-[#121214] rounded-md border border-zinc-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-800">
                    <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                        <Package size={16} className="text-red-400" />
                        Giao dịch gần nhất (Tháng {selectedMonth})
                    </h3>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[640px]">
                        <thead>
                            <tr className="bg-[#0a0a0a]/80 text-zinc-400 text-xs border-b border-zinc-800">
                                <th className="px-5 py-3 font-medium">Ngày</th>
                                <th className="px-5 py-3 font-medium">Khách hàng</th>
                                <th className="px-5 py-3 font-medium">Gói tập</th>
                                <th className="px-5 py-3 font-medium">Loại</th>
                                <th className="px-5 py-3 font-medium">Người bán</th>
                                <th className="px-5 py-3 font-medium text-right">Thành tiền</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70 text-sm">
                            {data.detailedPackages?.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="text-center py-8 text-xs text-zinc-500">
                                        Chưa có giao dịch nào trong tháng này
                                    </td>
                                </tr>
                            ) : (
                                data.detailedPackages?.map((pkg: any) => (
                                    <tr key={pkg.id} className="hover:bg-zinc-800/40 transition-colors">
                                        <td className="px-5 py-3.5 text-zinc-400 text-xs tabular-nums">{pkg.date}</td>
                                        <td className="px-5 py-3.5 font-medium text-zinc-100">{pkg.customer}</td>
                                        <td className="px-5 py-3.5 text-zinc-300">{pkg.packageName}</td>
                                        <td className="px-5 py-3.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${pkg.type === 'MEMBERSHIP'
                                                    ? 'bg-zinc-800/80 text-zinc-300 border-zinc-700'
                                                    : 'bg-[#991b1b]/20 text-red-300 border-[#991b1b]/40'
                                                }`}>
                                                {pkg.type}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-zinc-400">{pkg.seller || 'Club'}</td>
                                        <td className="px-5 py-3.5 text-right font-semibold text-zinc-100 tabular-nums">
                                            {formatCurrency(pkg.amount)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default RevenueDashboardRedBlack;
