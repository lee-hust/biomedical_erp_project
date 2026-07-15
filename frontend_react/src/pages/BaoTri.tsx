import React, { useCallback, useEffect, useState } from 'react';
import { baoTriApi } from '../api/baotri';
import type { KiemDinhRow, DoiTac } from '../api/baotri';
import { KpiCard } from '../components/dashboard/KpiCard';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';

const PAGE_SIZE = 15;

export const BaoTriPage: React.FC = () => {
  const [rows, setRows] = useState<KiemDinhRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [doiTacs, setDoiTacs] = useState<DoiTac[]>([]);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await baoTriApi.kiemDinh({ page, limit: PAGE_SIZE, search });
      setRows(res.data || []);
      setTotal(res.total || res.data?.length || 0);
    } catch (e) {
      console.error(e);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    baoTriApi.nhaCungCap().then(setDoiTacs).catch(() => setDoiTacs([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const quaHan = rows.filter((r) => (r.trang_thai || '').toLowerCase().includes('quá')).length;
  const sap = rows.filter((r) => (r.trang_thai || '').toLowerCase().includes('sắp')).length;

  return (
    <>
      <PageHeader
        title="Bảo trì & Kiểm định"
        subtitle="Theo dõi lịch kiểm định thiết bị và đối tác bảo trì"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="Đang theo dõi" value={total} icon="fa-clipboard-list" tone="blue" />
        <KpiCard label="Sắp kiểm định (trang này)" value={sap} icon="fa-hourglass-half" tone="amber" warning={sap > 0} />
        <KpiCard label="Quá hạn (trang này)" value={quaHan} icon="fa-calendar-xmark" tone="rose" critical={quaHan > 0} />
        <KpiCard label="Đối tác bảo trì" value={doiTacs.length} icon="fa-handshake" tone="emerald" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
            <h3 className="text-sm font-black text-gray-800 dark:text-slate-100">Danh sách thiết bị cần kiểm định</h3>
            <div className="relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
              <input
                type="text"
                value={search}
                onChange={(e) => { setPage(1); setSearch(e.target.value); }}
                placeholder="Tìm..."
                className="pl-9 pr-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[220px]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-gray-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400 font-bold">
                  <th className="p-3">Thiết bị</th>
                  <th className="p-3">Model / Serial</th>
                  <th className="p-3">Khoa</th>
                  <th className="p-3">Hạn kiểm định</th>
                  <th className="p-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="p-8 text-center text-gray-400 text-xs"><i className="fa-solid fa-spinner fa-spin mr-2"></i>Đang tải...</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={5} className="p-8 text-center text-gray-400 italic text-xs">Không có dữ liệu.</td></tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.ma_thiet_bi} className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 transition text-xs">
                      <td className="p-3 font-semibold text-gray-900 dark:text-slate-100 max-w-[260px] truncate" title={r.ten_thiet_bi}>{r.ten_thiet_bi}</td>
                      <td className="p-3">
                        <div className="text-blue-600 dark:text-blue-400 font-semibold">{r.model || '—'}</div>
                        <div className="font-mono text-[10px] text-gray-500">{r.serial_number || '—'}</div>
                      </td>
                      <td className="p-3">{r.ten_khoa || '—'}</td>
                      <td className="p-3 font-mono text-[11px]">{r.han_kiem_dinh || '—'}</td>
                      <td className="p-3"><StatusBadge status={r.trang_thai} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 mt-4 text-xs">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-chevron-left"></i>
              </button>
              <span className="font-semibold text-gray-600 dark:text-slate-300">Trang {page} / {totalPages}</span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-chevron-right"></i>
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-black text-gray-800 dark:text-slate-100 border-b border-gray-100 dark:border-slate-700 pb-3">
            Đối tác bảo trì
          </h3>
          {doiTacs.length === 0 ? (
            <p className="text-center italic text-gray-400 py-6 text-xs">Chưa có đối tác nào.</p>
          ) : (
            <div className="mt-3 space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {doiTacs.map((dt) => (
                <div key={dt.ma_doi_tac} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-700/40">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 dark:text-slate-100 text-xs truncate">{dt.ten_doi_tac}</p>
                      <p className="text-[10px] font-mono text-gray-500 dark:text-slate-500">{dt.ma_doi_tac}</p>
                    </div>
                    {dt.danh_gia != null && (
                      <span className="text-[10px] font-bold text-amber-500 shrink-0">
                        <i className="fa-solid fa-star mr-0.5"></i>{Number(dt.danh_gia).toFixed(1)}
                      </span>
                    )}
                  </div>
                  {dt.so_dien_thoai && (
                    <p className="text-[10px] text-gray-500 dark:text-slate-400 mt-1">
                      <i className="fa-solid fa-phone mr-1"></i>{dt.so_dien_thoai}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
