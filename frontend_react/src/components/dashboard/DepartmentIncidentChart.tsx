import React from 'react';
import type { SuCoTheoKhoa } from '../../api/dashboard';

interface Props {
  data: SuCoTheoKhoa[];
}

export const DepartmentIncidentChart: React.FC<Props> = ({ data }) => {
  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col h-full">
      <div className="flex justify-between items-center border-b border-gray-100 dark:border-slate-700 pb-3">
        <h3 className="text-sm font-black text-gray-800 dark:text-slate-100">Mật độ sự cố theo khoa</h3>
        <span className="text-[10px] font-bold text-gray-400 uppercase">Phân tích</span>
      </div>

      <div className="relative flex-1 min-h-[260px] mt-4">
        {data.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs italic text-gray-400">
            Chưa có sự cố nào đang mở
          </div>
        ) : (
          <div className="space-y-2">
            {(() => {
              const max = Math.max(...data.map((d) => d.so_luong_su_co), 1);
              return data.map((row, i) => {
                const pct = Math.max((row.so_luong_su_co / max) * 100, 6);
                return (
                  <div key={i} className="flex items-center space-x-3 text-xs">
                    <div className="w-24 truncate font-bold text-gray-700 dark:text-slate-300">
                      {row.ten_khoa}
                    </div>
                    <div className="flex-1 h-4 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded bg-gradient-to-r from-purple-400 to-purple-700 transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      ></div>
                    </div>
                    <div className="w-10 text-right font-mono font-bold text-purple-600 dark:text-purple-400">
                      {row.so_luong_su_co}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        )}
      </div>

      <div className="flex justify-between items-center text-[10px] text-gray-400 font-bold pt-3 border-t border-gray-100 dark:border-slate-700/50 mt-4">
        <span>Thấp (An toàn)</span>
        <div className="w-32 h-2 rounded bg-gradient-to-r from-blue-100 via-teal-300 to-purple-600"></div>
        <span>Cao (Nguy cơ)</span>
      </div>
    </div>
  );
};
