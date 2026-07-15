import React from 'react';

interface StatusBadgeProps {
  status: string | null | undefined;
}

function toneOf(s: string): string {
  const t = s.toLowerCase();
  if (t.includes('hoạt động') || t.includes('sẵn sàng') || t.includes('ok'))
    return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/40';
  if (t.includes('sắp'))
    return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/40';
  if (t.includes('quá') || t.includes('quá hạn'))
    return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/40';
  if (t.includes('lỗi') || t.includes('hỏng'))
    return 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/40';
  return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const s = status?.trim() || 'Chưa rõ';
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${toneOf(s)}`}
    >
      {s}
    </span>
  );
};
