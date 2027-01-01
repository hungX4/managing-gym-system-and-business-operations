import React from 'react';
import {
    Calendar,
    CalendarPlus,
    Clock,
    Loader2,
    Phone,
    RotateCcw,
    Search,
    UserCheck,
    X,
} from 'lucide-react';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    selectedSlot: { date: Date; hour: number };
    searchKeyword: string;
    setSearchKeyword: (val: string) => void;
    isSearching: boolean;
    searchResults: any[];
    selectedMember: any;
    setSelectedMember: (val: any) => void;
    onCreateBooking: () => void;
}

export default function CreateBookingModal({
    isOpen,
    onClose,
    selectedSlot,
    searchKeyword,
    setSearchKeyword,
    isSearching,
    searchResults,
    selectedMember,
    setSelectedMember,
    onCreateBooking
}: Props) {
    if (!isOpen || !selectedSlot) return null;

    const formattedTime = `${String(selectedSlot.hour).padStart(2, '0')}:00 - ${String(selectedSlot.hour + 1).padStart(2, '0')}:00`;
    const formattedDate = selectedSlot.date.toLocaleDateString('vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });

    return (
        <div
            className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4"
            onMouseDown={onClose}
        >
            <div
                className="bg-[#121317] border border-zinc-800 border-t-2 border-t-[#991b1b] rounded-sm shadow-[0_24px_64px_rgba(0,0,0,0.85)] w-full max-w-md flex flex-col max-h-[90vh]"
                onMouseDown={(e) => e.stopPropagation()}
            >
                {/* Header góc cạnh, nền tối sang trọng + điểm nhấn đỏ #991b1b đồng bộ ô chat */}
                <div className="px-5 py-4 bg-[#18191f] border-b border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-sm bg-[#991b1b] text-zinc-50 flex items-center justify-center shrink-0">
                            <CalendarPlus size={18} />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-base font-bold text-white uppercase tracking-wider leading-tight">
                                Thêm lịch tập PT
                            </h2>
                            <p className="text-[11px] text-zinc-400 mt-0.5">
                                Chọn hội viên để gán vào khung giờ này
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Đóng"
                        className="p-1.5 rounded-sm text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Thanh hiển thị khung giờ & ngày */}
                <div className="px-5 py-2.5 bg-[#0d0e12] border-b border-zinc-800/90 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-zinc-200 font-semibold tabular-nums">
                        <Clock size={14} className="text-[#dc2626] shrink-0" />
                        <span>{formattedTime}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-zinc-400">
                        <Calendar size={14} className="text-zinc-500 shrink-0" />
                        <span>{formattedDate}</span>
                    </div>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto custom-scrollbar space-y-4">
                    {!selectedMember ? (
                        <div>
                            <label className="block text-[11px] font-semibold text-zinc-400 mb-2 uppercase tracking-widest">
                                Tìm hội viên
                            </label>
                            <div className="relative">
                                <Search
                                    size={15}
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
                                />
                                <input
                                    type="text"
                                    autoFocus
                                    className="w-full bg-[#0b0c10] border border-zinc-800 rounded-sm pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#991b1b] transition-colors"
                                    placeholder="Nhập tên hoặc số điện thoại..."
                                    value={searchKeyword}
                                    onChange={(e) => setSearchKeyword(e.target.value)}
                                />
                                {isSearching ? (
                                    <Loader2
                                        size={15}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 animate-spin"
                                    />
                                ) : searchKeyword.length > 0 ? (
                                    <button
                                        type="button"
                                        onClick={() => setSearchKeyword('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-zinc-500 hover:text-white cursor-pointer"
                                        aria-label="Xóa từ khóa"
                                    >
                                        <X size={14} />
                                    </button>
                                ) : null}
                            </div>

                            {searchKeyword.length > 0 && (
                                <div className="mt-2 bg-[#0d0e12] border border-zinc-800 rounded-sm max-h-56 overflow-y-auto custom-scrollbar divide-y divide-zinc-800/80">
                                    {isSearching ? (
                                        <div className="p-4 text-center text-zinc-400 text-xs">
                                            Đang tìm hội viên...
                                        </div>
                                    ) : searchResults.length > 0 ? (
                                        searchResults.map((member) => (
                                            <button
                                                type="button"
                                                key={member.memberId}
                                                onClick={() => setSelectedMember(member)}
                                                className="w-full text-left flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#991b1b]/15 transition-colors cursor-pointer group"
                                            >
                                                <img
                                                    src={member.avatarUrl || `https://ui-avatars.com/api/?background=27272a&color=fff&name=${encodeURIComponent(member.fullName)}`}
                                                    className="w-9 h-9 rounded-sm object-cover border border-zinc-700 shrink-0"
                                                    alt={member.fullName}
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-semibold text-zinc-100 text-sm truncate group-hover:text-white">
                                                        {member.fullName}
                                                    </div>
                                                    <div className="text-xs text-zinc-500 truncate mt-0.5">
                                                        {member.phone}
                                                    </div>
                                                </div>
                                                <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-sm bg-[#991b1b]/20 border border-[#991b1b]/40 text-red-300 tabular-nums">
                                                    {member.remainingPtSession} buổi
                                                </span>
                                            </button>
                                        ))
                                    ) : (
                                        <div className="p-4 text-center text-zinc-400 text-xs">
                                            Không tìm thấy hội viên phù hợp.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="bg-[#18191f] p-4 rounded-sm border border-zinc-800 border-l-2 border-l-[#991b1b]">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <img
                                        src={selectedMember.avatarUrl || `https://ui-avatars.com/api/?background=27272a&color=fff&name=${encodeURIComponent(selectedMember.fullName)}`}
                                        className="w-12 h-12 rounded-sm object-cover border border-zinc-700 shrink-0"
                                        alt={selectedMember.fullName}
                                    />
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-bold text-base text-white truncate">
                                                {selectedMember.fullName}
                                            </span>
                                            <UserCheck size={14} className="text-emerald-400 shrink-0" />
                                        </div>
                                        <div className="flex items-center gap-1.5 text-zinc-400 text-xs mt-0.5">
                                            <Phone size={12} className="text-zinc-500 shrink-0" />
                                            <span>{selectedMember.phone}</span>
                                        </div>
                                        <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded-sm bg-[#991b1b]/20 border border-[#991b1b]/40 text-red-300 text-[11px] font-semibold tabular-nums">
                                            Còn {selectedMember.remainingPtSession} buổi PT
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedMember(null)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                                    title="Chọn lại hội viên"
                                >
                                    <RotateCcw size={13} />
                                    <span>Đổi</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 bg-[#0d0e12] border-t border-zinc-800 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-sm border border-zinc-700 bg-transparent text-zinc-300 hover:text-white hover:bg-zinc-800 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                        Huỷ
                    </button>
                    <button
                        type="button"
                        onClick={onCreateBooking}
                        disabled={!selectedMember}
                        className={`px-5 py-2 rounded-sm text-xs font-bold uppercase tracking-wider transition-colors ${
                            selectedMember
                                ? 'bg-[#991b1b] hover:bg-[#b91c1c] text-zinc-50 cursor-pointer'
                                : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                    >
                        Xác nhận đặt lịch
                    </button>
                </div>
            </div>
        </div>
    );
}