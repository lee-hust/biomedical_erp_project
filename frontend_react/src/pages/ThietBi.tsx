import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { thietBiApi } from '../api/thietbi';
import type { ThietBi, ThietBiKpi, FilterOptionsV2 } from '../api/thietbi';
import { KpiCard } from '../components/dashboard/KpiCard';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ThietBiFormModal } from '../components/thietbi/ThietBiFormModal';
import { ThietBiDetailModal } from '../components/thietbi/ThietBiDetailModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/Toast';

const PAGE_SIZE = 15;

type ModalState =
  | { kind: 'none' }
  | { kind: 'add' }
  | { kind: 'edit'; id: string }
  | { kind: 'view'; id: string }
  | { kind: 'delete'; id: string; name: string };

const EXCEL_HEADERS = [
  'Mã thiết bị',
  'Tên thiết bị',
  'Hãng sản xuất',
  'Model',
  'Serial number',
  'Thẻ tài sản',
  'Mã vạch',
  'Mã khoa',
  'Trạng thái',
  'Số lượng',
  'Đơn vị tính',
  'Giá trị mua',
  'Công suất',
  'Điện áp',
  'Ngày sử dụng',
  'Ngày kiểm định',
  'Ghi chú',
];

const EXCEL_TO_DB: Record<string, string> = {
  'Mã thiết bị': 'ma_thiet_bi',
  'Tên thiết bị': 'ten_thiet_bi',
  'Hãng sản xuất': 'hang_san_xuat',
  'Model': 'model',
  'Serial number': 'serial_number',
  'Thẻ tài sản': 'the_tai_san',
  'Mã vạch': 'ma_vach',
  'Mã khoa': 'ma_khoa',
  'Trạng thái': 'trang_thai',
  'Số lượng': 'so_luong',
  'Đơn vị tính': 'don_vi_tinh',
  'Giá trị mua': 'gia_tri_mua',
  'Công suất': 'cong_suat',
  'Điện áp': 'dien_ap',
  'Ngày sử dụng': 'ngay_su_dung',
  'Ngày kiểm định': 'ngay_tinh_khau_hao',
  'Ghi chú': 'ghi_chu',
};

