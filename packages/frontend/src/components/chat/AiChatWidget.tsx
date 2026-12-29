import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
    Bot,
    Database,
    Loader2,
    Maximize2,
    MessageSquareText,
    Minimize2,
    SendHorizontal,
    X,
} from 'lucide-react';
import { MessageSenderType, Role } from '@gym/shared';
import toast from 'react-hot-toast';
import { aiChatApi, type AiChatMessage } from '../../api/ai-chat/aiChat.api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface StoredUser {
    userId?: string | number;
    fullName?: string;
    role?: Role;
}

const ROLE_LABELS: Record<Role, string> = {
    [Role.ADMIN]: 'Admin',
    [Role.STAFF]: 'Staff',
    [Role.COACH]: 'Coach',
    [Role.MEMBER]: 'Member',
};

const QUICK_PROMPTS_BY_ROLE: Record<Role, string[]> = {
    [Role.ADMIN]: [
        'Doanh thu hôm nay và tháng này thế nào?',
        'Có bao nhiêu khách tập thử chưa liên hệ?',
        'Hôm nay có bao nhiêu lượt check-in?',
    ],
    [Role.STAFF]: [
        'Hôm nay có bao nhiêu lượt check-in?',
        'Danh sách khách tập thử chưa liên hệ?',
        'Bảng lương gần đây của tôi?',
    ],
    [Role.COACH]: [
        'Lịch dạy tuần này của tôi thế nào?',
        'Bảng lương gần đây của tôi?',
        'Các gói tập đang mở bán?',
    ],
    [Role.MEMBER]: [
        'Tôi đang có gói tập nào còn hạn không?',
        'Lịch tập 1-1 sắp tới của tôi?',
        'Các gói tập hiện đang mở bán?',
    ],
};

const TOOL_LABELS: Record<string, string> = {
    getAvailablePackages: 'Gói tập',
    getCoachesList: 'Danh sách HLV',
    getMySubscriptions: 'Gói đã mua',
    getMySchedule: 'Lịch tập',
    getMyAttendanceHistory: 'Lịch sử check-in',
    getMySalary: 'Bảng lương',
    getCheckinLogsByDate: 'Check-in theo ngày',
    getTrialLeadsSummary: 'Khách tập thử',
    getDailyRevenue: 'Doanh thu ngày',
    getMonthlyRevenue: 'Doanh thu tháng',
};

function readCurrentUser(): StoredUser | null {
    const token = localStorage.getItem('accessToken');
    const raw = localStorage.getItem('userData');
    if (!token || !raw) return null;
    try {
        return JSON.parse(raw) as StoredUser;
    } catch {
        return null;
    }
}

