import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

function initials(name?: string | null): string {
  if (!name) return '--';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const av = initials(user?.ho_ten);

  return (
    <header className="h-16 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm border-b border-gray-200/80 dark:border-slate-800 px-8 flex items-center justify-end sticky top-0 z-20 shadow-sm transition-colors duration-200">
      <div className="flex items-center space-x-4">
        <button
          onClick={toggleTheme}
          title="Chuyển đổi giao diện Sáng/Tối"
          className="p-2 bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-amber-400 rounded-xl hover:bg-gray-200 dark:hover:bg-slate-700 transition shadow-sm cursor-pointer flex items-center justify-center w-9 h-9"
        >
          <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-sm`}></i>
        </button>

        <div className="relative" ref={wrapRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center space-x-2.5 pl-3 pr-1.5 py-1 bg-gray-50/60 border border-gray-200 hover:bg-gray-100 dark:bg-slate-800/40 dark:border-slate-700/80 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer shadow-sm"
          >
            <div className="text-right overflow-hidden max-w-[140px] hidden sm:block space-y-0.5">
              <span className="font-bold block text-gray-900 dark:text-slate-200 text-[11px] truncate leading-tight">
                {user?.ho_ten || 'Đang tải...'}
              </span>
              <span className="text-slate-400 dark:text-slate-500 block text-[9px] uppercase tracking-wider font-extrabold truncate leading-none">
                {user?.quyen_han || '...'}
              </span>
            </div>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-extrabold text-[11px] shadow-md shadow-blue-500/10 shrink-0 font-mono">
              {av}
            </div>
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-xl shadow-2xl w-52 overflow-hidden z-50">
              <div className="p-3 border-b border-gray-100 dark:border-slate-800/60 flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-extrabold text-[11px] font-mono">
                  {av}
                </div>
                <div className="overflow-hidden space-y-0.5">
                  <span className="font-bold block text-gray-900 dark:text-slate-100 text-xs truncate leading-tight">
                    {user?.ho_ten}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500 block text-[9px] uppercase tracking-wider font-extrabold truncate leading-none">
                    {user?.chuc_vu || user?.quyen_han}
                  </span>
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                <button className="w-full flex items-center space-x-2 px-2.5 py-2 rounded-lg text-gray-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-800/60 hover:text-gray-900 dark:hover:text-white transition text-xs font-semibold text-left cursor-pointer">
                  <i className="fa-regular fa-user text-[10px]"></i>
                  <span>Hồ sơ tài khoản</span>
                </button>
                <button className="w-full flex items-center space-x-2 px-2.5 py-2 rounded-lg text-gray-500 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-800/60 hover:text-gray-900 dark:hover:text-white transition text-xs font-semibold text-left cursor-pointer">
                  <i className="fa-solid fa-sliders text-[10px]"></i>
                  <span>Cài đặt cá nhân</span>
                </button>
                <div className="my-1 border-t border-gray-100 dark:border-slate-800/60"></div>
                <button
                  onClick={logout}
                  className="w-full flex items-center space-x-2 px-2.5 py-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition text-xs font-bold text-left cursor-pointer"
                >
                  <i className="fa-solid fa-right-from-bracket text-[10px]"></i>
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
