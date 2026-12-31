import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
    Bot,
    Database,
    History,
    Loader2,
    Maximize2,
    MessageSquareText,
    Minimize2,
    Plus,
    SendHorizontal,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { MessageSenderType, Role } from '@gym/shared';
import toast from 'react-hot-toast';
import { aiChatApi, type AiChatMessage, type AiConversation } from '../../api/ai-chat/aiChat.api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import PtChatPanel from './PtChatPanel';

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

const REMARK_PLUGINS = [remarkGfm];

const MARKDOWN_COMPONENTS = {
    p: ({ children }: any) => <p className="mb-2 last:mb-0">{children}</p>,
    ul: ({ children }: any) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
    ol: ({ children }: any) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
    strong: ({ children }: any) => <strong className="font-semibold text-white">{children}</strong>,
    table: ({ children }: any) => (
        <div className="my-2 overflow-x-auto rounded-lg border border-zinc-700">
            <table className="w-full border-collapse text-left text-xs">{children}</table>
        </div>
    ),
    th: ({ children }: any) => (
        <th className="border-b border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 font-semibold text-zinc-100">
            {children}
        </th>
    ),
    td: ({ children }: any) => (
        <td className="border-b border-zinc-800 px-2.5 py-1.5 text-zinc-300">{children}</td>
    ),
    code: ({ children }: any) => (
        <code className="rounded bg-zinc-800 px-1 py-0.5 text-xs text-zinc-100">{children}</code>
    ),
};

