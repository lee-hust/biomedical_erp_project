import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { RegisterModal } from '../components/RegisterModal';
import { useNavigate } from 'react-router-dom';

export const Login: React.FC = () => {
  const { login, token } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  // Nếu đã đăng nhập thì chuyển hướng tới dashboard
  useEffect(() => {
    if (token) {
      navigate('/dashboard');
    }
  }, [token, navigate]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const res = await axios.post('http://localhost:3000/api/auth/login', {
        username: username.trim(),
        password,
      });

      login(res.data.token, res.data.user);
      navigate('/dashboard');
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Tên đăng nhập hoặc mật khẩu không chính xác!';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSuccess = (registeredUser: string) => {
    setUsername(registeredUser);
    setPassword('');
    setSuccessMsg('Đăng ký tài khoản thành công! Bạn có thể đăng nhập ngay bây giờ.');
  };

  const showUnderDevAlert = (featureName: string) => {
    alert(`🚧 Tính năng "${featureName}" đang được triển khai.\n\nVui lòng liên hệ quản trị viên hệ thống để được hỗ trợ.`);
  };

  return (
    <div className="min-h-screen relative z-0 flex flex-col justify-between antialiased overflow-hidden bg-gray-50 dark:bg-slate-950 transition-colors duration-200">
      {/* Background Image */}
      <div className="fixed inset-0 w-full h-full -z-10">
        <img
          src="/img/benhvienbuudien.png"
          alt="Bệnh viện Bưu Điện"
          className="w-full h-full object-cover"
          onError={(e) => {
            // Fallback nếu không load được
            (e.target as HTMLImageElement).src = 'https://picsum.photos/1920/1080';
          }}
        />
        <div className="absolute inset-0 bg-black/10 dark:bg-black/40 transition-colors duration-200"></div>
      </div>

      {/* Header */}
      <header className="w-full px-6 py-4 flex justify-between items-center z-10 relative bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm shadow-sm border-b border-gray-200/50 dark:border-slate-800/50 transition-colors duration-200">
        <div className="flex items-center space-x-3">
          <div className="bg-white dark:bg-slate-800 text-[#0064e0] dark:text-blue-400 p-2 rounded-xl flex items-center justify-center w-10 h-10 shadow transition-colors">
            <i className="fa-solid fa-square-plus text-xl"></i>
          </div>
          <span className="text-[#0c2340] dark:text-slate-100 font-bold text-lg tracking-tight transition-colors">
            Hospital Biomedical ERP
          </span>
        </div>

        <div className="flex items-center space-x-4">
          <button
            onClick={toggleTheme}
            className="p-2 bg-white dark:bg-slate-800 text-gray-500 dark:text-amber-400 border border-gray-200 dark:border-slate-700 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 transition shadow-sm cursor-pointer flex items-center justify-center w-9 h-9"
          >
            <i className={`fa-solid ${theme === 'dark' ? 'fa-sun text-amber-500' : 'fa-moon'} text-sm`}></i>
          </button>

          <div className="flex items-center space-x-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-slate-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700 transition text-sm font-medium text-gray-700 dark:text-slate-200">
            <img src="https://flagcdn.com/w20/vn.png" alt="Vietnam Flag" className="w-5 h-3.5 object-cover rounded-sm" />
            <span>Tiếng Việt</span>
            <i className="fa-solid fa-chevron-down text-xs text-gray-400 dark:text-slate-500 pl-1"></i>
          </div>

          <button
            type="button"
            onClick={() => setIsRegisterOpen(true)}
            className="text-sm font-bold text-[#0c2340] dark:text-blue-400 hover:text-[#0064e0] dark:hover:text-blue-300 transition cursor-pointer"
          >
            <i className="fa-solid fa-user-plus mr-1 text-xs"></i>
            Đăng ký tài khoản
          </button>
        </div>
      </header>

      {/* Main Login Area */}
      <main className="w-full max-w-7xl mx-auto px-6 sm:px-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center my-auto py-10 z-10 relative">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-3 pt-4 text-white drop-shadow-lg">
          <h2 className="text-xl lg:text-2xl font-bold tracking-wide uppercase opacity-90">
            HOSPITAL BIOMEDICAL ERP V2.3.1
          </h2>
          <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight mt-2.5 pb-1">
            <span className="block mb-2.5">BỆNH VIỆN</span>
            <span className="text-[#f5faff] block">ĐA KHOA QUỐC TẾ BƯU ĐIỆN</span>
          </h1>
          <p className="text-white/90 font-medium text-base">Hệ thống quản trị nguồn lực bệnh viện toàn diện</p>
          <p className="text-xs sm:text-sm text-white/80 font-semibold flex items-center space-x-3">
            <span>Hiện đại</span> <span className="text-white/30">•</span>
            <span>Bảo mật</span> <span className="text-white/30">•</span>
            <span>Hiệu quả</span>
          </p>
        </div>

        <div className="lg:col-span-5 flex justify-center lg:justify-end">
          <div className="bg-white/90 dark:bg-slate-900/95 backdrop-blur-md p-8 sm:p-10 rounded-3xl shadow-2xl shadow-gray-900/10 border border-gray-100 dark:border-slate-800 max-w-md w-full relative transition-colors duration-200">
            <div className="text-center mb-8">
              <div className="bg-[#0064e0] dark:bg-blue-600 text-white w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-blue-500/20 mb-4 text-2xl">
                <i className="fa-solid fa-square-plus"></i>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Chào mừng bạn!</h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-slate-400 mt-2 font-medium">Đăng nhập để bắt đầu phiên làm việc</p>
            </div>

            {errorMsg && (
              <div className="flex p-3 mb-4 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500 rounded-r-xl items-center space-x-2">
                <i className="fa-solid fa-circle-exclamation text-sm"></i>
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex p-3 mb-4 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border-l-4 border-emerald-500 rounded-r-xl items-center space-x-2">
                <i className="fa-solid fa-circle-check text-sm"></i>
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Tên đăng nhập</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                    <i className="fa-regular fa-user text-sm"></i>
                  </span>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Nhập tên đăng nhập"
                    className="w-full pl-11 pr-4 py-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider mb-2">Mật khẩu</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400 dark:text-slate-500">
                    <i className="fa-solid fa-lock text-sm"></i>
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full pl-11 pr-10 py-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition text-sm text-gray-800 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 font-medium"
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

              <div className="flex items-center justify-between text-xs pt-1">
                <label className="flex items-center space-x-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 transition cursor-pointer"
                  />
                  <span className="text-gray-600 dark:text-slate-400 font-semibold">Ghi nhớ đăng nhập</span>
                </label>
                <button
                  type="button"
                  onClick={() => showUnderDevAlert('Quên mật khẩu')}
                  className="text-gray-400 dark:text-slate-500 font-bold cursor-pointer transition border-0 bg-transparent"
                >
                  Quên mật khẩu?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0064e0] hover:bg-[#0052b8] text-white font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-blue-500/10 hover:shadow-xl transition duration-150 flex items-center justify-center space-x-2 mt-4 cursor-pointer text-sm disabled:opacity-55"
              >
                {loading ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin mr-2"></i>
                    <span>Đang kết nối hệ thống...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-lock text-xs opacity-90"></i>
                    <span>Đăng nhập</span>
                  </>
                )}
              </button>
            </form>

            <div className="relative flex py-5 items-center">
              <div className="flex-grow border-t border-gray-200 dark:border-slate-800"></div>
              <span className="flex-shrink mx-4 text-xs text-gray-400 dark:text-slate-500 uppercase tracking-widest font-bold">hoặc</span>
              <div className="flex-grow border-t border-gray-200 dark:border-slate-800"></div>
            </div>

            <button
              type="button"
              onClick={() => showUnderDevAlert('SSO nội bộ')}
              className="w-full bg-gray-50 dark:bg-slate-800/60 text-gray-400 dark:text-slate-500 font-bold py-3 px-4 border border-gray-200 dark:border-slate-700/60 rounded-xl transition flex items-center justify-center space-x-2 shadow-sm cursor-pointer text-sm relative"
            >
              <i className="fa-solid fa-shield-halved text-gray-400 dark:text-slate-500 text-sm"></i>
              <span>SSO nội bộ</span>
              <span className="absolute top-1 right-2 text-[9px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded">Sắp ra mắt</span>
            </button>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full px-6 sm:px-12 py-3.5 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm border-t border-gray-200/50 dark:border-slate-800/50 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-gray-600 dark:text-slate-400 font-semibold z-10 relative transition-colors duration-200">
        <div className="flex flex-wrap justify-center sm:justify-start gap-x-6 gap-y-1.5">
          <span className="flex items-center space-x-1.5">
            <i className="fa-solid fa-shield-halved text-gray-400 dark:text-slate-500"></i>
            <span>Bảo mật SSL/TLS 256-bit</span>
          </span>
          <span className="flex items-center space-x-1.5">
            <i className="fa-solid fa-square-check text-gray-400 dark:text-slate-500"></i>
            <span>Tuân thủ ISO/IEC 27001:2013</span>
          </span>
        </div>
        <div className="flex items-center space-x-6">
          <span>Phiên bản 2.3.1</span>
          <span className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            <span className="text-gray-700 dark:text-slate-300 font-medium">Hệ thống hoạt động bình thường</span>
          </span>
        </div>
      </footer>

      {/* Register Modal */}
      <RegisterModal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onSuccess={handleRegisterSuccess}
      />
    </div>
  );
};
