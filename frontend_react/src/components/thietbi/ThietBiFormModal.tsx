import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { thietBiApi } from '../../api/thietbi';
import type { ThietBiDetail, ThietBiPayload, KhoaOption, HangOption } from '../../api/thietbi';

type Mode = 'add' | 'edit';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  mode: Mode;
  deviceId?: string; // required when mode = edit
  onSuccess: (msg: string) => void;
}

const TRANG_THAI_OPTIONS = ['Hoạt động', 'Sắp kiểm định', 'Quá kiểm định', 'Lỗi', 'Hỏng', 'Lưu kho'];

interface FormState {
  ten_thiet_bi: string;
  hang_san_xuat: string;
  model: string;
  serial_number: string;
  the_tai_san: string;
  ma_vach: string;
  ma_khoa: string;
  trang_thai: string;
  so_luong: string;
  don_vi_tinh: string;
  gia_tri_mua: string;
  cong_suat: string;
  dien_ap: string;
  ngay_su_dung: string;
  ngay_tinh_khau_hao: string;
  ghi_chu: string;
}

const emptyForm: FormState = {
  ten_thiet_bi: '',
  hang_san_xuat: '',
  model: '',
  serial_number: '',
  the_tai_san: '',
  ma_vach: '',
  ma_khoa: '',
  trang_thai: 'Hoạt động',
  so_luong: '1',
  don_vi_tinh: 'chiếc',
  gia_tri_mua: '',
  cong_suat: '',
  dien_ap: '',
  ngay_su_dung: '',
  ngay_tinh_khau_hao: '',
  ghi_chu: '',
};

