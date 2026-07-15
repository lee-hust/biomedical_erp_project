import { API_BASE_URL } from './config';

const API = `${API_BASE_URL}/api/thietbi`;

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  return res.json();
}

async function sendJson<T = unknown>(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(txt || `HTTP ${res.status}`);
  }
  const txt = await res.text();
  try {
    return txt ? (JSON.parse(txt) as T) : ({} as T);
  } catch {
    return txt as unknown as T;
  }
}

export interface ThietBiKpi {
  tong_thiet_bi: number;
  tong_gia_tri: number;
  san_sang: number;
  ty_le_san_sang: number;
  canh_bao_kiem_dinh: number;
  bao_loi: number;
  qua_han_kiem_dinh: number;
}

export interface ThietBi {
  ma_thiet_bi: string;
  ten_thiet_bi: string;
  hang_san_xuat: string | null;
  ten_khoa: string | null;
  trang_thai: string | null;
  ma_vach?: string | null;
  the_tai_san?: string | null;
  so_luong?: number;
  don_vi_tinh?: string | null;
  model?: string | null;
  serial_number?: string | null;
  ma_thiet_bi_cha?: string | null;
  ngay_su_dung?: string | null;
  ngay_tinh_khau_hao?: string | null;
  ngay_nhap_kho?: string | null;
}

export interface ThietBiDetail extends ThietBi {
  ma_khoa: string | null;
  gia_tri_mua: string | number | null;
  dien_ap: string | null;
  cong_suat: string | null;
  hinh_anh?: string | null;
  ghi_chu: string | null;
}

export interface ThietBiPagination {
  totalRecords: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

export interface ThietBiListResponse {
  data: ThietBi[];
  pagination?: ThietBiPagination;
  total?: number;
}

export interface KhoaOption {
  ma_khoa: string;
  ten_khoa: string;
}

export interface HangOption {
  hang_san_xuat: string;
}

export interface FilterOptionsV2 {
  khoa: KhoaOption[];
  trangThai: string[];
  hang: string[];
}

export interface RepairLog {
  id: number;
  ngay: string;
  noi_dung_sua: string;
  ky_thuat_vien: string | null;
  chi_phi: number | string | null;
  ma_phieu_sua?: string | null;
  loai_xu_ly?: string | null;
  trang_thai_phieu?: string | null;
  phu_trach?: string | null;
}

export interface MaintenanceLog {
  id: number;
  ngay: string;
  noi_dung_bao_tri: string;
  ky_thuat_vien: string | null;
  trang_thai: string | null;
  chi_phi_du_kien: number | string | null;
  ma_doi_tac?: string | null;
  ma_hop_dong?: string | null;
  ten_hop_dong?: string | null;
  trang_thai_hop_dong?: string | null;
}

export interface CalendarEvent {
  id: number;
  ngay: string;
  ngay_iso: string;
  noi_dung: string;
  ky_thuat_vien: string | null;
  trang_thai: string;
  loai: 'Bảo trì' | 'Sửa chữa';
  ten_thiet_bi: string;
  ten_khoa: string | null;
}

export interface LinkedConsumable {
  id: number;
  ma_vat_tu: string;
  ten_vat_tu: string;
  so_luong_cap: number;
  so_luong_ton: number;
  don_vi_tinh: string;
  han_su_dung: string | null;
  ngay_cap_phat: string | null;
}

export interface ThietBiPayload {
  ma_thiet_bi?: string;
  ten_thiet_bi: string;
  hang_san_xuat: string | null;
  model: string | null;
  serial_number: string | null;
  ma_khoa: string | null;
  gia_tri_mua: number | null;
  trang_thai: string;
  cong_suat: string | null;
  dien_ap: string | null;
  ma_vach: string | null;
  the_tai_san: string | null;
  so_luong: number;
  don_vi_tinh: string | null;
  ngay_su_dung: string | null;
  ngay_tinh_khau_hao: string | null;
  ghi_chu: string | null;
}

export interface ImportExcelResult {
  so_luong_thanh_cong?: number;
  so_luong_di_chuyen?: number;
  so_luong_trung?: number;
  danh_sach_trung?: string[];
  danh_sach_di_chuyen?: string[];
  message?: string;
}

export const thietBiApi = {
  kpi: () => get<ThietBiKpi>('/thong-ke-kpi'),
  list: (params: {
    khoa?: string;
    trangThai?: string;
    hanKiemDinh?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams({
      khoa: params.khoa || 'all',
      trangThai: params.trangThai || 'all',
      hanKiemDinh: params.hanKiemDinh || 'all',
      search: params.search || '',
      page: String(params.page || 1),
      limit: String(params.limit || 15),
    });
    return get<ThietBiListResponse>(`/danh-sach?${qs.toString()}`);
  },
  detail: (id: string) => get<ThietBiDetail>(`/chi-tiet/${encodeURIComponent(id)}`),
  children: (id: string) => get<ThietBi[]>(`/danh-sach-con/${encodeURIComponent(id)}`),
  repairHistory: (id: string) => get<RepairLog[]>(`/nhat-ky-sua-chua/${encodeURIComponent(id)}`),
  maintenanceSchedule: (id: string) => get<MaintenanceLog[]>(`/lich-bao-tri/${encodeURIComponent(id)}`),
  linkedConsumables: (id: string) => get<LinkedConsumable[]>(`/vat-tu-lien-ket/${encodeURIComponent(id)}`),
  calendarAll: () => get<CalendarEvent[]>('/calendar/tat-ca'),
  reissueOne: (ma_thiet_bi: string, ma_vat_tu: string) =>
    sendJson<string>('POST', '/vat-tu-lien-ket/cap-phat-lai', { ma_thiet_bi, ma_vat_tu }),
  reissueAll: (ma_thiet_bi: string) =>
    sendJson<string>('POST', '/vat-tu-lien-ket/cap-phat-lai-tat-ca', { ma_thiet_bi }),
  create: (payload: ThietBiPayload) => sendJson('POST', '/them', payload),
  update: (id: string, payload: Omit<ThietBiPayload, 'ma_thiet_bi'>) =>
    sendJson('PUT', `/sua/${encodeURIComponent(id)}`, payload),
  thuHoiKho: (id: string, ly_do: string) =>
    sendJson('PUT', `/thu-hoi-kho/${encodeURIComponent(id)}`, { ly_do }),
  filterOptions: () => get<FilterOptionsV2>('/danh-muc-bo-loc-v2'),
  khoa: () => get<KhoaOption[]>('/danh-muc-khoa'),
  hang: () => get<HangOption[]>('/danh-sach-hang'),
  importExcel: (data: Record<string, unknown>[]) =>
    sendJson<ImportExcelResult>('POST', '/import-excel', { data }),
};
