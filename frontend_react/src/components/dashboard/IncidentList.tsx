import React from 'react';
import type { SuCo } from '../../api/dashboard';

interface IncidentListProps {
  items: SuCo[];
}

export const IncidentList: React.FC<IncidentListProps> = ({ items }) => {
  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col h-full">
      <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-700 pb-3">
        <h3 className="text-sm font-black text-gray-800 dark:text-slate-100">Thiết bị cần xử lý ngay</h3>
        <span className="text-xs font-bold text-blue-600 dark:text-blue-400">Xem tất cả</span>
      </div>

      {items.length === 0 ? (
        <div className="text-center italic text-gray-400 py-6 text-xs">
          Không có sự cố cần xử lý ngay.
        </div>
      ) : (
        <div className="mt-4 space-y-3 flex-1">
          {items.map((sc, i) => (
            <div
              key={i}
              className="flex justify-between items-start p-3 rounded-xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/30"
            >
              <div className="min-w-0">
                <p className="font-bold text-gray-900 dark:text-gray-100 text-sm truncate">
                  {sc.ten_thiet_bi}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium mt-0.5 truncate">
                  Khoa: {sc.ten_khoa} • Lỗi: {sc.noi_dung_loi}
                </p>
              </div>
              <span className="text-[10px] font-bold text-purple-600 bg-purple-100/80 dark:bg-purple-500/10 dark:text-purple-400 px-2 py-0.5 rounded-md shrink-0 ml-2">
                Vừa xong
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
