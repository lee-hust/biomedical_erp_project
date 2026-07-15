import React from 'react';
import { PageHeader } from './PageHeader';

interface ComingSoonProps {
  title: string;
  subtitle?: string;
  icon: string;
  note?: string;
}

export const ComingSoon: React.FC<ComingSoonProps> = ({ title, subtitle, icon, note }) => (
  <>
    <PageHeader title={title} subtitle={subtitle} />
    <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-12 shadow-sm flex flex-col items-center justify-center text-center min-h-[420px]">
      <div className="w-20 h-20 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-500 dark:text-blue-400 flex items-center justify-center text-4xl shadow-inner">
        <i className={`fa-solid ${icon}`}></i>
      </div>
      <h2 className="mt-6 text-xl font-black text-gray-800 dark:text-slate-100">Đang được port sang React</h2>
      <p className="mt-2 text-sm text-gray-500 dark:text-slate-400 max-w-md">
        {note || 'Module này đã hoàn thiện ở phiên bản HTML/JS gốc. Sẽ được chuyển đổi sang React trong lần cập nhật kế tiếp.'}
      </p>
    </div>
  </>
);
