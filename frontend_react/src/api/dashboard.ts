import { API_BASE_URL } from './config';

const API = `${API_BASE_URL}/api/dashboard`;

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  return res.json();
}

export interface DashboardStats {
  tong_thiet_bi?: number;
  tong_vat_tu?: number;
  thiet_bi_hoat_dong?: number;
  thiet_bi_loi?: number;
  sap_kiem_dinh?: number;
  qua_kiem_dinh?: number;
  ton_kho_thap?: number;
  tong_gia_tri_tai_san?: string;
  chi_phi_sua_chua_thang?: string;
  chi_phi_bao_tri_nam?: string;
}

export interface SuCo {
  ten_thiet_bi: string;
  ten_khoa: string;
  noi_dung_loi: string;
}

export interface TopVatTu {
  ten_vat_tu: string;
  luong_cap_phat: number | string;
}

export interface TopThietBi {
  ten_thiet_bi: string;
  so_lan_sua: number | string;
}

export interface SuCoTheoKhoa {
  ten_khoa: string;
  so_luong_su_co: number;
}

export interface TinhTrangKhoa {
  ten_khoa: string;
  ty_le: number;
  so_hoat_dong: number;
  tong_so: number;
}

export const dashboardApi = {
  stats: () => get<DashboardStats>('/stats'),
  suCo: () => get<SuCo[]>('/su-co'),
  topVatTu: () => get<TopVatTu[]>('/top-vat-tu'),
  topThietBiHong: () => get<TopThietBi[]>('/top-thiet-bi-hong'),
  suCoTheoKhoa: () => get<SuCoTheoKhoa[]>('/su-co-theo-khoa'),
  tinhTrangTheoKhoa: () => get<TinhTrangKhoa[]>('/tinh-trang-theo-khoa'),
};
