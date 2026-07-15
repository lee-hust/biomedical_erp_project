import React, { useState, useEffect } from 'react';
import axios from 'axios';

interface CaptchaResponse {
  captchaId: string;
  question: string;
}

interface RegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (username: string) => void;
}

export const RegisterModal: React.FC<RegisterModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [username, setUsername] = useState('');
  const [fullname, setFullname] = useState('');
  const [title, setTitle] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captcha, setCaptcha] = useState<CaptchaResponse | null>(null);
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchCaptcha = async () => {
    setLoadingCaptcha(true);
    setCaptchaAnswer('');
    try {
      const res = await axios.get('http://localhost:3000/api/auth/captcha');
      setCaptcha(res.data);
    } catch (err) {
      setCaptcha(null);
      setErrorMsg('Không thể tải mã xác thực!');
    } finally {
      setLoadingCaptcha(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setUsername('');
      setFullname('');
      setTitle('');
      setPassword('');
      setConfirmPassword('');
      setCaptchaAnswer('');
      setErrorMsg('');
      fetchCaptcha();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!/^[a-z0-9._]{3,30}$/.test(username)) {
      setErrorMsg('Tên đăng nhập phải từ 3–30 ký tự, chỉ chữ thường / số / dấu chấm / gạch dưới.');
      return;
    }
    if (fullname.trim().length < 2) {
      setErrorMsg('Vui lòng nhập họ và tên (tối thiểu 2 ký tự).');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Mật khẩu phải có tối thiểu 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Nhập lại mật khẩu không khớp!');
      return;
    }
    if (!captcha) {
      setErrorMsg('Không có mã xác thực. Vui lòng bấm làm mới.');
      return;
    }
    if (!captchaAnswer) {
      setErrorMsg('Vui lòng nhập kết quả phép tính xác thực!');
      return;
    }

    setSubmitting(true);
    try {
      await axios.post('http://localhost:3000/api/auth/register', {
        username: username.trim().toLowerCase(),
        fullname: fullname.trim(),
        title: title.trim(),
        password,
        confirmPassword,
        captchaId: captcha.captchaId,
        captchaAnswer: captchaAnswer.trim(),
      });
      onSuccess(username.trim().toLowerCase());
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Không thể tạo tài khoản. Vui lòng thử lại.';
      setErrorMsg(msg);
      fetchCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col transition-colors duration-200">
        {/* Header */}
        <div className="p-6 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800/40 dark:to-slate-800/20">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-[#0064e0] text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <i className="fa-solid fa-user-plus text-base"></i>
            </div>
            <div>
              <h3 className="text-base font-black text-gray-900 dark:text-white tracking-tight">Đăng ký tài khoản mới</h3>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 font-medium mt-0.5">Tạo tài khoản Nhân sự bệnh viện</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-white cursor-pointer transition">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border-l-4 border-amber-500 rounded-r-xl flex items-start space-x-2">
            <i className="fa-solid fa-circle-info text-amber-600 dark:text-amber-400 text-sm mt-0.5"></i>
            <div className="text-[11px] text-gray-700 dark:text-slate-300 font-medium leading-relaxed">
              Tài khoản mới sẽ được cấp vai trò <b className="text-amber-700 dark:text-amber-400">"Nhân sự bệnh viện"</b> — chỉ có quyền xem cơ bản. Liên hệ quản trị viên để nâng cấp quyền hạn thao tác.
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500 rounded-r-xl flex items-center space-x-2">
              <i className="fa-solid fa-circle-exclamation text-sm"></i>
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Tên đăng nhập (*)</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                  <i className="fa-regular fa-user text-sm"></i>
                </span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="VD: nguyen.van.a"
                  className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
                />
              </div>
              <p className="text-[10px] text-gray-400 dark:text-slate-500 mt-1 font-medium">3–30 ký tự, chỉ chữ thường, số, dấu chấm hoặc gạch dưới.</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Họ và tên (*)</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                  <i className="fa-regular fa-id-badge text-sm"></i>
                </span>
                <input
                  type="text"
                  required
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Chức vụ</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                  <i className="fa-solid fa-briefcase text-sm"></i>
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Nhân sự bệnh viện"
                  className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Mật khẩu (*)</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                  <i className="fa-solid fa-lock text-sm"></i>
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full pl-11 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 cursor-pointer text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:hover:text-slate-300 transition bg-transparent border-0"
                >
                  <i className={`fa-regular ${showPassword ? 'fa-eye' : 'fa-eye-slash'} text-sm`}></i>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Nhập lại mật khẩu (*)</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                  <i className="fa-solid fa-lock-open text-sm"></i>
                </span>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  className="w-full pl-11 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 cursor-pointer text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:hover:text-slate-300 transition bg-transparent border-0"
                >
                  <i className={`fa-regular ${showConfirmPassword ? 'fa-eye' : 'fa-eye-slash'} text-sm`}></i>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Mã xác thực (*)</label>
              <div className="flex gap-2 items-stretch">
                <div className="flex items-center justify-center px-4 py-2.5 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-slate-800 dark:to-slate-800/60 border border-blue-200 dark:border-slate-700 rounded-xl font-mono font-black text-base text-blue-700 dark:text-blue-300 select-none tracking-wider min-w-[110px]">
                  {loadingCaptcha ? <i className="fa-solid fa-spinner fa-spin text-sm opacity-60"></i> : `${captcha?.question} = ?`}
                </div>
                <button
                  type="button"
                  onClick={fetchCaptcha}
                  disabled={loadingCaptcha}
                  className="px-3 py-2.5 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 rounded-xl text-gray-500 dark:text-slate-400 cursor-pointer transition disabled:opacity-50"
                >
                  <i className="fa-solid fa-arrows-rotate text-sm"></i>
                </button>
                <input
                  type="text"
                  required
                  value={captchaAnswer}
                  onChange={(e) => setCaptchaAnswer(e.target.value)}
                  placeholder="= ?"
                  className="flex-1 min-w-0 px-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-mono font-bold text-center"
                />
              </div>
              <p className="text-[10px] text-gray-400 dark:text-slate-500 mt-1 font-medium">Nhập kết quả phép tính ở ô bên trái để xác nhận bạn không phải bot.</p>
            </div>

            <div className="flex space-x-3 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200 font-bold rounded-xl transition text-sm cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 bg-[#0064e0] hover:bg-[#0052b8] text-white font-bold rounded-xl transition text-sm shadow-md shadow-blue-500/20 cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin text-xs"></i>
                    <span>Đang tạo tài khoản...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-user-plus text-xs"></i>
                    <span>Đăng ký ngay</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