export const ThietBiPage: React.FC = () => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [kpi, setKpi] = useState<ThietBiKpi | null>(null);
  const [rows, setRows] = useState<ThietBi[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<FilterOptionsV2 | null>(null);

  const [search, setSearch] = useState('');
  const [khoa, setKhoa] = useState('all');
  const [trangThai, setTrangThai] = useState('all');
  const [hanKiemDinh, setHanKiemDinh] = useState('all');
  const [page, setPage] = useState(1);

  const [modal, setModal] = useState<ModalState>({ kind: 'none' });

  const [expanded, setExpanded] = useState<Record<string, ThietBi[] | 'loading' | 'error'>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await thietBiApi.list({ search, khoa, trangThai, hanKiemDinh, page, limit: PAGE_SIZE });
      setRows(res.data || []);
      setTotal(res.pagination?.totalRecords || res.data?.length || 0);
      setTotalPages(Math.max(1, res.pagination?.totalPages || 1));
      setExpanded({});
    } catch (e) {
      console.error(e);
      setRows([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [search, khoa, trangThai, hanKiemDinh, page]);

  const reloadKpi = useCallback(() => {
    thietBiApi.kpi().then(setKpi).catch(() => setKpi(null));
  }, []);

  useEffect(() => { reloadKpi(); }, [reloadKpi]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    thietBiApi.filterOptions().then(setFilters).catch(() => setFilters(null));
  }, []);

  const resetFilters = () => {
    setSearch('');
    setKhoa('all');
    setTrangThai('all');
    setHanKiemDinh('all');
    setPage(1);
  };

  const toggleExpand = async (parentId: string) => {
    const cur = expanded[parentId];
    if (cur && cur !== 'error') {
      // Toggle off
      setExpanded((e) => {
        const c = { ...e };
        delete c[parentId];
        return c;
      });
      return;
    }
    setExpanded((e) => ({ ...e, [parentId]: 'loading' }));
    try {
      const children = await thietBiApi.children(parentId);
      setExpanded((e) => ({ ...e, [parentId]: children }));
    } catch {
      setExpanded((e) => ({ ...e, [parentId]: 'error' }));
    }
  };

  const handleMutationSuccess = (msg: string) => {
    toast.push(msg, 'success');
    setModal({ kind: 'none' });
    load();
    reloadKpi();
  };

  const handleDelete = async (reason?: string) => {
    if (modal.kind !== 'delete') return;
    await thietBiApi.thuHoiKho(modal.id, reason || 'Thu hồi lưu kho');
    toast.push('Đã chuyển thiết bị sang trạng thái Lưu kho.', 'success');
    load();
    reloadKpi();
  };

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Mau thiet bi');
    XLSX.writeFile(wb, 'mau_import_thiet_bi.xlsx');
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const first = wb.SheetNames[0];
      const ws = wb.Sheets[first];
      const json: Record<string, unknown>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
      if (!json.length) {
        toast.push('File Excel không có dữ liệu.', 'error');
        return;
      }
      const mapped = json.map((row) => {
        const out: Record<string, unknown> = {};
        for (const [excelKey, dbKey] of Object.entries(EXCEL_TO_DB)) {
          if (row[excelKey] !== undefined && row[excelKey] !== '') out[dbKey] = row[excelKey];
        }
        return out;
      });
      const res = await thietBiApi.importExcel(mapped);
      const parts: string[] = [];
      if (res.so_luong_thanh_cong) parts.push(`${res.so_luong_thanh_cong} thêm mới`);
      if (res.so_luong_di_chuyen) parts.push(`${res.so_luong_di_chuyen} điều chuyển`);
      if (res.so_luong_trung) parts.push(`${res.so_luong_trung} trùng`);
      toast.push(`Import xong: ${parts.join(', ') || 'không có bản ghi thay đổi'}.`, 'success');
      load();
      reloadKpi();
    } catch (err) {
      toast.push(`Lỗi import: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Quản lý thiết bị"
        subtitle="Danh mục toàn bộ thiết bị y tế trong bệnh viện"
        right={
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleExcelFile}
            />
            <button
              onClick={handleDownloadTemplate}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 font-bold text-xs shadow-sm cursor-pointer flex items-center gap-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition"
            >
              <i className="fa-solid fa-file-arrow-down"></i>
              <span>Tải mẫu</span>
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-lg shadow-emerald-500/20 cursor-pointer flex items-center gap-2 transition"
            >
              <i className="fa-solid fa-file-excel"></i>
              <span>Import Excel</span>
            </button>
            <button
              onClick={() => setModal({ kind: 'add' })}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg shadow-blue-500/20 cursor-pointer flex items-center gap-2 transition"
            >
              <i className="fa-solid fa-plus"></i>
              <span>Thêm thiết bị</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiCard label="Tổng thiết bị" value={kpi?.tong_thiet_bi || 0} icon="fa-microscope" tone="blue" />
        <KpiCard label="Sẵn sàng" value={kpi?.san_sang || 0} icon="fa-heart-pulse" tone="teal" />
        <KpiCard label="Tỷ lệ sẵn sàng" value={kpi?.ty_le_san_sang || 0} icon="fa-percent" tone="emerald" decimals={1} suffix="%" />
        <KpiCard label="Cảnh báo kiểm định" value={kpi?.canh_bao_kiem_dinh || 0} icon="fa-triangle-exclamation" tone="amber" warning={(kpi?.canh_bao_kiem_dinh || 0) > 0} />
        <KpiCard label="Quá hạn kiểm định" value={kpi?.qua_han_kiem_dinh || 0} icon="fa-calendar-xmark" tone="rose" critical={(kpi?.qua_han_kiem_dinh || 0) > 0} />
        <KpiCard label="Thiết bị báo lỗi" value={kpi?.bao_loi || 0} icon="fa-screwdriver-wrench" tone="red" critical={(kpi?.bao_loi || 0) > 0} />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4 items-end">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400 mb-1.5">
              Tìm kiếm
            </label>
            <div className="relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
              <input
                type="text"
                value={search}
                onChange={(e) => { setPage(1); setSearch(e.target.value); }}
                placeholder="Tên, mã, serial, mã vạch..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400 mb-1.5">
              Khoa / Phòng
            </label>
            <select
              value={khoa}
              onChange={(e) => { setPage(1); setKhoa(e.target.value); }}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Tất cả khoa/phòng</option>
              {(filters?.khoa || []).map((k) => (
                <option key={k.ma_khoa} value={k.ma_khoa}>{k.ten_khoa}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400 mb-1.5">
              Trạng thái vận hành
            </label>
            <select
              value={trangThai}
              onChange={(e) => { setPage(1); setTrangThai(e.target.value); }}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Tất cả trạng thái</option>
              {(filters?.trangThai || ['hoạt động', 'sắp kiểm định', 'quá kiểm định', 'lỗi', 'hỏng']).map((t) => (
                <option key={t} value={t.charAt(0).toUpperCase() + t.slice(1)}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400 mb-1.5">
                Hạn kiểm định
              </label>
              <select
                value={hanKiemDinh}
                onChange={(e) => { setPage(1); setHanKiemDinh(e.target.value); }}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Tất cả</option>
                <option value="an_toan">An toàn (còn hạn)</option>
                <option value="sap_het">Sắp hết hạn (&lt;30 ngày)</option>
                <option value="qua_han">Quá hạn (nghiêm trọng)</option>
              </select>
            </div>
            <button
              onClick={resetFilters}
              title="Đặt lại bộ lọc"
              className="px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer text-xs font-bold"
            >
              <i className="fa-solid fa-rotate-left"></i>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-slate-400 font-semibold mb-3">
          <span>Hiển thị {rows.length} / {total.toLocaleString('vi-VN')} thiết bị</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-gray-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400 font-bold">
                <th className="p-3 w-8"></th>
                <th className="p-3">Tên thiết bị</th>
                <th className="p-3">Mã / Model</th>
                <th className="p-3">Serial</th>
                <th className="p-3">Khoa</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3">Ngày kiểm định</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gray-400 text-xs">
                    <i className="fa-solid fa-spinner fa-spin mr-2"></i>Đang tải...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gray-400 italic text-xs">
                    Không có dữ liệu.
                  </td>
                </tr>
              ) : (
                rows.map((tb) => {
                  const childState = expanded[tb.ma_thiet_bi];
                  const isOpen = !!childState;
                  return (
                    <React.Fragment key={tb.ma_thiet_bi}>
                      <tr className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 transition text-xs">
                        <td className="p-2">
                          <button
                            onClick={() => toggleExpand(tb.ma_thiet_bi)}
                            title="Xem linh kiện con"
                            className="w-6 h-6 rounded text-blue-500 hover:text-blue-700 cursor-pointer flex items-center justify-center"
                          >
                            <i className={`fa-solid ${isOpen ? 'fa-square-caret-down' : 'fa-square-caret-right'} text-sm`}></i>
                          </button>
                        </td>
                        <td className="p-3 font-semibold text-gray-900 dark:text-slate-100 max-w-[260px] truncate" title={tb.ten_thiet_bi}>
                          {tb.ten_thiet_bi}
                        </td>
                        <td className="p-3">
                          <div className="font-mono text-[10px] text-gray-500 dark:text-slate-500">{tb.ma_thiet_bi}</div>
                          <div className="font-semibold text-blue-600 dark:text-blue-400">{tb.model || '—'}</div>
                        </td>
                        <td className="p-3 font-mono text-[11px]">{tb.serial_number || '—'}</td>
                        <td className="p-3">{tb.ten_khoa || <span className="italic text-gray-400">Chưa bàn giao</span>}</td>
                        <td className="p-3"><StatusBadge status={tb.trang_thai} /></td>
                        <td className="p-3 font-mono text-[11px] text-gray-600 dark:text-slate-400">
                          {tb.ngay_tinh_khau_hao ? new Date(tb.ngay_tinh_khau_hao).toLocaleDateString('vi-VN') : '—'}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-end gap-1">
                            <IconBtn onClick={() => setModal({ kind: 'view', id: tb.ma_thiet_bi })} icon="fa-eye" tone="blue" title="Xem hồ sơ" />
                            <IconBtn onClick={() => setModal({ kind: 'edit', id: tb.ma_thiet_bi })} icon="fa-pen-to-square" tone="amber" title="Sửa" />
                            <IconBtn onClick={() => setModal({ kind: 'delete', id: tb.ma_thiet_bi, name: tb.ten_thiet_bi })} icon="fa-trash-can" tone="red" title="Thu hồi kho" />
                          </div>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-slate-50/70 dark:bg-slate-800/20">
                          <td className="p-2"></td>
                          <td colSpan={7} className="p-3">
                            {childState === 'loading' ? (
                              <p className="text-xs text-gray-400 italic"><i className="fa-solid fa-spinner fa-spin mr-1"></i>Đang tải linh kiện con...</p>
                            ) : childState === 'error' ? (
                              <p className="text-xs text-red-500 italic">Lỗi tải linh kiện con.</p>
                            ) : Array.isArray(childState) && childState.length === 0 ? (
                              <p className="text-xs text-gray-400 italic">Không có linh kiện con.</p>
                            ) : Array.isArray(childState) ? (
                              <div className="space-y-1">
                                {childState.map((c) => (
                                  <div key={c.ma_thiet_bi} className="flex items-center gap-3 text-[11px] px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
                                    <i className="fa-solid fa-diagram-project text-blue-500 shrink-0"></i>
                                    <span className="font-semibold text-gray-800 dark:text-slate-200 flex-1 truncate">{c.ten_thiet_bi}</span>
                                    <span className="font-mono text-gray-400">{c.model || '—'}</span>
                                    <span className="font-mono text-gray-500">{c.serial_number || '—'}</span>
                                    <StatusBadge status={c.trang_thai} />
                                    <button
                                      onClick={() => setModal({ kind: 'view', id: c.ma_thiet_bi })}
                                      className="text-blue-500 hover:text-blue-700 cursor-pointer text-xs"
                                      title="Xem"
                                    >
                                      <i className="fa-solid fa-eye"></i>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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

      <ThietBiFormModal
        isOpen={modal.kind === 'add' || modal.kind === 'edit'}
        onClose={() => setModal({ kind: 'none' })}
        mode={modal.kind === 'edit' ? 'edit' : 'add'}
        deviceId={modal.kind === 'edit' ? modal.id : undefined}
        onSuccess={handleMutationSuccess}
      />

      <ThietBiDetailModal
        isOpen={modal.kind === 'view'}
        onClose={() => setModal({ kind: 'none' })}
        deviceId={modal.kind === 'view' ? modal.id : null}
      />

      <ConfirmModal
        isOpen={modal.kind === 'delete'}
        onClose={() => setModal({ kind: 'none' })}
        onConfirm={handleDelete}
        title="Thu hồi lưu kho"
        confirmLabel="Thu hồi"
        tone="danger"
        reasonRequired
        reasonLabel="Lý do thu hồi"
        reasonPlaceholder="VD: Hư hỏng không sửa được..."
        message={
          modal.kind === 'delete' ? (
            <>
              Bạn có chắc muốn thu hồi thiết bị <strong className="text-gray-900 dark:text-slate-100">{modal.name}</strong>?
              Thiết bị và các linh kiện con sẽ chuyển sang trạng thái <em>Lưu kho</em>.
            </>
          ) : null
        }
      />
    </>
  );
};

const IconBtn: React.FC<{ onClick: () => void; icon: string; tone: 'blue' | 'amber' | 'red'; title: string }> = ({
  onClick, icon, tone, title,
}) => {
  const toneMap = {
    blue: 'text-blue-500 hover:bg-blue-500',
    amber: 'text-amber-500 hover:bg-amber-500',
    red: 'text-red-500 hover:bg-red-500',
  };
  return (
    <button
      onClick={onClick}
      title={title}
      className={`w-8 h-8 rounded-lg ${toneMap[tone]} hover:text-white transition cursor-pointer flex items-center justify-center`}
    >
      <i className={`fa-solid ${icon} text-xs`}></i>
    </button>
  );
};
