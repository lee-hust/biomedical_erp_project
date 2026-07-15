import React from 'react';
import type { TinhTrangKhoa } from '../../api/dashboard';

interface MapCellsProps {
  items: TinhTrangKhoa[];
}

function toneOf(pct: number) {
  if (pct < 50)
    return {
      text: 'text-purple-600 dark:text-purple-400',
      sub: 'text-purple-500 font-bold',
      bg: 'bg-purple-50 dark:bg-purple-950/30 border-purple-100 dark:border-purple-900/40',
    };
  if (pct < 80)
    return {
      text: 'text-teal-600 dark:text-teal-400',
      sub: 'text-teal-500 font-bold',
      bg: 'bg-teal-50 dark:bg-teal-950/30 border-teal-100 dark:border-teal-900/40',
    };
  return {
    text: 'text-blue-600 dark:text-blue-400',
    sub: 'text-gray-400 font-medium',
    bg: 'bg-blue-50 dark:bg-blue-950/30 border-blue-100 dark:border-blue-900/40',
  };
}

export const MapCells: React.FC<MapCellsProps> = ({ items }) => {
  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between h-full">
      <div>
        <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-700 pb-3">
          <h3 className="text-sm font-black text-gray-800 dark:text-slate-100">
            Bản đồ 2D tình trạng theo khoa
          </h3>
        </div>

        {items.length === 0 ? (
          <div className="text-center text-xs text-gray-400 py-6">Không có dữ liệu</div>
        ) : (
          <div className="grid grid-cols-3 gap-3 pt-4">
            {items.map((k, i) => {
              const t = toneOf(k.ty_le);
              return (
                <div key={i} className={`p-3 rounded-xl border ${t.bg}`}>
                  <p className={`text-xs font-bold ${t.text} truncate`}>{k.ten_khoa}</p>
                  <p className={`text-[10px] mt-1 ${t.sub}`}>
                    Vận hành: {k.ty_le}% ({k.so_hoat_dong}/{k.tong_so})
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-x-6 gap-y-1.5 text-[10px] font-bold text-gray-400 mt-4 border-t border-gray-100 dark:border-slate-700/50 pt-3">
        <span className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block"></span>
          <span>Hoạt động tốt</span>
        </span>
        <span className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-500 inline-block"></span>
          <span>Sắp bảo trì</span>
        </span>
        <span className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block"></span>
          <span>Đang có lỗi xử lý</span>
        </span>
      </div>
    </div>
  );
};
