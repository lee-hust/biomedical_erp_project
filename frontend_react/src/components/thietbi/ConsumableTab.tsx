import React, { useCallback, useEffect, useState } from 'react';
import { thietBiApi } from '../../api/thietbi';
import type { LinkedConsumable } from '../../api/thietbi';
import { ConfirmModal } from '../ui/ConfirmModal';
import { useToast } from '../ui/Toast';

interface Props {
  deviceId: string;
}

type Confirm =
  | { kind: 'none' }
  | { kind: 'one'; ma_vat_tu: string; ten_vat_tu: string; so_luong: number }
  | { kind: 'all' };

export const ConsumableTab: React.FC<Props> = ({ deviceId }) => {
  const toast = useToast();
  const [rows, setRows] = useState<LinkedConsumable[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>({ kind: 'none' });
  const [reissuingAll, setReissuingAll] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    thietBiApi
      .linkedConsumables(deviceId)
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [deviceId]);

  useEffect(() => { load(); }, [load]);

  const handleReissueOne = async () => {
    if (confirm.kind !== 'one') return;
    try {
      await thietBiApi.reissueOne(deviceId, confirm.ma_vat_tu);
      toast.push(`Đã cấp phát lại [${confirm.ten_vat_tu}].`, 'success');
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Lỗi cấp phát lại.', 'error');
      throw e;
    }
  };

  const handleReissueAll = async () => {
    setReissuingAll(true);
    try {
      await thietBiApi.reissueAll(deviceId);
      toast.push('Đã cấp phát lại toàn bộ vật tư đi kèm.', 'success');
      load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Lỗi cấp phát lại toàn bộ.', 'error');
      throw e;
    } finally {
      setReissuingAll(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-black uppercase tracking-widest text-gray-500 dark:text-slate-400">
          Danh sách vật tư đang cấp phát
        </span>
        <button
          onClick={() => setConfirm({ kind: 'all' })}
          disabled={loading || reissuingAll || rows.length === 0}
          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md text-xs cursor-pointer flex items-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <i className={`fa-solid fa-arrows-rotate ${reissuingAll ? 'fa-spin' : ''}`}></i>
          <span>Cấp phát lại tất cả</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-gray-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-gray-500 dark:text-slate-400 font-bold">
              <th className="p-3">Mã vật tư</th>
              <th className="p-3">Tên vật tư</th>
              <th className="p-3 text-center">SL cấp</th>
              <th className="p-3 text-center">Tồn kho chung</th>
              <th className="p-3">Ngày cấp phát</th>
              <th className="p-3">Hạn sử dụng</th>
              <th className="p-3 text-right">Hành động</th>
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
                  Chưa có vật tư nào được cấp cho thiết bị này.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const notEnough = r.so_luong_ton < r.so_luong_cap;
                return (
                  <tr key={r.id} className="border-b border-gray-100 dark:border-slate-800 text-xs">
                    <td className="p-3 font-mono text-[11px]">{r.ma_vat_tu}</td>
                    <td className="p-3 font-semibold">{r.ten_vat_tu}</td>
                    <td className="p-3 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                      {r.so_luong_cap} {r.don_vi_tinh}
                    </td>
                    <td
                      className={`p-3 text-center font-mono font-bold ${
                        notEnough ? 'text-red-500' : 'text-gray-600 dark:text-slate-400'
                      }`}
                      title={notEnough ? 'Không đủ tồn kho để cấp phát lại' : undefined}
                    >
                      {r.so_luong_ton}
                    </td>
                    <td className="p-3 font-mono">{r.ngay_cap_phat || '—'}</td>
                    <td className="p-3 font-mono">{r.han_su_dung || '—'}</td>
                    <td className="p-3">
                      <div className="flex items-center justify-end">
                        <button
                          onClick={() =>
                            setConfirm({
                              kind: 'one',
                              ma_vat_tu: r.ma_vat_tu,
                              ten_vat_tu: r.ten_vat_tu,
                              so_luong: r.so_luong_cap,
                            })
                          }
                          title="Cấp phát lại"
                          className="w-8 h-8 rounded-lg text-blue-500 hover:text-white hover:bg-blue-500 transition cursor-pointer flex items-center justify-center"
                        >
                          <i className="fa-solid fa-arrows-rotate text-xs"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={confirm.kind === 'one'}
        onClose={() => setConfirm({ kind: 'none' })}
        onConfirm={handleReissueOne}
        title="Cấp phát lại vật tư"
        confirmLabel="Cấp phát lại"
        tone="warning"
        message={
          confirm.kind === 'one' ? (
            <>
              Xác nhận cấp phát lại <strong className="text-gray-900 dark:text-slate-100">{confirm.ten_vat_tu}</strong>{' '}
              (SL: {confirm.so_luong})? Hệ thống sẽ tự động trừ tồn kho chung, cập nhật ngày cấp phát, lấy hạn dùng từ lô mới nhất và ghi nhật ký xuất kho.
            </>
          ) : null
        }
      />

      <ConfirmModal
        isOpen={confirm.kind === 'all'}
        onClose={() => setConfirm({ kind: 'none' })}
        onConfirm={handleReissueAll}
        title="Cấp phát lại toàn bộ vật tư"
        confirmLabel="Cấp phát lại tất cả"
        tone="warning"
        message={
          <>
            Xác nhận cấp phát lại <strong>toàn bộ {rows.length} vật tư đi kèm</strong> cho kỳ mới? Hệ thống sẽ đối chiếu tồn kho từng mã, trừ kho và ghi nhật ký xuất. Nếu bất kỳ mã nào không đủ tồn, toàn bộ giao dịch sẽ bị hủy.
          </>
        }
      />
    </div>
  );
};
