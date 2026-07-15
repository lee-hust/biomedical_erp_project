import { API_BASE_URL } from './config';

const API = `${API_BASE_URL}/api/baotri`;

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  return res.json();
}

export interface KiemDinhRow {
  ma_thiet_bi: string;
  ten_thiet_bi: string;
  model: string | null;
  serial_number: string | null;
  ten_khoa: string | null;
  han_kiem_dinh: string | null;
  trang_thai: string | null;
}

export interface KiemDinhListResponse {
  data: KiemDinhRow[];
  total?: number;
  totalPages?: number;
  page?: number;
}

export interface DoiTac {
  ma_doi_tac: string;
  ten_doi_tac: string;
  so_dien_thoai?: string;
  email?: string;
  dia_chi?: string;
  loai_hinh?: string;
  danh_gia?: number;
}

export const baoTriApi = {
  kiemDinh: (params: { page?: number; limit?: number; search?: string }) => {
    const qs = new URLSearchParams({
      page: String(params.page || 1),
      limit: String(params.limit || 15),
      search: params.search || '',
    });
    return get<KiemDinhListResponse>(`/danh-sach-kiem-dinh-phan-trang?${qs.toString()}`);
  },
  nhaCungCap: () => get<DoiTac[]>('/nha-cung-cap'),
};
