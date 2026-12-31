import React, { useEffect, useState, useRef } from 'react';
import { coachApi } from '../../api/user/coachApi';
import { type CoachResponseDto } from '@gym/shared';

const CoachList: React.FC = () => {
    const [coaches, setCoaches] = useState<CoachResponseDto[]>([]);
    const [loading, setLoading] = useState(true);

    const sliderRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const fetchCoaches = async () => {
            try {
                const res = await coachApi.getCoaches();
                setCoaches(res);
            } catch (error) {
                console.error("Lỗi tải danh sách HLV:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchCoaches();
    }, []);

    const getScrollStep = () => {
        const container = sliderRef.current;
        if (!container) return 320;
        const firstCard = container.firstElementChild as HTMLElement | null;
        if (!firstCard) return container.clientWidth;
        const gap = parseFloat(window.getComputedStyle(container).columnGap || '24');
        return firstCard.getBoundingClientRect().width + gap;
    };

    const slideLeft = () => {
        if (sliderRef.current) {
            sliderRef.current.scrollBy({ left: -getScrollStep(), behavior: 'smooth' });
        }
    };

    const slideRight = () => {
        if (sliderRef.current) {
            sliderRef.current.scrollBy({ left: getScrollStep(), behavior: 'smooth' });
        }
    };

    if (loading) return (
        <div className="py-20 bg-white flex justify-center items-center text-red-600 text-xl font-bold tracking-widest animate-pulse">
            ĐANG TẢI DỮ LIỆU...
        </div>
    );

    return (
        <div className="bg-white py-12 px-6 sm:px-8 flex flex-col justify-center">
            <div className="mx-auto w-full">
                {/* Phần Tiêu đề */}
                <div className="text-center mb-4">
                    <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-gray-900 mb-2">
                        Đội Ngũ <span className="text-red-600">Huấn Luyện Viên</span>
                    </h1>
                    <p className="text-gray-500 max-w-2xl mx-auto text-sm md:text-base">
                        Đồng hành cùng những chuyên gia hàng đầu để đạt được mục tiêu hình thể của bạn.
                    </p>
                </div>

                {/* Khu vực Slider: 1 card (mobile), 2 (sm), 3 (lg), 4 (xl), 5 (2xl) */}
                <div className="relative flex items-center justify-center mx-auto w-full max-w-[300px] sm:max-w-[620px] lg:max-w-[920px] xl:max-w-[1240px] 2xl:max-w-[1550px]">

                    {/* Nút Cuộn Trái */}
                    <button
                        type="button"
                        onClick={slideLeft}
                        aria-label="Huấn luyện viên trước"
                        className="absolute -left-5 md:-left-12 z-10 p-2 sm:p-2.5 bg-white border border-gray-200 text-red-600 rounded-full shadow-[0_4px_15px_rgba(0,0,0,0.12)] hover:bg-red-50 hover:scale-110 transition-all duration-300 focus:outline-none cursor-pointer"
                    >
                        <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>

                    {/* Container chứa Card: hỗ trợ cả vuốt tay trên mobile lẫn snap chuẩn từng thẻ */}
                    <div
                        ref={sliderRef}
                        className={`coach-slider flex gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory w-full py-4 justify-start ${coaches.length < 4 ? 'xl:justify-center' : ''}`}
                        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    >
                        {coaches.map((coach) => (
                            <div
                                key={coach.userId}
                                className="flex-none snap-start h-[420px] bg-[#0f172a] rounded-2xl overflow-hidden hover:border-red-600/50 transition-all duration-300 group shadow-lg hover:shadow-2xl flex flex-col border border-gray-800 w-full sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)] xl:w-[calc((100%-4.5rem)/4)] 2xl:w-[calc((100%-6rem)/5)]"
                            >
                                {/* Avatar Section */}
                                <div className="h-60 w-full overflow-hidden relative bg-gray-800 flex-shrink-0">
                                    <img
                                        src={coach.avatarUrl || 'https://placehold.co/400x400/1e293b/ffffff?text=No+Avatar'}
                                        alt={coach.fullName}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a] via-transparent to-transparent"></div>
                                    <div className="absolute bottom-3 left-3">
                                        <span className="px-2.5 py-1 bg-red-600 text-white text-[10px] font-black uppercase tracking-wider rounded-sm shadow-md">
                                            {coach.coachLevel || 'Trainer'}
                                        </span>
                                    </div>
                                </div>

                                {/* Info Section */}
                                <div className="p-5 flex flex-col flex-1">
                                    <h3 className="text-lg font-bold text-white mb-1 uppercase tracking-wide truncate">
                                        {coach.fullName}
                                    </h3>
                                    <p className="text-red-500 font-medium mb-3 text-xs tracking-widest uppercase truncate">
                                        {coach.coachType || 'Personal Trainer'}
                                    </p>
                                    <p className="text-gray-400 text-sm line-clamp-3 leading-relaxed">
                                        {coach.bio || 'Chưa cập nhật tiểu sử.'}
                                    </p>

                                    <button className="mt-auto w-full py-2.5 bg-transparent border-2 border-gray-700 hover:border-red-600 hover:bg-red-600 text-white font-bold uppercase tracking-wider text-xs rounded-lg transition-all duration-300">
                                        Đặt Lịch Ngay
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Nút Cuộn Phải */}
                    <button
                        type="button"
                        onClick={slideRight}
                        aria-label="Huấn luyện viên tiếp theo"
                        className="absolute -right-5 md:-right-12 z-10 p-2 sm:p-2.5 bg-white border border-gray-200 text-red-600 rounded-full shadow-[0_4px_15px_rgba(0,0,0,0.12)] hover:bg-red-50 hover:scale-110 transition-all duration-300 focus:outline-none cursor-pointer"
                    >
                        <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                        </svg>
                    </button>

                </div>
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
                .coach-slider::-webkit-scrollbar {
                    display: none;
                }
            `}} />
        </div>
    );
};

export default CoachList;