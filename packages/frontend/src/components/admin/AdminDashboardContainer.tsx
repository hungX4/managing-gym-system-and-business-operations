import React, { useEffect, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { ADMIN_DASHBOARD } from '../../config/adminDashboard';

export default function AdminLayout() {
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const location = useLocation();
    const currentPath = location.pathname;

    const activeMenuItem =
        ADMIN_DASHBOARD.find((item) => item.path === currentPath) ||
        ADMIN_DASHBOARD.find((item) => item.path !== '/admin' && currentPath.startsWith(item.path)) ||
        ADMIN_DASHBOARD[0];

    // Tự đóng drawer trên mobile khi chuyển trang hoặc nhấn Escape
    useEffect(() => {
        setIsMobileMenuOpen(false);
    }, [currentPath]);

    useEffect(() => {
        if (!isMobileMenuOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsMobileMenuOpen(false);
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isMobileMenuOpen]);

    return (
        <div className="flex h-[calc(100dvh-4rem)] bg-[#0b0d11] text-white overflow-hidden">
            {/* 1. DESKTOP SIDEBAR (Mini-rail: mở w-56 <-> thu gọn còn dải icon w-16) */}
            <aside
                className={`hidden md:flex flex-col shrink-0 bg-[#13161c] border-r border-slate-800/90 transition-all duration-300 ease-in-out ${
                    isSidebarOpen ? 'w-56' : 'w-16'
                }`}
            >
                {/* Header Sidebar: chứa nút đóng/mở gọn bên trong, không nổi đè lên nội dung */}
                <div
                    className={`h-14 shrink-0 border-b border-slate-800/90 flex items-center ${
                        isSidebarOpen ? 'justify-between px-4' : 'justify-center px-2'
                    }`}
                >
                    {isSidebarOpen && (
                        <span className="text-xs font-bold uppercase tracking-widest text-zinc-400 truncate">
                            Quản trị
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsSidebarOpen((prev) => !prev)}
                        title={isSidebarOpen ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'}
                        aria-label={isSidebarOpen ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'}
                        className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800/80 transition-colors cursor-pointer"
                    >
                        {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
                    </button>
                </div>

                {/* Danh sách điều hướng Desktop */}
                <nav className="flex-1 py-3 px-2 flex flex-col gap-1 overflow-y-auto">
                    {ADMIN_DASHBOARD.map((item) => {
                        const isActive =
                            item.path === '/admin'
                                ? currentPath === '/admin'
                                : currentPath.startsWith(item.path);

                        return (
                            <Link
                                key={item.id}
                                to={item.path}
                                title={!isSidebarOpen ? item.label : undefined}
                                className={`group relative flex items-center rounded-md transition-colors ${
                                    isSidebarOpen
                                        ? 'gap-3 px-3 py-2.5'
                                        : 'justify-center px-0 py-2.5'
                                } ${
                                    isActive
                                        ? 'text-red-500 hover:bg-zinc-800/50'
                                        : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-white'
                                }`}
                            >
                                {isActive && (
                                    <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 bg-[#dc2626] rounded-r-full" />
                                )}
                                <div
                                    className={`shrink-0 transition-colors ${
                                        isActive
                                            ? 'text-red-500'
                                            : 'text-zinc-500 group-hover:text-red-400'
                                    }`}
                                >
                                    {item.icon}
                                </div>
                                {isSidebarOpen && (
                                    <span
                                        className={`text-sm font-semibold tracking-wide truncate ${
                                            isActive ? 'text-red-500' : ''
                                        }`}
                                    >
                                        {item.label}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </nav>
            </aside>

            {/* 2. MOBILE DRAWER (Phủ nền tối mờ khi bấm mở trên điện thoại) */}
            {isMobileMenuOpen && (
                <div className="fixed inset-0 top-16 z-40 md:hidden">
                    <div
                        className="absolute inset-0 bg-black/70 backdrop-blur-xs"
                        onClick={() => setIsMobileMenuOpen(false)}
                    />
                    <aside className="relative z-50 w-64 max-w-[80vw] h-full bg-[#13161c] border-r border-slate-800/90 flex flex-col shadow-2xl">
                        <div className="h-12 shrink-0 px-4 border-b border-zinc-800 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">
                                Quản trị
                            </span>
                            <button
                                type="button"
                                onClick={() => setIsMobileMenuOpen(false)}
                                aria-label="Đóng menu"
                                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <nav className="flex-1 py-3 px-2.5 flex flex-col gap-1 overflow-y-auto">
                            {ADMIN_DASHBOARD.map((item) => {
                                const isActive =
                                    item.path === '/admin'
                                        ? currentPath === '/admin'
                                        : currentPath.startsWith(item.path);

                                return (
                                    <Link
                                        key={item.id}
                                        to={item.path}
                                        onClick={() => setIsMobileMenuOpen(false)}
                                        className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors ${
                                            isActive
                                                ? 'text-red-500 hover:bg-zinc-800/50'
                                                : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-white'
                                        }`}
                                    >
                                        {isActive && (
                                            <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 bg-[#dc2626] rounded-r-full" />
                                        )}
                                        <div
                                            className={`shrink-0 ${
                                                isActive
                                                    ? 'text-red-500'
                                                    : 'text-zinc-500 group-hover:text-red-400'
                                            }`}
                                        >
                                            {item.icon}
                                        </div>
                                        <span
                                            className={`text-sm font-semibold tracking-wide truncate ${
                                                isActive ? 'text-red-500' : ''
                                            }`}
                                        >
                                            {item.label}
                                        </span>
                                    </Link>
                                );
                            })}
                        </nav>
                    </aside>
                </div>
            )}

            {/* 3. KHU VỰC NỘI DUNG CHÍNH */}
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                {/* Thanh bar mỏng chỉ hiện trên Mobile để mở Drawer + xem tên mục hiện tại */}
                <div className="md:hidden h-12 shrink-0 px-3 bg-[#13161c] border-b border-slate-800/90 flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => setIsMobileMenuOpen(true)}
                        aria-label="Mở menu quản trị"
                        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                        <Menu size={20} />
                    </button>
                    <span className="text-sm font-bold text-white truncate">
                        {activeMenuItem.label}
                    </span>
                </div>

                <main className="flex-1 overflow-y-auto bg-[#0b0d11]">
                    <Outlet context={{ isSidebarOpen }} />
                </main>
            </div>
        </div>
    );
}