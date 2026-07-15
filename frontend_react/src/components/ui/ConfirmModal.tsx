import React, { useState } from 'react';
import { Modal } from './Modal';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  tone?: 'danger' | 'warning';
  reasonRequired?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Xác nhận',
  tone = 'danger',
  reasonRequired = false,
  reasonLabel = 'Lý do',
  reasonPlaceholder = 'Nhập lý do...',
}) => {
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (reasonRequired && !reason.trim()) {
      setErr('Vui lòng nhập lý do.');
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      await onConfirm(reason.trim() || undefined);
      setReason('');
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  };

  const confirmClass =
    tone === 'danger'
      ? 'bg-red-600 hover:bg-red-700'
      : 'bg-amber-500 hover:bg-amber-600';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      icon={tone === 'danger' ? 'fa-triangle-exclamation' : 'fa-circle-question'}
      size="sm"
      footer={
        <>
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 font-semibold text-sm hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            Hủy
          </button>
          <button
            onClick={handleConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-lg text-white font-bold text-sm disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed ${confirmClass}`}
          >
            {loading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                Đang xử lý...
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </>
      }
    >
      <div className="text-sm text-gray-700 dark:text-slate-300">{message}</div>

      {reasonRequired && (
        <div className="mt-4">
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">
            {reasonLabel} <span className="text-red-500">*</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder={reasonPlaceholder}
            className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
          />
        </div>
      )}

      {err && (
        <p className="mt-3 text-xs text-red-600 dark:text-red-400 font-semibold">
          <i className="fa-solid fa-circle-exclamation mr-1"></i>
          {err}
        </p>
      )}
    </Modal>
  );
};
