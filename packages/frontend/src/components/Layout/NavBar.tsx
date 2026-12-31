import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
    User,
    LayoutDashboard,
    CreditCard,
    History,
    Wallet,
    CalendarCheck,
    ClipboardCheck,
    LogOut,
    ChevronRight,
} from 'lucide-react';
import { useNavbar } from '../../hooks/useNavbar';
import { MAIN_NAV_LINKS, DROPDOWN_LINKS } from '../../config/navigation';

const getDropdownIcon = (path: string) => {
    switch (path) {
        case '/profile':
        case '/coach-profile':
            return <User size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        case '/admin':
            return <LayoutDashboard size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        case '/subscription':
            return <CreditCard size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        case '/history':
            return <History size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        case '/salary':
            return <Wallet size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        case '/booking':
            return <CalendarCheck size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        case '/checkin':
            return <ClipboardCheck size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
        default:
            return <ChevronRight size={16} className="text-neutral-400 group-hover/item:text-white shrink-0 transition-colors" />;
    }
};

const Navbar = () => {
    const { userData, navigate, checkPermission, handleLogout } = useNavbar();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Đóng menu khi click ra ngoài hoặc bấm Escape
    useEffect(() => {
        if (!isMenuOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsMenuOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isMenuOpen]);

    const visibleDropdownLinks = DROPDOWN_LINKS.filter((link) =>
        checkPermission(link.allowedRoles)
    );

    return (
        <nav className="fixed top-0 left-0 w-full z-50 bg-black/90 backdrop-blur-sm border-b border-gray-800">
            <div className="w-full px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-16 text-sm">

                    {/* Logo - Bấm vào để về Home */}
                    <div
                        className="flex-shrink-0 flex items-center font-bold text-xl tracking-widest uppercase cursor-pointer"
                        onClick={() => navigate('/')}
                    >
                        <span className="text-white">FIT</span><span className="text-red-600">STATION</span>
                    </div>

                    {/* Menu links - Ẩn trên mobile */}
                    <div className="hidden md:flex space-x-8 uppercase font-medium text-gray-300">
                        {MAIN_NAV_LINKS
                            .filter(link => checkPermission(link.allowedRoles))
                            .map((link, index) => (
                                <Link
                                    key={index}
                                    to={link.path}
                                    className="hover:text-red-500 transition"
                                >
                                    {link.label}
                                </Link>
                            ))}
                    </div>

                    {/* Khu vực Auth / Profile */}
                    <div className="flex items-center">
                        {userData ? (
                            /* --- GIAO DIỆN KHI ĐÃ ĐĂNG NHẬP (Kiểu GitHub Account Menu) --- */
                            <div className="relative" ref={menuRef}>
                                <button
                                    type="button"
                                    onClick={() => setIsMenuOpen((prev) => !prev)}
                                    aria-expanded={isMenuOpen}
                                    aria-haspopup="menu"
                                    className={`w-9 h-9 bg-neutral-800 rounded-full flex items-center justify-center font-bold text-white uppercase border transition overflow-hidden cursor-pointer focus:outline-none ${
                                        isMenuOpen
                                            ? 'border-red-500 ring-2 ring-red-500/30'
                                            : 'border-neutral-700 hover:border-neutral-400'
                                    }`}
                                >
                                    {userData.avatarUrl ? (
                                        <img
                                            src={userData.avatarUrl}
                                            alt="Avatar"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        userData.fullName?.charAt(0) || 'U'
                                    )}
                                </button>

                                {/* DROPDOWN MENU - Click để mở, cách hẳn đường viền dưới Navbar */}
                                {isMenuOpen && (
                                    <div
                                        role="menu"
                                        className="absolute right-0 top-full mt-5 w-64 sm:w-72 bg-[#0d1117] border border-neutral-800 rounded-xl shadow-[0_16px_48px_rgba(0,0,0,0.8)] py-2 z-50"
                                    >
                                        {/* Header: Avatar + Tên/Email/Role + Nút Logout icon bên phải (kiểu GitHub) */}
                                        <div className="px-3.5 py-2.5 flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center font-bold text-white uppercase overflow-hidden shrink-0">
                                                {userData.avatarUrl ? (
                                                    <img
                                                        src={userData.avatarUrl}
                                                        alt="Avatar"
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    userData.fullName?.charAt(0) || 'U'
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-white truncate leading-tight">
                                                        {userData.fullName}
                                                    </p>
                                                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full border border-neutral-700 text-neutral-300 bg-neutral-900 leading-none">
                                                        {userData.role}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-neutral-400 truncate mt-1">
                                                    {userData.gmail || userData.phone || ''}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                role="menuitem"
                                                title="Đăng xuất"
                                                aria-label="Đăng xuất"
                                                onClick={() => {
                                                    setIsMenuOpen(false);
                                                    handleLogout();
                                                }}
                                                className="shrink-0 p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                                            >
                                                <LogOut size={17} />
                                            </button>
                                        </div>

                                        {/* Đường kẻ ngang thụt lề kiểu GitHub */}
                                        <div className="mx-3 my-1.5 border-t border-neutral-800" />

                                        {/* Danh sách mục điều hướng có icon */}
                                        <div className="px-1.5 space-y-0.5">
                                            {visibleDropdownLinks.map((link, index) => (
                                                <Link
                                                    key={index}
                                                    to={link.path}
                                                    onClick={() => setIsMenuOpen(false)}
                                                    role="menuitem"
                                                    className="group/item flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-neutral-200 hover:text-white hover:bg-neutral-800/80 transition-colors"
                                                >
                                                    {getDropdownIcon(link.path)}
                                                    <span className="truncate">{link.label}</span>
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* --- GIAO DIỆN KHI CHƯA ĐĂNG NHẬP --- */
                            <Link to="/auth" className="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded uppercase font-bold text-sm transition">
                                Đăng nhập
                            </Link>
                        )}
                    </div>

                </div>
            </div>
        </nav>
    );
};

export default Navbar;