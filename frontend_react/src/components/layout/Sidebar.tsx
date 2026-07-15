import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

interface NavItem {
  to: string;
  icon: string;
  label: string;
}

const primaryNav: NavItem[] = [
  { to: '/dashboard', icon: 'fa-chart-pie', label: 'Tổng quan' },
];

const storageNav: NavItem[] = [
  { to: '/thietbi', icon: 'fa-microscope', label: 'Thiết bị' },
  { to: '/thietbi/calendar', icon: 'fa-calendar-days', label: 'Lịch bảo trì' },
  { to: '/vattu', icon: 'fa-box-open', label: 'Vật tư' },
  { to: '/sinhmavattu', icon: 'fa-qrcode', label: 'Sinh mã thiết bị vật tư' },
];

const otherNav: NavItem[] = [
  { to: '/qrcode', icon: 'fa-qrcode', label: 'QR/Barcode/RFID' },
  { to: '/baotri', icon: 'fa-screwdriver-wrench', label: 'Bảo trì' },
  { to: '/bando', icon: 'fa-map-location-dot', label: 'Bản đồ 2D' },
  { to: '/phauthuat', icon: 'fa-file-invoice-dollar', label: 'Phẫu thuật' },
  { to: '/caidat', icon: 'fa-sliders', label: 'Cài đặt' },
];

export const Sidebar: React.FC = () => {
  const { logout } = useAuth();
  const location = useLocation();
  const storageActive = storageNav.some((n) => location.pathname.startsWith(n.to));
  const [storageOpen, setStorageOpen] = useState(storageActive);

  const linkBase =
    'flex items-center space-x-3 px-4 py-3 text-sm font-semibold rounded-xl transition';
  const linkIdle = 'text-slate-300 hover:bg-slate-800/60 hover:text-white';
  const linkActive = 'bg-blue-600/90 text-white shadow-md';

  return (
    <aside className="w-64 bg-[#0c2340] text-white flex flex-col justify-between fixed inset-y-0 left-0 z-30 transition-all duration-300 shadow-xl">
      <div>
        <div className="px-6 py-5 border-b border-slate-800 flex items-center space-x-3 bg-[#091b33]">
          <div className="bg-blue-600 text-white p-2 rounded-xl flex items-center justify-center w-9 h-9 shadow-md">
            <i className="fa-solid fa-square-plus text-lg"></i>
          </div>
          <div>
            <span className="text-xs font-extrabold tracking-wider block text-white">BIOMEDICAL ERP</span>
            <span className="text-[9px] text-blue-400 font-bold tracking-widest uppercase">Bưu Điện Hospital</span>
          </div>
        </div>

        <nav className="mt-4 px-3 space-y-1">
          {primaryNav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkIdle}`}
            >
              <i className={`fa-solid ${n.icon} text-base`}></i>
              <span>{n.label}</span>
            </NavLink>
          ))}

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setStorageOpen((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-slate-800/60 hover:text-white rounded-xl transition cursor-pointer group"
            >
              <span className="flex items-center space-x-3">
                <i className="fa-solid fa-warehouse text-base text-slate-400 group-hover:text-white"></i>
                <span>Quản lý kho</span>
              </span>
              <i className={`fa-solid fa-chevron-down text-[10px] text-slate-500 transition-transform duration-200 ${storageOpen ? 'rotate-180' : ''}`}></i>
            </button>

            {storageOpen && (
              <div className="pl-9 pr-2 space-y-1 pt-0.5">
                {storageNav.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    end={n.to === '/thietbi'}
                    className={({ isActive }) =>
                      `flex items-center space-x-3 px-3 py-2 text-xs font-semibold rounded-lg transition ${
                        isActive
                          ? 'bg-blue-600/80 text-white'
                          : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                      }`
                    }
                  >
                    <i className={`fa-solid ${n.icon} text-xs`}></i>
                    <span>{n.label}</span>
                  </NavLink>
                ))}
              </div>
            )}
          </div>

          {otherNav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkIdle}`}
            >
              <i className={`fa-solid ${n.icon} text-base`}></i>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-700/40 bg-slate-900/30">
        <button
          onClick={logout}
          className="mt-4 flex items-center justify-center space-x-2 w-full py-2 bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-900/30 rounded-xl text-[11px] font-bold transition cursor-pointer"
        >
          <i className="fa-solid fa-right-from-bracket"></i>
          <span>Đăng xuất hệ thống</span>
        </button>

        <div className="flex items-center space-x-3 text-xs text-slate-400 bg-slate-800/50 p-2.5 rounded-xl border border-slate-700/30 mt-4">
          <i className="fa-solid fa-headset text-base text-blue-400"></i>
          <div>
            <p className="font-bold text-slate-300">Hỗ trợ kỹ thuật</p>
            <p className="font-medium text-[11px]">(028) 7300 8888</p>
          </div>
        </div>
      </div>
    </aside>
  );
};
