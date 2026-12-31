import React, { useState, useRef, useEffect } from 'react';
import { Camera, Mail, Phone, User, ShieldCheck, Loader2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavbar } from '../hooks/useNavbar';
import { userApi } from '../api/user/user.api';

const ProfilePage = () => {
    const { userData, setUserData } = useNavbar();
    const [isUpdating, setIsUpdating] = useState(false);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [formData, setFormData] = useState({
        fullName: '',
        phone: '',
        gmail: '',
    });

    useEffect(() => {
        if (userData) {
            setFormData({
                fullName: userData.fullName || '',
                phone: userData.phone || '',
                gmail: userData.gmail || '',
            });
            setAvatarPreview(userData.avatarUrl);
        }
    }, [userData]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setSelectedFile(file);
            setAvatarPreview(URL.createObjectURL(file));
        }
    };

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsUpdating(true);
        try {
            const data = new FormData();
            data.append('fullName', formData.fullName);
            data.append('phone', formData.phone);
            data.append('gmail', formData.gmail);

            if (selectedFile) {
                data.append('avatar', selectedFile);
            }

            const res = await userApi.updateUserProfile(data);
            const updatedUser = res;

            localStorage.setItem('userData', JSON.stringify(updatedUser));
            if (setUserData) setUserData(updatedUser);
            window.dispatchEvent(new Event('userDataUpdated'));
            toast.success('Cập nhật hồ sơ thành công!');
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Không thể cập nhật thông tin');
        } finally {
            setIsUpdating(false);
        }
    };

    return (
        // Trừ chiều cao Navbar (~80px) để cả khung card nằm gọn trong 1 màn hình laptop, không bị lẹm nút Lưu
        <div className="min-h-[calc(100vh-5rem)] bg-[#050505] text-gray-100 py-5 sm:py-7 lg:py-8 px-3 sm:px-6 lg:px-8 xl:px-12 font-sans flex items-start md:items-center">
            <div className="w-full max-w-5xl xl:max-w-6xl mx-auto">

                {/* Khung chứa nội dung chính co giãn theo nội dung, không ép min-h quá cao gây tràn màn hình */}
                <div className="bg-[#0f0f0f] border border-neutral-800 rounded-xl sm:rounded-2xl shadow-2xl flex flex-col md:flex-row overflow-hidden">

                    {/* CỘT TRÁI: THÔNG TIN CƠ BẢN & AVATAR */}
                    <div className="w-full md:w-[36%] lg:w-1/3 bg-black/40 border-b md:border-b-0 md:border-r border-neutral-800 p-6 sm:p-7 lg:p-8 flex flex-col items-center justify-center">

                        <div className="relative mb-4 sm:mb-5 group">
                            {/* Vòng tròn Avatar co giãn theo kích thước màn hình */}
                            <div className="w-28 h-28 sm:w-32 sm:h-32 md:w-36 md:h-36 lg:w-40 lg:h-40 rounded-full border-2 border-red-600 p-1 bg-neutral-900 shadow-[0_0_15px_rgba(220,38,38,0.25)] transition-all duration-300">
                                <div className="w-full h-full rounded-full bg-neutral-800 overflow-hidden flex items-center justify-center">
                                    {avatarPreview ? (
                                        <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                                    ) : (
                                        <svg className="w-full h-full text-neutral-600 p-4" fill="currentColor" viewBox="0 0 24 24"><path d="M24 20.993V24H0v-2.996A14.977 14.977 0 0112.004 15c4.904 0 9.26 2.354 11.996 5.993zM16.002 8.999a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                                    )}
                                </div>
                            </div>

                            {/* Nút Upload đè lên góc phải dưới */}
                            {uploading && (
                                <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center">
                                    <Loader2 className="w-7 h-7 sm:w-8 sm:h-8 animate-spin text-red-500" />
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="absolute bottom-1 right-1 sm:bottom-2 sm:right-2 bg-neutral-800 border border-neutral-600 text-gray-300 hover:text-white hover:bg-red-600 hover:border-red-600 p-2 sm:p-2.5 rounded-full shadow-lg transition-all focus:outline-none cursor-pointer"
                                title="Thay đổi ảnh đại diện"
                            >
                                <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
                            </button>
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" />
                        </div>

                        {/* Tên & Email - chống tràn ngang trên màn hình nhỏ */}
                        <h2 className="text-lg sm:text-xl lg:text-2xl font-bold text-white text-center mb-1 uppercase tracking-wide break-words max-w-full">
                            {userData?.fullName || 'Người dùng'}
                        </h2>
                        <p className="text-xs sm:text-sm text-gray-400 mb-3.5 text-center break-all sm:break-words max-w-full px-2">
                            {userData?.gmail || 'Chưa cập nhật email'}
                        </p>

                        {/* Badge Role */}
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-950/40 border border-red-900/50 rounded-md text-xs font-bold text-red-500 uppercase tracking-widest shadow-sm">
                            <ShieldCheck size={14} />
                            {userData?.role || 'Member'}
                        </div>
                    </div>

                    {/* CỘT PHẢI: FORM CHỈNH SỬA */}
                    <div className="w-full md:w-[64%] lg:w-2/3 p-5 sm:p-7 lg:p-9 xl:p-10 flex flex-col justify-center">
                        <div className="mb-5 sm:mb-6 lg:mb-7 border-b border-neutral-800 pb-3.5">
                            <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white uppercase tracking-tight">
                                Thông tin <span className="text-red-600">tài khoản</span>
                            </h3>
                            <p className="text-neutral-400 text-xs sm:text-sm mt-1">Quản lý thông tin cá nhân và cách liên hệ với bạn.</p>
                        </div>

                        <form onSubmit={handleUpdateProfile} className="space-y-4 sm:space-y-5 lg:space-y-6 w-full max-w-2xl">

                            {/* Dòng 1: Họ tên & Số điện thoại */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                                <div className="space-y-1.5">
                                    <label className="text-xs sm:text-sm font-semibold text-gray-300 flex items-center gap-2">
                                        <User size={16} className="text-red-500 shrink-0" /> Họ và tên
                                    </label>
                                    <input
                                        type="text"
                                        className="w-full bg-black border border-neutral-800 rounded-lg px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-white focus:ring-1 focus:ring-red-600 focus:border-red-600 outline-none transition-all placeholder:text-neutral-600"
                                        value={formData.fullName}
                                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                                        placeholder="Nhập họ và tên"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs sm:text-sm font-semibold text-gray-300 flex items-center gap-2">
                                        <Phone size={16} className="text-red-500 shrink-0" /> Số điện thoại
                                    </label>
                                    <input
                                        type="tel"
                                        className="w-full bg-black border border-neutral-800 rounded-lg px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-white focus:ring-1 focus:ring-red-600 focus:border-red-600 outline-none transition-all placeholder:text-neutral-600"
                                        value={formData.phone}
                                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        placeholder="Nhập số điện thoại"
                                    />
                                </div>
                            </div>

                            {/* Dòng 2: Email */}
                            <div className="space-y-1.5">
                                <label className="text-xs sm:text-sm font-semibold text-gray-300 flex items-center gap-2">
                                    <Mail size={16} className="text-red-500 shrink-0" /> Địa chỉ Email
                                </label>
                                <input
                                    type="email"
                                    className="w-full bg-black border border-neutral-800 rounded-lg px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-white focus:ring-1 focus:ring-red-600 focus:border-red-600 outline-none transition-all placeholder:text-neutral-600"
                                    value={formData.gmail}
                                    onChange={(e) => setFormData({ ...formData, gmail: e.target.value })}
                                    placeholder="email@example.com"
                                />
                            </div>

                            {/* Nút Submit: full-width trên mobile để dễ bấm, căn phải trên tablet/desktop */}
                            <div className="pt-2 sm:pt-3 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={isUpdating}
                                    className="w-full sm:w-auto justify-center bg-red-600 hover:bg-red-700 text-white font-bold uppercase tracking-wider text-sm py-3 sm:py-3.5 px-6 sm:px-8 rounded-lg transition-all flex items-center gap-2 disabled:bg-neutral-800 disabled:text-neutral-500 disabled:cursor-not-allowed shadow-[0_4px_15px_rgba(220,38,38,0.2)] hover:shadow-red-600/40 cursor-pointer"
                                >
                                    {isUpdating ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                                    Lưu thay đổi
                                </button>
                            </div>

                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProfilePage;