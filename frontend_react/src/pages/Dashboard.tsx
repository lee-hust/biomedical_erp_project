import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dashboardApi } from '../api/dashboard';
import type {
  DashboardStats,
  SuCo,
  TopThietBi,
  TopVatTu,
  SuCoTheoKhoa,
  TinhTrangKhoa,
} from '../api/dashboard';
import { KpiCard } from '../components/dashboard/KpiCard';
import { TopList } from '../components/dashboard/TopList';
import { IncidentList } from '../components/dashboard/IncidentList';
import { MapCells } from '../components/dashboard/MapCells';
import { DepartmentIncidentChart } from '../components/dashboard/DepartmentIncidentChart';

function parseNumeric(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return 0;
  const cleaned = v.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats>({});
  const [incidents, setIncidents] = useState<SuCo[]>([]);
  const [topVatTu, setTopVatTu] = useState<TopVatTu[]>([]);
  const [topThietBi, setTopThietBi] = useState<TopThietBi[]>([]);
  const [suCoKhoa, setSuCoKhoa] = useState<SuCoTheoKhoa[]>([]);
  const [tinhTrang, setTinhTrang] = useState<TinhTrangKhoa[]>([]);
  const [lastUpdate, setLastUpdate] = useState<string>('Mới nhất');

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      dashboardApi.stats(),
      dashboardApi.suCo(),
      dashboardApi.topVatTu(),
      dashboardApi.topThietBiHong(),
      dashboardApi.suCoTheoKhoa(),
      dashboardApi.tinhTrangTheoKhoa(),
    ]);

    if (results[0].status === 'fulfilled') setStats(results[0].value);
    if (results[1].status === 'fulfilled') setIncidents(results[1].value);
    if (results[2].status === 'fulfilled') setTopVatTu(results[2].value);
    if (results[3].status === 'fulfilled') setTopThietBi(results[3].value);
    if (results[4].status === 'fulfilled') setSuCoKhoa(results[4].value);
    if (results[5].status === 'fulfilled') setTinhTrang(results[5].value);

    const t = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setLastUpdate(`Lúc ${t}`);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const tbLoi = Number(stats.thiet_bi_loi) || 0;
  const qua = Number(stats.qua_kiem_dinh) || 0;
  const sap = Number(stats.sap_kiem_dinh) || 0;
  const tonThap = Number(stats.ton_kho_thap) || 0;

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight">Tổng quan hệ thống</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mt-3">
            Dữ liệu cập nhật thời gian thực toàn bệnh viện
          </p>
        </div>
        <span className="inline-flex items-center space-x-2 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-full text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Cập nhật: {lastUpdate}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard label="Tổng số thiết bị" value={Number(stats.tong_thiet_bi) || 0} icon="fa-laptop-medical" tone="blue" />
        <KpiCard label="Tổng số vật tư" value={Number(stats.tong_vat_tu) || 0} icon="fa-box-archive" tone="emerald" />
        <KpiCard label="Thiết bị hoạt động" value={Number(stats.thiet_bi_hoat_dong) || 0} icon="fa-circle-check" tone="teal" />
        <KpiCard label="Thiết bị lỗi" value={tbLoi} icon="fa-triangle-exclamation" tone="red" critical={tbLoi > 0} />
        <KpiCard label="Thiết bị sắp kiểm định" value={sap} icon="fa-screwdriver-wrench" tone="amber" warning={sap > 0} />
        <KpiCard label="Thiết bị quá hạn kiểm định" value={qua} icon="fa-calendar-xmark" tone="rose" critical={qua > 0} />
        <KpiCard label="Tổng giá trị tài sản" value={parseNumeric(stats.tong_gia_tri_tai_san)} icon="fa-building-columns" tone="purple" decimals={2} suffix="tỷ VND" />
        <KpiCard label="Chi phí sửa chữa tháng" value={parseNumeric(stats.chi_phi_sua_chua_thang)} icon="fa-toolbox" tone="blue" suffix="triệu VND" />
        <KpiCard label="Chi phí bảo trì năm" value={parseNumeric(stats.chi_phi_bao_tri_nam)} icon="fa-shield-heart" tone="cyan" decimals={2} suffix="tỷ VND" />
        <KpiCard label="Tồn kho thấp" value={tonThap} icon="fa-cubes-stacked" tone="amber" warning={tonThap > 0} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4">
          <TopList
            title="Top 5 thiết bị hay hỏng"
            badge="Số lần sửa chữa"
            badgeTone="red"
            items={topThietBi.map((t) => ({ label: t.ten_thiet_bi, value: Number(t.so_lan_sua) || 0 }))}
            emptyText="Chưa có ghi nhận thiết bị hỏng hóc nào."
            unit="lần"
            moreLink={{ to: '/thietbi', label: 'Xem báo cáo chi tiết' }}
            onLinkClick={(to) => navigate(to)}
          />
        </div>
        <div className="xl:col-span-4">
          <TopList
            title="Top 5 vật tư tiêu hao nhanh (1 tháng)"
            badge="Số lượng cấp phát"
            badgeTone="emerald"
            items={topVatTu.map((t) => ({ label: t.ten_vat_tu, value: Number(t.luong_cap_phat) || 0 }))}
            emptyText="Chưa có ghi nhận cấp phát vật tư nào."
            unit="đv"
            moreLink={{ to: '/vattu', label: 'Xem danh mục kho vật tư' }}
            onLinkClick={(to) => navigate(to)}
          />
        </div>
        <div className="xl:col-span-4">
          <DepartmentIncidentChart data={suCoKhoa} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <IncidentList items={incidents} />
        </div>
        <div className="lg:col-span-7">
          <MapCells items={tinhTrang} />
        </div>
      </div>
    </>
  );
};
