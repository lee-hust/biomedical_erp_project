import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export const AppLayout: React.FC = () => {
  return (
    <div className="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50 antialiased min-h-screen flex transition-colors duration-300">
      <Sidebar />

      <div className="flex-1 pl-64 flex flex-col min-h-screen">
        <Header />
        <main className="p-6 space-y-6 flex-grow">
          <Outlet />
        </main>

        <footer className="h-10 bg-white/80 dark:bg-slate-900/50 border-t border-gray-200/50 dark:border-slate-800 px-8 flex items-center justify-between text-[11px] text-gray-400 font-semibold">
          <span>© 2026 Hospital Biomedical ERP. Bảo lưu mọi quyền.</span>
          <div className="flex items-center space-x-4">
            <span>Phiên bản hệ thống 2.3.1</span>
            <span className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
              <span className="text-gray-500 dark:text-slate-400">Kết nối máy chủ ổn định</span>
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};