export const AiChatWidget: React.FC = () => {
    const location = useLocation();
    const [currentUser, setCurrentUser] = useState<StoredUser | null>(() => readCurrentUser());
    const [isOpen, setIsOpen] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);

    const [conversationId, setConversationId] = useState<number | null>(null);
    const [messages, setMessages] = useState<AiChatMessage[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [hasLoadedHistory, setHasLoadedHistory] = useState(false);

    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [input, setInput] = useState('');

    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    // Đồng bộ trạng thái đăng nhập khi đổi route hoặc đổi tài khoản
    useEffect(() => {
        const nextUser = readCurrentUser();
        setCurrentUser((prev) => {
            const prevId = String(prev?.userId ?? '');
            const nextId = String(nextUser?.userId ?? '');
            if (prevId !== nextId) {
                setMessages([]);
                setConversationId(null);
                setHasLoadedHistory(false);
                setPage(1);
                setTotalPages(0);
                setIsOpen(false);
            }
            return nextUser;
        });
    }, [location.pathname]);

    // Tải lịch sử lần đầu khi mở popup
    useEffect(() => {
        if (!isOpen || !currentUser || hasLoadedHistory) return;

        const loadInitialHistory = async () => {
            setIsLoadingHistory(true);
            try {
                const res = await aiChatApi.getHistory({ page: 1, limit: 20 });
                setConversationId(res.conversationId);
                setMessages(res.messages);
                setPage(res.meta.page);
                setTotalPages(res.meta.totalPages);
                setHasLoadedHistory(true);
            } catch (error) {
                console.error('Lỗi tải lịch sử AI chat:', error);
            } finally {
                setIsLoadingHistory(false);
            }
        };

        loadInitialHistory();
    }, [isOpen, currentUser, hasLoadedHistory]);

    // Tự cuộn xuống tin nhắn mới nhất
    useEffect(() => {
        if (isOpen) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, isSending, isOpen]);

    // Khóa cuộn nền khi mở toàn màn hình trên mobile (< 640px)
    useEffect(() => {
        if (!isOpen) return;
        const mql = window.matchMedia('(max-width: 639px)');
        const applyLock = () => {
            document.body.style.overflow = mql.matches ? 'hidden' : '';
        };
        applyLock();
        mql.addEventListener('change', applyLock);
        return () => {
            mql.removeEventListener('change', applyLock);
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    // Ẩn widget khi chưa đăng nhập hoặc đang ở trang /auth
    if (!currentUser || location.pathname === '/auth') {
        return null;
    }

    const userRole = currentUser.role ?? Role.MEMBER;
    const quickPrompts = QUICK_PROMPTS_BY_ROLE[userRole] ?? QUICK_PROMPTS_BY_ROLE[Role.MEMBER];

    const handleLoadMore = async () => {
        if (isLoadingHistory || page >= totalPages) return;
        const nextPage = page + 1;
        setIsLoadingHistory(true);
        try {
            const res = await aiChatApi.getHistory({
                conversationId: conversationId ?? undefined,
                page: nextPage,
                limit: 20,
            });
            setMessages((prev) => [...res.messages, ...prev]);
            setPage(res.meta.page);
            setTotalPages(res.meta.totalPages);
        } catch (error) {
            toast.error('Không thể tải thêm tin nhắn cũ.');
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const handleSend = async (customText?: string) => {
        const text = (customText ?? input).trim();
        if (!text || isSending) return;

        const tempId = -Date.now();
        const optimisticMsg: AiChatMessage = {
            messageId: tempId,
            senderType: MessageSenderType.USER,
            content: text,
            createdAt: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, optimisticMsg]);
        if (!customText) setInput('');
        setIsSending(true);

        try {
            const res = await aiChatApi.sendMessage(text, conversationId ?? undefined);
            setConversationId(res.conversationId);
            setMessages((prev) => [
                ...prev.filter((m) => m.messageId !== tempId),
                res.userMessage,
                res.assistantMessage,
            ]);
        } catch (error: any) {
            setMessages((prev) => prev.filter((m) => m.messageId !== tempId));
            if (error?.response?.status === 429) {
                if (!customText) setInput(text);
                toast.error('Bạn đang gửi tin nhắn quá nhanh, vui lòng đợi 1 phút rồi thử lại.');
            } else {
                const errMsg = error?.response?.data?.message || 'Trợ lý AI đang bận, vui lòng thử lại sau.';
                toast.error(errMsg);
            }
        } finally {
            setIsSending(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const panelSizeClasses = isExpanded
        ? 'sm:w-[min(680px,calc(100vw-3rem))] sm:h-[min(85dvh,calc(100dvh-5.5rem))]'
        : 'sm:w-[390px] md:w-[420px] xl:w-[450px] sm:h-[min(600px,calc(100dvh-5.5rem))] lg:h-[min(650px,calc(100dvh-5.5rem))] xl:h-[min(700px,calc(100dvh-5.5rem))]';

    return (
        <>
            {/* Cửa sổ Chat — Fullscreen trên mobile (<640px), popup sát góc phải dưới từ tablet/laptop/PC */}
            {isOpen && (
                <div
                    className={`fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#111215] shadow-2xl transition-all duration-200 sm:inset-auto sm:bottom-6 sm:right-6 sm:rounded-2xl sm:border sm:border-zinc-800 ${panelSizeClasses}`}
                >
                    {/* Header */}
                    <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-[#18191d] px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-red-500">
                                <Bot className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="truncate text-sm font-semibold text-zinc-100">
                                        Trợ lý FitStation
                                    </h3>
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md  px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-300">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#b91c1c]" />
                                        {ROLE_LABELS[userRole]}
                                    </span>
                                </div>
                                <p className="truncate text-[11px] text-zinc-400">
                                    Hỗ trợ tra cứu thông tin phòng tập
                                </p>
                            </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                            {/* Nút phóng to / thu gọn cho màn hình từ tablet trở lên */}
                            <button
                                onClick={() => setIsExpanded((prev) => !prev)}
                                className="hidden rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 sm:inline-flex"
                                aria-label={isExpanded ? 'Thu gọn khung chat' : 'Phóng to khung chat'}
                                title={isExpanded ? 'Thu gọn' : 'Phóng to'}
                            >
                                {isExpanded ? (
                                    <Minimize2 className="h-4 w-4" />
                                ) : (
                                    <Maximize2 className="h-4 w-4" />
                                )}
                            </button>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                                aria-label="Đóng khung chat"
                            >
                                <X className="h-5 w-5 sm:h-4 sm:w-4" />
                            </button>
                        </div>
                    </div>

                    {/* Danh sách tin nhắn */}
                    <div className="custom-scrollbar flex-1 space-y-3 overflow-y-auto px-3.5 py-3 sm:px-4">
                        {page < totalPages && (
                            <div className="text-center">
                                <button
                                    onClick={handleLoadMore}
                                    disabled={isLoadingHistory}
                                    className="rounded-full border border-zinc-700 bg-zinc-800/80 px-3 py-1 text-xs text-zinc-300 transition hover:border-zinc-500 hover:text-white disabled:opacity-50"
                                >
                                    {isLoadingHistory ? 'Đang tải...' : 'Tải thêm tin nhắn cũ'}
                                </button>
                            </div>
                        )}

                        {isLoadingHistory && messages.length === 0 && (
                            <div className="flex h-full items-center justify-center text-zinc-400">
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                <span className="text-xs">Đang tải lịch sử trò chuyện...</span>
                            </div>
                        )}

                        {!isLoadingHistory && messages.length === 0 && (
                            <div className="flex h-full flex-col items-center justify-center px-2 text-center">
                                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-800/80 text-red-500">
                                    <Bot className="h-6 w-6" />
                                </div>
                                <p className="text-sm font-semibold text-zinc-100">
                                    Xin chào{currentUser.fullName ? `, ${currentUser.fullName}` : ''}
                                </p>
                                <p className="mt-1 max-w-[280px] text-xs text-zinc-400">
                                    Bạn có thể hỏi nhanh thông tin phòng tập hoặc chọn gợi ý bên dưới.
                                </p>
                                <div className="mt-4 flex w-full max-w-sm flex-col gap-2">
                                    {quickPrompts.map((prompt) => (
                                        <button
                                            key={prompt}
                                            onClick={() => handleSend(prompt)}
                                            className="rounded-xl border border-zinc-800 bg-[#18191d] px-3 py-2.5 text-left text-xs text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 sm:py-2"
                                        >
                                            {prompt}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {messages.map((msg) => {
                            const isUser = msg.senderType === MessageSenderType.USER;
                            const toolsUsed = msg.metadata?.toolsUsed ?? [];

                            return (
                                <div
                                    key={msg.messageId}
                                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                                >
                                    <div
                                        className={`max-w-[88%] break-words  rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[85%] ${isUser
                                            ? 'whitespace-pre-wrap rounded-br-sm bg-[#991b1b] text-zinc-50'
                                            : 'rounded-bl-sm border border-zinc-800 bg-[#1a1b20] text-zinc-200'
                                            }`}
                                    >
                                        {isUser ? (msg.content) : (
                                            <ReactMarkdown
                                                remarkPlugins={[remarkGfm]}
                                                components={{
                                                    p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                                    ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
                                                    ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
                                                    strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
                                                    table: ({ children }) => (
                                                        <div className="my-2 overflow-x-auto rounded-lg border border-zinc-700">
                                                            <table className="w-full border-collapse text-left text-xs">{children}</table>
                                                        </div>
                                                    ),
                                                    th: ({ children }) => (
                                                        <th className="border-b border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 font-semibold text-zinc-100">
                                                            {children}
                                                        </th>
                                                    ),
                                                    td: ({ children }) => (
                                                        <td className="border-b border-zinc-800 px-2.5 py-1.5 text-zinc-300">{children}</td>
                                                    ),
                                                    code: ({ children }) => (
                                                        <code className="rounded bg-zinc-800 px-1 py-0.5 text-xs text-zinc-100">{children}</code>
                                                    ),
                                                }}
                                            >
                                                {msg.content}
                                            </ReactMarkdown>
                                        )}
                                    </div>

                                    {!isUser && toolsUsed.length > 0 && (
                                        <div className="mt-1 flex flex-wrap items-center gap-1">
                                            <Database className="h-3 w-3 text-zinc-500" />
                                            {toolsUsed.map((tool) => (
                                                <span
                                                    key={tool}
                                                    className="rounded border border-zinc-800 bg-[#18191d] px-1.5 py-0.5 text-[10px] text-zinc-400"
                                                >
                                                    {TOOL_LABELS[tool] ?? tool}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {isSending && (
                            <div className="flex items-start">
                                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-zinc-800 bg-[#1a1b20] px-3.5 py-2.5 text-xs text-zinc-400">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-300" />
                                    <span>Đang tra cứu dữ liệu...</span>
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Gợi ý nhanh khi đã có lịch sử */}
                    {messages.length > 0 && !isSending && (
                        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto border-t border-zinc-800/80 bg-[#141519] px-3 py-2">
                            {quickPrompts.map((prompt) => (
                                <button
                                    key={prompt}
                                    onClick={() => handleSend(prompt)}
                                    className="shrink-0 rounded-full border border-zinc-800 bg-[#1a1b20] px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-600 hover:text-white"
                                >
                                    {prompt}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Ô nhập tin nhắn (text-base trên mobile để tránh iOS tự zoom) */}
                    <div className="shrink-0 border-t border-zinc-800 bg-[#18191d] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                        <div className="flex items-end gap-2">
                            <textarea
                                rows={1}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Nhập câu hỏi... (Enter để gửi)"
                                disabled={isSending}
                                className="custom-scrollbar max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-zinc-700/80 bg-[#111215] px-3 py-2 text-base text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-zinc-500 disabled:opacity-50 sm:text-sm"
                            />
                            <button
                                onClick={() => handleSend()}
                                disabled={isSending || !input.trim()}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#b91c1c] text-white transition hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Gửi tin nhắn"
                            >
                                <SendHorizontal className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Nút bong bóng mở chat — ẩn hoàn toàn khi đang mở khung chat, hiện lại khi đóng */}
            {!isOpen && (
                <button
                    onClick={() => setIsOpen(true)}
                    className="fixed bottom-4 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full border border-red-800/60 bg-[#b91c1c] text-white shadow-lg transition hover:bg-[#991b1b] sm:bottom-6 sm:right-6 sm:h-14 sm:w-14"
                    aria-label="Mở Trợ lý FitStation"
                >
                    <MessageSquareText className="h-5 w-5 sm:h-6 sm:w-6" />
                </button>
            )}
        </>
    );
};

export default AiChatWidget;
