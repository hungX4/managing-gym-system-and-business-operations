import React, { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import {
    ArrowLeft,
    Loader2,
    MessageSquareText,
    Plus,
    Search,
    SendHorizontal,
    UserRound,
} from 'lucide-react';
import { Role, type CoachResponseDto, type MemberSearchResponseDto } from '@gym/shared';
import toast from 'react-hot-toast';
import {
    createPtChatSocket,
    ptChatApi,
    type PtChatMessage,
    type PtConversationItem,
} from '../../api/pt-chat/ptChat.api';
import { coachApi } from '../../api/user/coachApi';

interface PtChatPanelProps {
    myUserId: string;
    userRole: Role;
    isVisible: boolean;
    onUnreadChange: (hasUnread: boolean) => void;
}

export const PtChatPanel: React.FC<PtChatPanelProps> = ({
    myUserId,
    userRole,
    isVisible,
    onUnreadChange,
}) => {
    const isMember = userRole === Role.MEMBER;

    const [conversations, setConversations] = useState<PtConversationItem[]>([]);
    const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
    const [messages, setMessages] = useState<PtChatMessage[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);

    const [isLoadingConvs, setIsLoadingConvs] = useState(true);
    const [isLoadingMsgs, setIsLoadingMsgs] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [isConnected, setIsConnected] = useState(false);
    const [partnerTyping, setPartnerTyping] = useState(false);
    const [input, setInput] = useState('');

    // Chế độ tìm kiếm đối phương ngay bên trong popup (Member tìm HLV, Coach tìm Hội viên qua tên/SĐT)
    const [showPartnerPicker, setShowPartnerPicker] = useState(false);
    const [coaches, setCoaches] = useState<CoachResponseDto[]>([]);
    const [memberResults, setMemberResults] = useState<MemberSearchResponseDto[]>([]);
    const [isSearchingPartners, setIsSearchingPartners] = useState(false);
    const [partnerSearch, setPartnerSearch] = useState('');

    const socketRef = useRef<Socket | null>(null);
    const selectedConvIdRef = useRef<number | null>(null);
    const isVisibleRef = useRef<boolean>(isVisible);
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        selectedConvIdRef.current = selectedConvId;
        setPartnerTyping(false);
    }, [selectedConvId]);

    useEffect(() => {
        isVisibleRef.current = isVisible;
        if (isVisible) {
            onUnreadChange(false);
        }
    }, [isVisible, onUnreadChange]);

    // 1. Tải danh sách phòng chat PT–Member
    const fetchConversations = async () => {
        try {
            const list = await ptChatApi.getConversations();
            setConversations(list);
            if (socketRef.current && !socketRef.current.connected) {
                socketRef.current.connect();
            }
        } catch {
            // Bỏ qua lỗi im lặng khi nền chưa mở
        } finally {
            setIsLoadingConvs(false);
        }
    };

    useEffect(() => {
        setConversations([]);
        setSelectedConvId(null);
        setMessages([]);
        setShowPartnerPicker(false);
        setPartnerSearch('');
        setMemberResults([]);
        setIsLoadingConvs(true);
        fetchConversations();
    }, [myUserId]);

    // Debounce tìm hội viên theo tên hoặc SĐT cho HLV
    useEffect(() => {
        if (!showPartnerPicker || isMember) return;
        const keyword = partnerSearch.trim();
        if (!keyword) {
            setMemberResults([]);
            return;
        }

        const timer = setTimeout(async () => {
            setIsSearchingPartners(true);
            try {
                const list = await ptChatApi.searchMembers(keyword);
                setMemberResults(Array.isArray(list) ? list : []);
            } catch {
                toast.error('Không thể tìm kiếm hội viên.');
            } finally {
                setIsSearchingPartners(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [partnerSearch, showPartnerPicker, isMember]);

    // 2. Kết nối Socket.IO realtime
    useEffect(() => {
        const token = localStorage.getItem('accessToken');
        if (!token || !myUserId) return;

        const socket = createPtChatSocket();
        socketRef.current = socket;

        socket.on('connect', () => setIsConnected(true));
        socket.on('disconnect', () => setIsConnected(false));

        socket.on(
            'new_message',
            (data: { conversationId: number; message: PtChatMessage }) => {
                const { conversationId, message } = data;
                const isFromPartner = String(message.senderId) !== myUserId;

                if (isFromPartner && !isVisibleRef.current) {
                    onUnreadChange(true);
                }

                if (selectedConvIdRef.current === conversationId) {
                    setMessages((prev) => {
                        if (prev.some((m) => m.messageId === message.messageId)) {
                            return prev;
                        }
                        return [...prev, message];
                    });
                    setPartnerTyping(false);
                }

                setConversations((prev) => {
                    const exists = prev.some((c) => c.conversationId === conversationId);
                    if (!exists) {
                        fetchConversations();
                        return prev;
                    }
                    const updated = prev.map((c) =>
                        c.conversationId === conversationId
                            ? {
                                ...c,
                                lastMessage: {
                                    messageId: message.messageId,
                                    senderId: message.senderId,
                                    content: message.content,
                                    createdAt: message.createdAt,
                                },
                                updatedAt: message.createdAt,
                            }
                            : c,
                    );
                    return updated.sort(
                        (a, b) =>
                            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
                    );
                });
            },
        );

        socket.on(
            'partner_typing',
            (data: { conversationId: number; userId: string; isTyping: boolean }) => {
                if (
                    selectedConvIdRef.current === data.conversationId &&
                    String(data.userId) !== myUserId
                ) {
                    setPartnerTyping(data.isTyping);
                }
            },
        );

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, [myUserId, onUnreadChange]);

    // 3. Tải lịch sử tin nhắn khi chọn phòng
    useEffect(() => {
        if (!selectedConvId) {
            setMessages([]);
            setPage(1);
            setTotalPages(0);
            return;
        }

        const loadMessages = async () => {
            setIsLoadingMsgs(true);
            try {
                const res = await ptChatApi.getMessages(selectedConvId, {
                    page: 1,
                    limit: 25,
                });
                setMessages(res.messages);
                setPage(res.meta.page);
                setTotalPages(res.meta.totalPages);
            } catch {
                toast.error('Không thể tải lịch sử tin nhắn.');
            } finally {
                setIsLoadingMsgs(false);
            }
        };

        loadMessages();
    }, [selectedConvId]);

    useEffect(() => {
        if (isVisible && selectedConvId) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, partnerTyping, isVisible, selectedConvId]);

    const handleLoadMore = async () => {
        if (!selectedConvId || isLoadingMsgs || page >= totalPages) return;
        const nextPage = page + 1;
        setIsLoadingMsgs(true);
        try {
            const res = await ptChatApi.getMessages(selectedConvId, {
                page: nextPage,
                limit: 25,
            });
            setMessages((prev) => [...res.messages, ...prev]);
            setPage(res.meta.page);
            setTotalPages(res.meta.totalPages);
        } catch {
            toast.error('Không thể tải thêm tin nhắn cũ.');
        } finally {
            setIsLoadingMsgs(false);
        }
    };

        const handleOpenPartnerPicker = async () => {
            setShowPartnerPicker(true);
            setPartnerSearch('');
            setMemberResults([]);
            if (!isMember || coaches.length > 0) return;

            setIsSearchingPartners(true);
            try {
                const list = await coachApi.getCoaches();
                setCoaches(Array.isArray(list) ? list : []);
            } catch {
                toast.error('Không thể tải danh sách huấn luyện viên.');
            } finally {
                setIsSearchingPartners(false);
            }
        };

            const handleStartChatWithPartner = async (payload: { coachId?: string; memberId?: string }) => {
                try {
                    const conv = await ptChatApi.openConversation(payload);
                    setShowPartnerPicker(false);
                    setPartnerSearch('');
                    setMemberResults([]);
                    setConversations((prev) => {
                        const exists = prev.some((c) => c.conversationId === conv.conversationId);
                        return exists ? prev : [conv, ...prev];
                    });
                    setSelectedConvId(conv.conversationId);
                } catch {
                    toast.error('Không thể mở cuộc trò chuyện này.');
                }
            };

            const emitTyping = (isTyping: boolean) => {
                if (!selectedConvId || !socketRef.current?.connected) return;
                socketRef.current.emit('typing', { conversationId: selectedConvId, isTyping });
            };

            const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
                setInput(e.target.value);
                emitTyping(true);
                if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                typingTimeoutRef.current = setTimeout(() => emitTyping(false), 1500);
            };

            const handleSend = async () => {
                const content = input.trim();
                if (!content || !selectedConvId || isSending) return;

                setInput('');
                emitTyping(false);
                setIsSending(true);

                const socket = socketRef.current;
                if (socket?.connected) {
                    socket.emit(
                        'send_message',
                        { conversationId: selectedConvId, content },
                        (ack: { ok: boolean; error?: string }) => {
                            setIsSending(false);
                            if (!ack?.ok) {
                                setInput(content);
                                toast.error('Gửi tin nhắn thất bại, vui lòng thử lại.');
                            }
                        },
                    );
                    return;
                }

                try {
                    const res = await ptChatApi.sendMessageRest(selectedConvId, content);
                    setMessages((prev) => [...prev, res.message]);
                } catch {
                    setInput(content);
                    toast.error('Gửi tin nhắn thất bại, vui lòng thử lại.');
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

            if (!isVisible) return null;

            const activeConversation = conversations.find(
                (c) => c.conversationId === selectedConvId,
            );

            const filteredCoaches = coaches.filter((c) => {
                const kw = partnerSearch.trim().toLowerCase();
                if (!kw) return true;
                return (
                    c.fullName.toLowerCase().includes(kw) ||
                    (c.phone ?? '').toLowerCase().includes(kw)
                );
            });

                // Màn hình 1: Tìm đối phương (Member tìm HLV | Coach tìm Hội viên theo tên hoặc SĐT)
                if (showPartnerPicker) {
                    return (
                        <div className="flex flex-1 flex-col overflow-hidden">
                            <div className="flex shrink-0 items-center gap-2 border-b border-zinc-800 bg-[#141519] px-3.5 py-2.5">
                                <button
                                    onClick={() => setShowPartnerPicker(false)}
                                    className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                                    aria-label="Quay lại"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                </button>
                                <span className="text-xs font-semibold text-zinc-100">
                                    {isMember ? 'Chọn Huấn luyện viên' : 'Tìm Hội viên'}
                                </span>
                            </div>

                            <div className="shrink-0 border-b border-zinc-800 p-2.5">
                                <div className="relative">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                                    <input
                                        type="text"
                                        value={partnerSearch}
                                        onChange={(e) => setPartnerSearch(e.target.value)}
                                        placeholder={
                                            isMember
                                                ? 'Tìm theo tên hoặc SĐT HLV...'
                                                : 'Nhập tên hoặc SĐT hội viên...'
                                        }
                                        autoFocus
                                        className="w-full rounded-xl border border-zinc-700/80 bg-[#111215] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-500"
                                    />
                                </div>
                            </div>

                            <div className="custom-scrollbar flex-1 overflow-y-auto p-2.5">
                                    {
                                        isSearchingPartners?(
                        <div className = "flex h-40 items-center justify-center text-zinc-400" >
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            <span className="text-xs">Đang tìm kiếm...</span>
                        </div>
                            ) : isMember ? (
                            filteredCoaches.length === 0 ? (
                            <p className="py-10 text-center text-xs text-zinc-500">
                                Không tìm thấy huấn luyện viên nào.
                            </p>
                            ) : (
                            <div className="space-y-1.5">
                                {filteredCoaches.map((coach) => (
                                    <button
                                        key={coach.userId}
                                        onClick={() =>
                                            handleStartChatWithPartner({
                                                coachId: String(coach.userId),
                                            })
                                        }
                                        className="flex w-full items-center gap-2.5 rounded-xl border border-zinc-800 bg-[#18191d] px-3 py-2 text-left transition hover:border-zinc-600 hover:bg-zinc-800"
                                    >
                                        {coach.avatarUrl ? (
                                            <img
                                                src={coach.avatarUrl}
                                                alt={coach.fullName}
                                                className="h-9 w-9 shrink-0 rounded-full border border-zinc-700 object-cover"
                                            />
                                        ) : (
                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300">
                                                <UserRound className="h-4 w-4" />
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-semibold text-zinc-100">
                                                {coach.fullName}
                                            </p>
                                            <p className="truncate text-[11px] text-zinc-400">
                                                {coach.coachType} • {coach.coachLevel}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                            )
                            ) : !partnerSearch.trim() ? (
                            <p className="py-10 text-center text-xs text-zinc-500">
                                Nhập tên hoặc số điện thoại để tìm hội viên.
                            </p>
                            ) : memberResults.length === 0 ? (
                            <p className="py-10 text-center text-xs text-zinc-500">
                                Không tìm thấy hội viên phù hợp.
                            </p>
                            ) : (
                            <div className="space-y-1.5">
                                    {
                                        memberResults.map((member) => (
                                            <button
                                                key={member.memberId}
                                                onClick={() =>
                                                    handleStartChatWithPartner({
                                                        memberId: String(member.memberId),
                                                    })
                                                }
                                                className="flex w-full items-center gap-2.5 rounded-xl border border-zinc-800 bg-[#18191d] px-3 py-2 text-left transition hover:border-zinc-600 hover:bg-zinc-800"
                                            >
                                                    {
                                                        member.avatarUrl ? (
                                                            <img
                                                                src={member.avatarUrl}
                                                                alt={member.fullName}
                                                                className="h-9 w-9 shrink-0 rounded-full border border-zinc-700 object-cover"
                                                            />
                                                        ) : (
                                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300">
                                                                <UserRound className="h-4 w-4" />
                                                            </div>
                                                        )
                                                    }
                                                    < div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-semibold text-zinc-100">
                                                    {member.fullName}
                                                </p>
                                                <p className="truncate text-[11px] text-zinc-400">
                                                    {member.phone} • Còn {member.remainingPtSession} buổi PT
                                                </p>
                                            </div>
                                </button>
                            ))}
                        </div>
                    )
                }
                </div >
            </div >
        );
    }

// Màn hình 2: Khung chat 1-1 realtime khi đã chọn phòng
if (selectedConvId && activeConversation) {
    return (
        <div className="flex flex-1 flex-col overflow-hidden">
            {/* Sub-header đối phương */}
            <div className="flex shrink-0 items-center gap-2.5 border-b border-zinc-800 bg-[#141519] px-3.5 py-2.5">
                <button
                    onClick={() => setSelectedConvId(null)}
                    className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                    aria-label="Quay lại danh sách"
                >
                    <ArrowLeft className="h-4 w-4" />
                </button>

                {activeConversation.partner?.avatarUrl ? (
                    <img
                        src={activeConversation.partner.avatarUrl}
                        alt={activeConversation.partner.fullName}
                        className="h-8 w-8 shrink-0 rounded-full border border-zinc-700 object-cover"
                    />
                ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300">
                        <UserRound className="h-4 w-4" />
                    </div>
                )}

                <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-100">
                        {activeConversation.partner?.fullName || 'Người dùng'}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                        {partnerTyping
                            ? 'Đang nhập tin nhắn...'
                            : isConnected
                                ? 'Trực tuyến'
                                : 'Đang kết nối lại...'}
                    </p>
                </div>
            </div>

            {/* Danh sách tin nhắn */}
            <div className="custom-scrollbar flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
                {page < totalPages && (
                    <div className="text-center">
                        <button
                            onClick={handleLoadMore}
                            disabled={isLoadingMsgs}
                            className="rounded-full border border-zinc-700 bg-zinc-800/80 px-3 py-1 text-xs text-zinc-300 transition hover:border-zinc-500 hover:text-white disabled:opacity-50"
                        >
                            {isLoadingMsgs ? 'Đang tải...' : 'Tải thêm tin nhắn cũ'}
                        </button>
                    </div>
                )}

                {isLoadingMsgs && messages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-zinc-400">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        <span className="text-xs">Đang tải tin nhắn...</span>
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500">
                        Hãy gửi lời chào để bắt đầu cuộc trò chuyện.
                    </div>
                ) : (
                    messages.map((msg) => {
                        const isMine = String(msg.senderId) === myUserId;
                        return (
                            <div
                                key={msg.messageId}
                                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                                <div
                                    className={`max-w-[85%] break-words whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${isMine
                                            ? 'rounded-br-sm bg-[#991b1b] text-zinc-50'
                                            : 'rounded-bl-sm border border-zinc-800 bg-[#1a1b20] text-zinc-200'
                                        }`}
                                >
                                    {msg.content}
                                </div>
                                <span className="mt-0.5 text-[10px] text-zinc-500">
                                    {new Date(msg.createdAt).toLocaleTimeString('vi-VN', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </span>
                            </div>
                        );
                    })
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Ô nhập tin nhắn */}
            <div className="shrink-0 border-t border-zinc-800 bg-[#18191d] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <div className="flex items-end gap-2">
                    <textarea
                        rows={1}
                        value={input}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                        placeholder="Nhập tin nhắn... (Enter để gửi)"
                        disabled={isSending}
                        className="custom-scrollbar max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-zinc-700/80 bg-[#111215] px-3 py-2 text-base text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-zinc-500 disabled:opacity-50 sm:text-sm"
                    />
                    <button
                        onClick={handleSend}
                        disabled={isSending || !input.trim()}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#b91c1c] text-white transition hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Gửi tin nhắn"
                    >
                        <SendHorizontal className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    );
}

// Màn hình 3: Danh sách cuộc trò chuyện PT–Member
return (
    <div className="custom-scrollbar flex-1 overflow-y-auto px-3.5 py-3">
        <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
                <span
                    className={`h-2 w-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-zinc-500'
                        }`}
                />
                <span className="text-[11px] font-medium text-zinc-400">
                    {isConnected ? 'Kết nối trực tuyến' : 'Đang kết nối lại...'}
                </span>
            </div>

            <button
                onClick={handleOpenPartnerPicker}
                className="inline-flex items-center gap-1 rounded-lg bg-[#b91c1c] px-2.5 py-1 text-xs font-medium text-white transition hover:bg-[#991b1b]"
            >
                <Plus className="h-3.5 w-3.5" />
                {isMember ? 'Chọn HLV' : 'Tìm hội viên'}
            </button>
        </div>

        {isLoadingConvs ? (
            <div className="flex h-48 items-center justify-center text-zinc-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span className="text-xs">Đang tải cuộc trò chuyện...</span>
            </div>
        ) : conversations.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center px-4 text-center">
                <MessageSquareText className="mb-2 h-7 w-7 text-zinc-600" />
                <p className="text-xs font-semibold text-zinc-200">
                    Chưa có cuộc trò chuyện nào
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                    {isMember
                        ? 'Bấm "Chọn HLV" để nhắn tin tư vấn hoặc hẹn lịch tập trực tiếp.'
                            : 'Bấm "Tìm hội viên" theo tên hoặc SĐT để chủ động nhắn tin.'}
                </p>
            </div>
        ) : (
            <div className="space-y-1.5">
                {conversations.map((conv) => (
                    <button
                        key={conv.conversationId}
                        onClick={() => setSelectedConvId(conv.conversationId)}
                        className="flex w-full items-center gap-2.5 rounded-xl border border-zinc-800 bg-[#18191d] px-3 py-2.5 text-left transition hover:border-zinc-600 hover:bg-zinc-800/80"
                    >
                        {conv.partner?.avatarUrl ? (
                            <img
                                src={conv.partner.avatarUrl}
                                alt={conv.partner.fullName}
                                className="h-9 w-9 shrink-0 rounded-full border border-zinc-700 object-cover"
                            />
                        ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300">
                                <UserRound className="h-4 w-4" />
                            </div>
                        )}

                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-semibold text-zinc-100">
                                    {conv.partner?.fullName || 'Người dùng'}
                                </p>
                                <span className="shrink-0 text-[10px] text-zinc-500">
                                    {new Date(conv.updatedAt).toLocaleTimeString('vi-VN', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                                {conv.lastMessage?.content || 'Bắt đầu cuộc trò chuyện'}
                            </p>
                        </div>
                    </button>
                ))}
            </div>
        )}
    </div>
);
};

export default PtChatPanel;