function toDateInput(v: string | null | undefined): string {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

export const ThietBiFormModal: React.FC<Props> = ({ isOpen, onClose, mode, deviceId, onSuccess }) => {
  const [form, setForm] = useState<FormState>(emptyForm);
  const [khoas, setKhoas] = useState<KhoaOption[]>([]);
  const [hangs, setHangs] = useState<HangOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    thietBiApi.khoa().then(setKhoas).catch(() => setKhoas([]));
    thietBiApi.hang().then(setHangs).catch(() => setHangs([]));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setErr(null);
    if (mode === 'add') {
      setForm(emptyForm);
      return;
    }
    if (!deviceId) return;
    setLoadingDetail(true);
    thietBiApi
      .detail(deviceId)
      .then((d: ThietBiDetail) => {
        setForm({
          ten_thiet_bi: d.ten_thiet_bi || '',
          hang_san_xuat: d.hang_san_xuat || '',
          model: d.model || '',
          serial_number: d.serial_number || '',
          the_tai_san: d.the_tai_san || '',
          ma_vach: d.ma_vach || '',
          ma_khoa: d.ma_khoa || '',
          trang_thai: d.trang_thai || 'Hoạt động',
          so_luong: String(d.so_luong ?? 1),
          don_vi_tinh: d.don_vi_tinh || 'chiếc',
          gia_tri_mua: d.gia_tri_mua != null ? String(d.gia_tri_mua) : '',
          cong_suat: d.cong_suat || '',
          dien_ap: d.dien_ap || '',
          ngay_su_dung: toDateInput(d.ngay_su_dung),
          ngay_tinh_khau_hao: toDateInput(d.ngay_tinh_khau_hao),
          ghi_chu: d.ghi_chu || '',
        });
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Không tải được chi tiết'))
      .finally(() => setLoadingDetail(false));
  }, [isOpen, mode, deviceId]);

  const upd = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const buildPayload = (): ThietBiPayload => ({
    ten_thiet_bi: form.ten_thiet_bi.trim(),
    hang_san_xuat: form.hang_san_xuat.trim() || null,
    model: form.model.trim() || null,
    serial_number: form.serial_number.trim() || null,
    ma_khoa: form.ma_khoa.trim() || null,
    trang_thai: form.trang_thai,
    so_luong: parseInt(form.so_luong) || 1,
    don_vi_tinh: form.don_vi_tinh.trim() || 'chiếc',
    gia_tri_mua: form.gia_tri_mua ? parseFloat(form.gia_tri_mua) : 0,
    cong_suat: form.cong_suat.trim() || null,
    dien_ap: form.dien_ap.trim() || null,
    ma_vach: form.ma_vach.trim() || null,
    the_tai_san: form.the_tai_san.trim() || null,
    ngay_su_dung: form.ngay_su_dung || null,
    ngay_tinh_khau_hao: form.ngay_tinh_khau_hao || null,
    ghi_chu: form.ghi_chu.trim() || null,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.ten_thiet_bi.trim()) {
      setErr('Tên thiết bị là bắt buộc.');
      return;
    }
    if (mode === 'add' && (!form.the_tai_san.trim() || !form.serial_number.trim())) {
      setErr('Thẻ tài sản và Số serial là bắt buộc khi thêm mới.');
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      if (mode === 'add') {
        const ma_tu_sinh = `TB-${form.the_tai_san}-${form.serial_number}`
          .toUpperCase()
          .replace(/\s+/g, '');
        await thietBiApi.create({ ...buildPayload(), ma_thiet_bi: ma_tu_sinh });
        onSuccess('Đã thêm thiết bị mới thành công.');
      } else if (deviceId) {
        await thietBiApi.update(deviceId, buildPayload());
        onSuccess('Đã cập nhật thiết bị thành công.');
      }
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'add' ? 'Thêm thiết bị mới' : 'Chỉnh sửa thông tin thiết bị'}
      subtitle={mode === 'edit' ? deviceId : undefined}
      icon={mode === 'add' ? 'fa-square-plus' : 'fa-pen-to-square'}
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 font-semibold text-sm hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            Hủy
          </button>
          <button
            type="submit"
            form="tb-form"
            disabled={loading || loadingDetail}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/20 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                Đang lưu...
              </>
            ) : (
              <>
                <i className="fa-solid fa-save mr-2"></i>
                {mode === 'add' ? 'Thêm thiết bị' : 'Lưu thay đổi'}
              </>
            )}
          </button>
        </>
      }
    >
      {loadingDetail ? (
        <div className="p-12 text-center text-gray-400">
          <i className="fa-solid fa-spinner fa-spin text-2xl"></i>
          <p className="mt-3 text-sm">Đang tải chi tiết thiết bị...</p>
        </div>
      ) : (
        <form id="tb-form" onSubmit={handleSubmit} className="space-y-5">
          {err && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-300 text-xs font-semibold">
              <i className="fa-solid fa-circle-exclamation"></i>
              <span>{err}</span>
            </div>
          )}

          <FieldGroup title="Thông tin định danh">
            <Field label="Tên thiết bị" required>
              <input
                type="text"
                value={form.ten_thiet_bi}
                onChange={(e) => upd('ten_thiet_bi', e.target.value)}
                required
                className={inputClass}
                placeholder="VD: Máy siêu âm Doppler..."
              />
            </Field>
            <Field label="Thẻ tài sản" required={mode === 'add'}>
              <input
                type="text"
                value={form.the_tai_san}
                onChange={(e) => upd('the_tai_san', e.target.value)}
                className={inputClass}
                placeholder="VD: 001746"
              />
            </Field>
            <Field label="Số serial" required={mode === 'add'}>
              <input
                type="text"
                value={form.serial_number}
                onChange={(e) => upd('serial_number', e.target.value)}
                className={inputClass}
                placeholder="VD: TERUMO-SN:12345"
              />
            </Field>
            <Field label="Mã vạch">
              <input
                type="text"
                value={form.ma_vach}
                onChange={(e) => upd('ma_vach', e.target.value)}
                className={inputClass}
              />
            </Field>
          </FieldGroup>

          <FieldGroup title="Thông tin kỹ thuật">
            <Field label="Hãng sản xuất">
              <input
                list="hangs-list"
                type="text"
                value={form.hang_san_xuat}
                onChange={(e) => upd('hang_san_xuat', e.target.value)}
                className={inputClass}
                placeholder="VD: Philips"
              />
              <datalist id="hangs-list">
                {hangs.map((h) => (
                  <option key={h.hang_san_xuat} value={h.hang_san_xuat} />
                ))}
              </datalist>
            </Field>
            <Field label="Model">
              <input type="text" value={form.model} onChange={(e) => upd('model', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Công suất">
              <input type="text" value={form.cong_suat} onChange={(e) => upd('cong_suat', e.target.value)} className={inputClass} placeholder="VD: 50W" />
            </Field>
            <Field label="Điện áp">
              <input type="text" value={form.dien_ap} onChange={(e) => upd('dien_ap', e.target.value)} className={inputClass} placeholder="VD: 220V" />
            </Field>
          </FieldGroup>

          <FieldGroup title="Bàn giao & tài chính">
            <Field label="Khoa phòng">
              <select value={form.ma_khoa} onChange={(e) => upd('ma_khoa', e.target.value)} className={inputClass}>
                <option value="">— Chưa bàn giao —</option>
                {khoas.map((k) => (
                  <option key={k.ma_khoa} value={k.ma_khoa}>{k.ten_khoa}</option>
                ))}
              </select>
            </Field>
            <Field label="Trạng thái">
              <select value={form.trang_thai} onChange={(e) => upd('trang_thai', e.target.value)} className={inputClass}>
                {TRANG_THAI_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Số lượng">
              <input type="number" min="1" value={form.so_luong} onChange={(e) => upd('so_luong', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Đơn vị tính">
              <input type="text" value={form.don_vi_tinh} onChange={(e) => upd('don_vi_tinh', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Giá trị mua (VND)">
              <input type="number" min="0" step="1000" value={form.gia_tri_mua} onChange={(e) => upd('gia_tri_mua', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Ngày đưa vào sử dụng">
              <input type="date" value={form.ngay_su_dung} onChange={(e) => upd('ngay_su_dung', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Ngày kiểm định kế tiếp">
              <input type="date" value={form.ngay_tinh_khau_hao} onChange={(e) => upd('ngay_tinh_khau_hao', e.target.value)} className={inputClass} />
            </Field>
          </FieldGroup>

          <FieldGroup title="Ghi chú" cols={1}>
            <Field label="">
              <textarea
                rows={3}
                value={form.ghi_chu}
                onChange={(e) => upd('ghi_chu', e.target.value)}
                className={`${inputClass} resize-none`}
                placeholder="Ghi chú nội bộ..."
              />
            </Field>
          </FieldGroup>
        </form>
      )}
    </Modal>
  );
};

const inputClass =
  'w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-800 dark:text-slate-100';

const FieldGroup: React.FC<{ title: string; children: React.ReactNode; cols?: 1 | 2 }> = ({
  title,
  children,
  cols = 2,
}) => (
  <fieldset>
    <legend className="text-[11px] font-black uppercase tracking-widest text-gray-500 dark:text-slate-400 pb-2 border-b border-gray-100 dark:border-slate-800 mb-3 w-full">
      {title}
    </legend>
    <div className={`grid gap-4 ${cols === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
      {children}
    </div>
  </fieldset>
);

const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode }> = ({
  label,
  required,
  children,
}) => (
  <label className="block">
    {label && (
      <span className="block text-xs font-bold text-gray-600 dark:text-slate-300 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
    )}
    {children}
  </label>
);
