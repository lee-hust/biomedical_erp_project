import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';
import { thietBiApi } from '../../api/thietbi';
import type {
  ThietBiDetail,
  RepairLog,
  MaintenanceLog,
} from '../../api/thietbi';
import { ConsumableTab } from './ConsumableTab';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  deviceId: string | null;
}

type Tab = 'info' | 'sua-chua' | 'bao-tri' | 'vat-tu';

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'info', label: 'Thông tin chung', icon: 'fa-circle-info' },
  { key: 'sua-chua', label: 'Nhật ký sửa chữa', icon: 'fa-clipboard-list' },
  { key: 'bao-tri', label: 'Lịch bảo trì', icon: 'fa-calendar-check' },
  { key: 'vat-tu', label: 'Vật tư đi kèm', icon: 'fa-box' },
];

function fmtDate(s: string | null | undefined): string {
  if (!s) return '—';
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString('vi-VN');
}

function fmtMoney(v: number | string | null | undefined): string {
  if (v == null || v === '') return '—';
  const n = typeof v === 'string' ? parseFloat(v) : v;
  if (isNaN(n)) return '—';
  return n.toLocaleString('vi-VN');
}

export const ThietBiDetailModal: React.FC<Props> = ({ isOpen, onClose, deviceId }) => {
  const [tab, setTab] = useState<Tab>('info');
  const [detail, setDetail] = useState<ThietBiDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [repairs, setRepairs] = useState<RepairLog[]>([]);
  const [maints, setMaints] = useState<MaintenanceLog[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !deviceId) return;
    setTab('info');
    setLoadingDetail(true);
    thietBiApi
      .detail(deviceId)
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoadingDetail(false));
  }, [isOpen, deviceId]);

  useEffect(() => {
    if (!isOpen || !deviceId) return;
    setTabLoading(true);
    const p =
      tab === 'sua-chua'
        ? thietBiApi.repairHistory(deviceId).then(setRepairs).catch(() => setRepairs([]))
        : tab === 'bao-tri'
        ? thietBiApi
            .maintenanceSchedule(deviceId)
            .then(setMaints)
            .catch(() => setMaints([]))
        : Promise.resolve();
    p.finally(() => setTabLoading(false));
  }, [tab, deviceId, isOpen]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={detail?.ten_thiet_bi || 'Hồ sơ thiết bị'}
      subtitle={detail?.ma_thiet_bi || deviceId || undefined}
      icon="fa-laptop-medical"
      size="xl"
    >
      {loadingDetail ? (
        <div className="p-12 text-center text-gray-400">
          <i className="fa-solid fa-spinner fa-spin text-2xl"></i>
        </div>
      ) : !detail ? (
        <div className="p-12 text-center text-gray-400 italic text-sm">Không tải được chi tiết.</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1 border-b border-gray-100 dark:border-slate-800 mb-4">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
                  tab === t.key
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
                }`}
              >
                <i className={`fa-solid ${t.icon} text-[11px]`}></i>
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {tab === 'info' && <InfoTab detail={detail} />}
          {tab === 'sua-chua' && <RepairTab loading={tabLoading} rows={repairs} />}
          {tab === 'bao-tri' && <MaintenanceTab loading={tabLoading} rows={maints} />}
          {tab === 'vat-tu' && deviceId && <ConsumableTab deviceId={deviceId} />}
        </>
      )}
    </Modal>
  );
};

const InfoTab: React.FC<{ detail: ThietBiDetail }> = ({ detail }) => (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
    <div className="lg:col-span-1 flex flex-col items-center">
      <div className="w-full aspect-square rounded-2xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center border border-gray-100 dark:border-slate-700 overflow-hidden">
        {detail.hinh_anh ? (
          <img src={detail.hinh_anh} alt={detail.ten_thiet_bi} className="w-full h-full object-cover" />
        ) : (
          <i className="fa-solid fa-laptop-medical text-6xl text-blue-400"></i>
        )}
      </div>
      <div className="w-full mt-4 space-y-2 text-xs">
        <Row label="Trạng thái">
          <StatusBadge status={detail.trang_thai} />
        </Row>
        <Row label="Khoa" value={detail.ten_khoa || detail.ma_khoa || '—'} />
        <Row label="Mã tài sản" mono value={detail.the_tai_san || '—'} />
        <Row label="Mã vạch" mono value={detail.ma_vach || '—'} />
      </div>
    </div>

    <div className="lg:col-span-2 space-y-5">
      <Section title="Thông số vật lý">
        <Grid2>
          <Row label="Hãng sản xuất" value={detail.hang_san_xuat || '—'} />
          <Row label="Model" value={detail.model || '—'} />
          <Row label="Số serial" mono value={detail.serial_number || '—'} />
          <Row label="Đơn vị / SL" value={`${detail.don_vi_tinh || '—'} / ${detail.so_luong ?? 1}`} />
          <Row label="Điện áp" value={detail.dien_ap || '—'} />
          <Row label="Công suất" value={detail.cong_suat || '—'} />
        </Grid2>
      </Section>

      <Section title="Quản lý tài chính & thời gian">
        <Grid2>
          <Row label="Giá trị mua" value={`${fmtMoney(detail.gia_tri_mua)} VND`} />
          <Row label="Ngày sử dụng" value={fmtDate(detail.ngay_su_dung)} />
          <Row label="Ngày kiểm định kế tiếp" value={fmtDate(detail.ngay_tinh_khau_hao)} />
          <Row label="Thiết bị cha" mono value={detail.ma_thiet_bi_cha || '—'} />
        </Grid2>
      </Section>

      {detail.ghi_chu && (
        <Section title="Ghi chú">
          <p className="text-sm text-gray-700 dark:text-slate-300 whitespace-pre-wrap">{detail.ghi_chu}</p>
        </Section>
      )}
    </div>
  </div>
);

const RepairTab: React.FC<{ loading: boolean; rows: RepairLog[] }> = ({ loading, rows }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left border-b border-gray-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400 font-bold">
          <th className="p-3">Ngày sửa</th>
          <th className="p-3">Nội dung</th>
          <th className="p-3">Kỹ thuật viên / Đối tác</th>
          <th className="p-3">Loại</th>
          <th className="p-3 text-right">Chi phí (VND)</th>
        </tr>
      </thead>
      <tbody>
        {loading ? (
          <RowLoading colSpan={5} />
        ) : rows.length === 0 ? (
          <RowEmpty colSpan={5} text="Chưa có bản ghi sửa chữa nào." />
        ) : (
          rows.map((r) => (
            <tr key={r.id} className="border-b border-gray-100 dark:border-slate-800 text-xs">
              <td className="p-3 font-mono">{r.ngay}</td>
              <td className="p-3 max-w-[300px]">{r.noi_dung_sua}</td>
              <td className="p-3">{r.phu_trach || r.ky_thuat_vien || '—'}</td>
              <td className="p-3">{r.loai_xu_ly || '—'}</td>
              <td className="p-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                {fmtMoney(r.chi_phi)}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
);

const MaintenanceTab: React.FC<{ loading: boolean; rows: MaintenanceLog[] }> = ({ loading, rows }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left border-b border-gray-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400 font-bold">
          <th className="p-3">Ngày lập lịch</th>
          <th className="p-3">Nội dung</th>
          <th className="p-3">Kỹ thuật viên</th>
          <th className="p-3">Hợp đồng</th>
          <th className="p-3">Trạng thái</th>
          <th className="p-3 text-right">Chi phí dự kiến</th>
        </tr>
      </thead>
      <tbody>
        {loading ? (
          <RowLoading colSpan={6} />
        ) : rows.length === 0 ? (
          <RowEmpty colSpan={6} text="Chưa có lịch bảo trì nào." />
        ) : (
          rows.map((r) => (
            <tr key={r.id} className="border-b border-gray-100 dark:border-slate-800 text-xs">
              <td className="p-3 font-mono">{r.ngay}</td>
              <td className="p-3 max-w-[280px]">{r.noi_dung_bao_tri}</td>
              <td className="p-3">{r.ky_thuat_vien || r.ma_doi_tac || '—'}</td>
              <td className="p-3 font-mono text-[10px]">{r.ma_hop_dong || '—'}</td>
              <td className="p-3"><StatusBadge status={r.trang_thai} /></td>
              <td className="p-3 text-right font-mono">{fmtMoney(r.chi_phi_du_kien)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>
);

const RowLoading: React.FC<{ colSpan: number }> = ({ colSpan }) => (
  <tr>
    <td colSpan={colSpan} className="p-8 text-center text-gray-400 text-xs">
      <i className="fa-solid fa-spinner fa-spin mr-2"></i>Đang tải...
    </td>
  </tr>
);

const RowEmpty: React.FC<{ colSpan: number; text: string }> = ({ colSpan, text }) => (
  <tr>
    <td colSpan={colSpan} className="p-8 text-center text-gray-400 italic text-xs">
      {text}
    </td>
  </tr>
);

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h3 className="text-[11px] font-black uppercase tracking-widest text-gray-500 dark:text-slate-400 border-l-4 border-blue-500 pl-2 mb-3">
      {title}
    </h3>
    {children}
  </section>
);

const Grid2: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs">{children}</div>
);

const Row: React.FC<{ label: string; value?: React.ReactNode; children?: React.ReactNode; mono?: boolean }> = ({
  label,
  value,
  children,
  mono,
}) => (
  <div className="flex items-center justify-between gap-4 border-b border-gray-50 dark:border-slate-800/50 pb-1.5">
    <span className="text-gray-400 shrink-0">{label}:</span>
    <span
      className={`font-semibold text-gray-900 dark:text-slate-100 text-right truncate ${
        mono ? 'font-mono text-[11px]' : ''
      }`}
    >
      {children ?? value}
    </span>
  </div>
);
