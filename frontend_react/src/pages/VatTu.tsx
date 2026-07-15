import React, { useCallback, useEffect, useState } from 'react';
import { vatTuApi } from '../api/vattu';
import type { VatTu, VatTuKpi } from '../api/vattu';
import { KpiCard } from '../components/dashboard/KpiCard';
import { PageHeader } from '../components/ui/PageHeader';

const PAGE_SIZE = 15;

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr).getTime();
  const now = Date.now();
  return Math.round((d - now) / (1000 * 60 * 60 * 24));
}

function fmtDate(s: string | null): string {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}

function fmtMoney(v: string | number): string {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  if (isNaN(n)) return '—';
  return n.toLocaleString('vi-VN');
}

export const VatTuPage: React.FC = () => {
  const [kpi, setKpi] = useState<VatTuKpi | null>(null);
  const [rows, setRows] = useState<VatTu[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const [nhomList, setNhomList] = useState<string[]>([]);
  const [hangList, setHangList] = useState<string[]>([]);

  const [search, setSearch] = useState('');
  const [nhom, setNhom] = useState('');
  const [hang, setHang] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vatTuApi.list({ search, nhom, hang, page, limit: PAGE_SIZE });
      setRows(res.data || []);
      setTotal(res.total || res.data?.length || 0);
    } catch (e) {
      console.error(e);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [search, nhom, hang, page]);

  useEffect(() => {
    vatTuApi.kpi().then(setKpi).catch(() => setKpi(null));
    vatTuApi.nhom().then(setNhomList).catch(() => setNhomList([]));
    vatTuApi.hang().then(setHangList).catch(() => setHangList([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Quản lý vật tư"
        subtitle="Kho vật tư tiêu hao, hóa chất và phụ kiện y tế"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="Tổng vật tư" value={Number(kpi?.tong_vat_tu) || 0} icon="fa-box-archive" tone="emerald" />
        <KpiCard
          label="Giá trị kho"
          value={Number(kpi?.tong_gia_tri) || 0}
          icon="fa-sack-dollar"
          tone="purple"
          suffix="VND"
        />
        <KpiCard
          label="Sắp hết định mức"
          value={Number(kpi?.vat_tu_thap) || 0}
          icon="fa-arrow-trend-down"
          tone="amber"
          warning={(Number(kpi?.vat_tu_thap) || 0) > 0}
        />
        <KpiCard
          label="Sắp hết hạn"
          value={Number(kpi?.vat_tu_sap_het_han) || 0}
          icon="fa-hourglass-half"
          tone="red"
          critical={(Number(kpi?.vat_tu_sap_het_han) || 0) > 0}
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
              <input
                type="text"
                value={search}
                onChange={(e) => { setPage(1); setSearch(e.target.value); }}
                placeholder="Tìm theo tên, mã..."
                className="pl-9 pr-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[240px]"
              />
            </div>
            <select
              value={nhom}
              onChange={(e) => { setPage(1); setNhom(e.target.value); }}
              className="px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Mọi nhóm</option>
              {nhomList.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <select
              value={hang}
              onChange={(e) => { setPage(1); setHang(e.target.value); }}
              className="px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Mọi hãng</option>
              {hangList.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          <span className="text-xs text-gray-500 dark:text-slate-400 font-semibold">
            {total.toLocaleString('vi-VN')} bản ghi
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-gray-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400 font-bold">
                <th className="p-3">Tên vật tư</th>
                <th className="p-3">Nhóm</th>
                <th className="p-3">Hãng</th>
                <th className="p-3 text-right">Tồn kho</th>
                <th className="p-3 text-right">Định mức</th>
                <th className="p-3 text-right">Đơn giá</th>
                <th className="p-3">Lô / HSD</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-400 text-xs">
                    <i className="fa-solid fa-spinner fa-spin mr-2"></i>Đang tải...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-400 italic text-xs">
                    Không có dữ liệu.
                  </td>
                </tr>
              ) : (
                rows.map((vt, i) => {
                  const belowMin = vt.tong_ton_kho < vt.muc_toi_thieu;
                  const days = daysUntil(vt.han_su_dung);
                  const expiring = days !== null && days <= 60;
                  return (
                    <tr
                      key={`${vt.id}-${vt.id_lo}-${i}`}
                      className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 transition text-xs"
                    >
                      <td className="p-3">
                        <div className="font-semibold text-gray-900 dark:text-slate-100">{vt.ten_vat_tu}</div>
                        <div className="font-mono text-[10px] text-gray-500 dark:text-slate-500">{vt.ma_vat_tu}</div>
                      </td>
                      <td className="p-3">{vt.nhom_vat_tu}</td>
                      <td className="p-3">{vt.hang_san_xuat}</td>
                      <td className={`p-3 text-right font-mono font-bold ${belowMin ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {vt.tong_ton_kho.toLocaleString('vi-VN')} {vt.don_vi_tinh}
                      </td>
                      <td className="p-3 text-right font-mono text-gray-500">{vt.muc_toi_thieu.toLocaleString('vi-VN')}</td>
                      <td className="p-3 text-right font-mono">{fmtMoney(vt.gia_nhap)}</td>
                      <td className="p-3">
                        <div className="font-mono text-[10px] text-gray-500">{vt.so_lo_san_xuat || '—'}</div>
                        <div className={`text-[11px] font-semibold ${expiring ? 'text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-slate-300'}`}>
                          HSD: {fmtDate(vt.han_su_dung)}
                          {days !== null && days > 0 && expiring && ` (còn ${days} ngày)`}
                        </div>
                      </td>
                    </tr>
                  );
                })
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
            <span className="font-semibold text-gray-600 dark:text-slate-300">
              Trang {page} / {totalPages}
            </span>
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
    </>
  );
};