const MessageBubble = React.memo(({ msg }: { msg: AiChatMessage }) => {
    const isUser = msg.senderType === MessageSenderType.USER;
    const toolsUsed = msg.metadata?.toolsUsed ?? [];

    return (
        <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
            <div
                className={`max-w-[88%] break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[85%] ${isUser
                    ? 'whitespace-pre-wrap rounded-br-sm bg-[#991b1b] text-zinc-50'
                    : 'rounded-bl-sm border border-zinc-800 bg-[#1a1b20] text-zinc-200'
                    }`}
            >
                {isUser ? (
                    msg.content
                ) : (
                    <ReactMarkdown
                        remarkPlugins={REMARK_PLUGINS}
                        components={MARKDOWN_COMPONENTS}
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
});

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
    const [activeTab, setActiveTab] = useState<'ai' | 'pt'>('ai');
    const [hasPtUnread, setHasPtUnread] = useState(false);

    const [conversationId, setConversationId] = useState<number | null>(null);
    const [messages, setMessages] = useState<AiChatMessage[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [hasLoadedHistory, setHasLoadedHistory] = useState(false);

    const [conversations, setConversations] = useState<AiConversation[]>([]);
    const [showHistoryPanel, setShowHistoryPanel] = useState(false);
    const [isLoadingConversations, setIsLoadingConversations] = useState(false);

    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [activeToolName, setActiveToolName] = useState<string | null>(null);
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
                setConversations([]);
                setShowHistoryPanel(false);
                setActiveTab('ai');
                setHasPtUnread(false);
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

    const handlePtUnreadChange = useCallback((hasUnread: boolean) => {
        setHasPtUnread(hasUnread);
    }, []);

    // Ẩn widget khi chưa đăng nhập hoặc đang ở trang /auth
    if (!currentUser || location.pathname === '/auth') {
        return null;
    }

    const userRole = currentUser.role ?? Role.MEMBER;
    const myUserId = String(currentUser.userId ?? localStorage.getItem('userId') ?? '');
    const canUsePtChat = userRole === Role.MEMBER || userRole === Role.COACH;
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

    const handleToggleHistory = async () => {
        const nextOpen = !showHistoryPanel;
        setShowHistoryPanel(nextOpen);
        if (nextOpen) {
            setIsLoadingConversations(true);
            try {
                const list = await aiChatApi.getConversation();
                setConversations(list);
            } catch {
                toast.error('Không thể tải danh sách cuộc trò chuyện.');
            } finally {
                setIsLoadingConversations(false);
            }

        }
    }

    const handleNewChat = async () => {
        try {
            const created = await aiChatApi.createConversation();
            setConversationId(created.conversationId);
            setMessages([]);
            setPage(1);
            setTotalPages(0);
            setConversations((prev) => [created, ...prev]);
            setShowHistoryPanel(false);
        } catch {
            toast.error('Không thể tạo cuộc trò chuyện mới.');
        }
    }

    const handleSelectConversation = async (targetId: number) => {
        setShowHistoryPanel(false);
        if (targetId === conversationId) return;
        setIsLoadingHistory(true);
        try {
            const res = await aiChatApi.getHistory({ conversationId: targetId, page: 1, limit: 20 });
            setConversationId(res.conversationId);
            setMessages(res.messages);
            setPage(res.meta.page);
            setTotalPages(res.meta.totalPages);
        } catch {
            toast.error('Không thể tải cuộc trò chuyện này.');
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const handleDeleteConversation = async (e: React.MouseEvent, targetId: number) => {
        e.stopPropagation();
        try {
            await aiChatApi.deleteConversation(targetId);
            setConversations((prev) => prev.filter((c) => c.conversationId !== targetId));
            if (conversationId === targetId) {
                setConversationId(null);
                setMessages([]);
                setPage(1);
                setTotalPages(0);
            }
            toast.success('Đã xóa cuộc trò chuyện.');
        } catch {
            toast.error('Không thể xóa cuộc trò chuyện.');
        }
    };

    const handleSend = async (customText?: string) => {
        const text = (customText ?? input).trim();
        if (!text || isSending) return;

        const tempUserId = -Date.now();
        const tempAiId = tempUserId - 1;
        const optimisticMsg: AiChatMessage = {
            messageId: tempUserId,
            senderType: MessageSenderType.USER,
            content: text,
            createdAt: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, optimisticMsg]);
        if (!customText) setInput('');
        setIsSending(true);
        setActiveToolName(null);

        try {
            let streamError: string | null = null;

            await aiChatApi.sendMessageStream(text, conversationId ?? undefined, (event) => {
                if (event.type === 'tool') {
                    setActiveToolName(event.toolName);
                    return;
                }

                if (event.type === 'chunk') {
                    setActiveToolName(null);
                    setMessages((prev) => {
                        const exists = prev.some((m) => m.messageId === tempAiId);
                        if (!exists) {
                            return [
                                ...prev,
                                {
                                    messageId: tempAiId,
                                    senderType: MessageSenderType.MODEL,
                                    content: event.text,
                                    createdAt: new Date().toISOString(),
                                },
                            ];
                        }
                        return prev.map((m) =>
                            m.messageId === tempAiId
                                ? { ...m, content: m.content + event.text }
                                : m,
                        );
                    });
                    return;
                }

                if (event.type === 'done') {
                    const res = event.payload;
                    setConversationId(res.conversationId);
                    if (res.conversationTitle) {
                        setConversations((prev) =>
                            prev.map((c) =>
                                c.conversationId === res.conversationId
                                    ? {
                                        ...c,
                                        title: res.conversationTitle ?? c.title,
                                        updatedAt: new Date().toISOString(),
                                    }
                                    : c,
                            ),
                        );
                    }
                    setMessages((prev) => [
                        ...prev.filter(
                            (m) => m.messageId !== tempUserId && m.messageId !== tempAiId,
                        ),
                        res.userMessage,
                        res.assistantMessage,
                    ]);
                    return;
                }

                if (event.type === 'error') {
                    streamError = event.message;
                }
            });

            if (streamError) {
                throw new Error(streamError);
            }
        } catch (error: any) {
            setMessages((prev) =>
                prev.filter((m) => m.messageId !== tempUserId && m.messageId !== tempAiId),
            );
            if (error?.response?.status === 429) {
                if (!customText) setInput(text);
                toast.error('Bạn đang gửi tin nhắn quá nhanh, vui lòng đợi 1 phút rồi thử lại.');
            } else {
                const errMsg =
                    error?.response?.data?.message ||
                    error?.message ||
                    'Trợ lý AI đang bận, vui lòng thử lại sau.';
                toast.error(errMsg);
            }
        } finally {
            setActiveToolName(null);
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
                    {/* Cửa sổ Chat — giữ mounted bằng CSS hidden để Socket.IO PT Chat không bị ngắt khi đóng/mở */}
                    <div
                        className={`fixed inset-0 z-50 h-[100dvh] w-screen flex-col overflow-hidden bg-[#111215] shadow-2xl transition-all duration-200 sm:inset-auto sm:bottom-6 sm:right-6 sm:rounded-2xl sm:border sm:border-zinc-800 ${panelSizeClasses} ${isOpen ? 'flex' : 'hidden'}`}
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
                                        {activeTab === 'pt'
                                            ? 'Nhắn tin trực tuyến với phòng tập'
                                            : 'Hỗ trợ tra cứu thông tin phòng tập'}
                                    </p>
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                                {activeTab === 'ai' && (
                                    <>
                                        {/* Nút mở/đóng danh sách cuộc trò chuyện */}
                                        <button
                                            onClick={handleToggleHistory}
                                            className={`rounded-lg p-1.5 transition ${showHistoryPanel
                                                ? 'bg-zinc-800 text-white'
                                                : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                                                }`}
                                            aria-label="Lịch sử cuộc trò chuyện"
                                            title="Lịch sử trò chuyện"
                                        >
                                            <History className="h-4 w-4" />
                                        </button>
                                        {/* Nút tạo cuộc trò chuyện mới */}
                                        <button
                                            onClick={handleNewChat}
                                            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                                            aria-label="Cuộc trò chuyện mới"
                                            title="Cuộc trò chuyện mới"
                                        >
                                            <Plus className="h-4 w-4" />
                                        </button>
                                    </>
                                )}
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

                            {/* Thanh chuyển tab Trợ lý AI / Nhắn tin HLV (chỉ hiện cho Member & Coach) */ }
                    {canUsePtChat && (
                            <div className="grid shrink-0 grid-cols-2 border-b border-zinc-800 bg-[#141519] p-1">
                                <button
                                    onClick={() => setActiveTab('ai')}
                                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${activeTab === 'ai'
                                            ? 'bg-zinc-800 text-white'
                                            : 'text-zinc-400 hover:text-zinc-200'
                                        }`}
                                >
                                    <Bot className="h-3.5 w-3.5 text-red-500" />
                                    Trợ lý AI
                                </button>
                                <button
                                    onClick={() => {
                                        setActiveTab('pt');
                                        setShowHistoryPanel(false);
                                    }}
                                    className={`relative flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${activeTab === 'pt'
                                            ? 'bg-zinc-800 text-white'
                                            : 'text-zinc-400 hover:text-zinc-200'
                                        }`}
                                >
                                    <Users className="h-3.5 w-3.5" />
                                    {userRole === Role.MEMBER ? 'Nhắn tin HLV' : 'Hội viên'}
                                    {hasPtUnread && activeTab !== 'pt' && (
                                        <span className="h-2 w-2 rounded-full bg-red-500" />
                                    )}
                                </button>
                            </div>
                        )}

                        {/* Tab PT Chat — luôn mounted cho Member/Coach để giữ Socket.IO realtime */}
                        {canUsePtChat && (
                            <PtChatPanel
                                myUserId={myUserId}
                                userRole={userRole}
                                isVisible={isOpen && activeTab === 'pt'}
                                onUnreadChange={handlePtUnreadChange}
                            />
                        )}

                        {activeTab === 'ai' && (showHistoryPanel ? (
                            /* Panel danh sách các cuộc trò chuyện */
                            <div className="custom-scrollbar flex-1 overflow-y-auto px-3.5 py-3 sm:px-4">
                                <div className="mb-3 flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                                        Lịch sử trò chuyện
                                    </span>
                                    <button
                                        onClick={handleNewChat}
                                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-700"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Chat mới
                                    </button>
                                </div>

                                {isLoadingConversations ? (
                                    <div className="flex h-48 items-center justify-center text-zinc-400">
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        <span className="text-xs">Đang tải danh sách...</span>
                                    </div>
                                ) : conversations.length === 0 ? (
                                    <div className="flex h-48 flex-col items-center justify-center text-center text-zinc-400">
                                        <p className="text-xs">Chưa có cuộc trò chuyện nào.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {conversations.map((conv) => {
                                            const isActive = conv.conversationId === conversationId;
                                            return (
                                                <div
                                                    key={conv.conversationId}
                                                    onClick={() => handleSelectConversation(conv.conversationId)}
                                                    className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${isActive
                                                        ? 'border-red-800/70 bg-zinc-800/90 text-white'
                                                        : 'border-zinc-800 bg-[#18191d] text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800/60'
                                                        }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-xs font-medium">
                                                            {conv.title || 'Cuộc trò chuyện mới'}
                                                        </p>
                                                        <p className="mt-0.5 text-[10px] text-zinc-500">
                                                            {new Date(conv.updatedAt).toLocaleString('vi-VN')}
                                                        </p>
                                                    </div>
                                                    <button
                                                        onClick={(e) => handleDeleteConversation(e, conv.conversationId)}
                                                        className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-700 hover:text-red-400"
                                                        aria-label="Xóa cuộc trò chuyện"
                                                        title="Xóa"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <>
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

                                    {messages.map((msg) => (
                                        <MessageBubble key={msg.messageId} msg={msg} />
                                    ))}

                                    {isSending &&
                                        (activeToolName ||
                                            !messages.some(
                                                (m) =>
                                                    m.messageId < 0 &&
                                                    m.senderType === MessageSenderType.MODEL,
                                            )) && (
                                            <div className="flex items-start">
                                                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-zinc-800 bg-[#1a1b20] px-3.5 py-2.5 text-xs text-zinc-400">
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-300" />
                                                    <span>
                                                        {activeToolName
                                                            ? `Đang tra cứu ${TOOL_LABELS[activeToolName] ?? activeToolName}...`
                                                            : 'Đang soạn câu trả lời...'}
                                                    </span>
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
                            </>
                    ))}
                </div>

            {/* Nút bong bóng mở chat — ẩn hoàn toàn khi đang mở khung chat, hiện lại khi đóng */}
            {!isOpen && (
                <button
                    onClick={() => setIsOpen(true)}
                    className="fixed bottom-4 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full border border-red-800/60 bg-[#b91c1c] text-white shadow-lg transition hover:bg-[#991b1b] sm:bottom-6 sm:right-6 sm:h-14 sm:w-14"
                    aria-label="Mở Trợ lý FitStation"
                >
                    <MessageSquareText className="h-5 w-5 sm:h-6 sm:w-6" />
                    {hasPtUnread && (
                        <span className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-[#111215] bg-emerald-400" />
                    )}
                </button>
            )}
        </>
    );
};

export default AiChatWidget;
