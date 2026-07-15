import { API_BASE_URL } from './config';

const API = `${API_BASE_URL}/api/vattu`;

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  return res.json();
}

export interface VatTuKpi {
  tong_vat_tu: number;
  tong_gia_tri?: number;
  vat_tu_thap?: number;
  vat_tu_sap_het_han?: number;
  [key: string]: unknown;
}

export interface VatTu {
  id: number;
  ma_vat_tu: string;
  ten_vat_tu: string;
  nhom_vat_tu: string;
  don_vi_tinh: string;
  hang_san_xuat: string;
  gia_nhap: string | number;
  tong_ton_kho: number;
  muc_toi_thieu: number;
  ma_kho: string | null;
  nha_cung_cap: string | null;
  ton_kho_lo: number;
  id_lo: number | null;
  so_lo_san_xuat: string | null;
  han_su_dung: string | null;
  ngay_nhap_kho: string | null;
}

export interface VatTuListResponse {
  data: VatTu[];
  total?: number;
  totalPages?: number;
  page?: number;
}

export const vatTuApi = {
  kpi: () => get<VatTuKpi>('/thong-ke/kpi'),
  list: (params: {
    nhom?: string;
    hang?: string;
    search?: string;
    tuNgay?: string;
    denNgay?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams({
      nhom: params.nhom || '',
      hang: params.hang || '',
      search: params.search || '',
      tuNgay: params.tuNgay || '',
      denNgay: params.denNgay || '',
      page: String(params.page || 1),
      limit: String(params.limit || 15),
    });
    return get<VatTuListResponse>(`/danh-sach?${qs.toString()}`);
  },
  nhom: () => get<string[]>('/danh-sach-nhom'),
  hang: () => get<string[]>('/danh-sach-hang'),
};
