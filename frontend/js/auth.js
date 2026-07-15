// FILE: frontend/js/auth.js

// 1. LUỒNG TỰ CHẠY (IIFE): Gác cổng kiểm tra Token chống truy cập lậu
(function kiem_tra_gac_cong_he_thong() {
    const token = localStorage.getItem('erp_token');
    const userJson = localStorage.getItem('erp_user');

    // Nếu không có Token hợp lệ, dọn sạch bộ nhớ và đá văng ra index.html gốc ngoài pages/
    if (!token || !userJson) {
        localStorage.clear();
        // Kiểm tra nếu đang nằm trong thư mục con pages/ thì lùi 1 cấp để ra gốc
        if (window.location.pathname.includes('/pages/')) {
            window.location.href = '../index.html';
        } else {
            window.location.href = 'index.html';
        }
        return;
    }

    // Nếu có Token, chờ giao diện load xong rồi tự động đồng bộ dữ liệu
    document.addEventListener("DOMContentLoaded", () => {
        const userJson = localStorage.getItem('erp_user'); // Lấy cục thông tin tài khoản lưu từ API Login

        if (userJson) {
            const user = JSON.parse(userJson);

            // Dịch hiển thị vai trò tiếng Việt
            const roleLabels = {
                'Admin': 'Quản trị viên hệ thống',
                'LanhDao': 'Ban Lãnh đạo',
                'QL_ThietBi': 'QL bộ phận Thiết bị',
                'NV_ThietBi': 'NV bộ phận Thiết bị',
                'QL_VatTu': 'QL bộ phận Vật tư',
                'NV_VatTu': 'NV bộ phận Vật tư',
                'QL_BaoTri': 'QL bộ phận Bảo trì',
                'NV_BaoTri': 'NV bộ phận Bảo trì',
                'QL_PhauThuat': 'QL bộ phận Phẫu thuật',
                'NV_PhauThuat': 'NV bộ phận Phẫu thuật',
                'NhanSu_BenhVien': 'Nhân sự bệnh viện'
            };

            const initials = user.ho_ten.split(' ').map(n => n[0]).join('').slice(-2).toUpperCase();
            const vaitroLabel = roleLabels[user.quyen] || user.chuc_vu;

            // A. ĐỒNG BỘ DỮ LIỆU CHÂN SIDEBAR (AVATAR & PROFILE & LOGOUT)
            const sidebarFooter = document.querySelector('aside div.p-4.border-t') || document.querySelector('aside .p-4.border-t');
            if (sidebarFooter) {
                sidebarFooter.className = "p-4 border-t border-slate-800 bg-[#091b33]/50";
                sidebarFooter.innerHTML = `
                    <div class="flex items-center space-x-3 px-2 py-1.5">
                        <div class="w-8 h-8 rounded-xl bg-slate-700 font-extrabold text-white text-xs flex items-center justify-center border border-slate-600 shadow-inner shrink-0">${initials}</div>
                        <div class="text-[11px] overflow-hidden">
                            <span class="font-bold block text-white truncate">${user.ho_ten}</span>
                            <span class="text-slate-500 block text-[10px] truncate">${vaitroLabel}</span>
                        </div>
                    </div>
                    <a href="javascript:void(0)" onclick="dang_xuat_he_thong()" class="mt-4 flex items-center justify-center space-x-2 w-full py-2 bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-900/30 rounded-xl text-[11px] font-bold transition">
                        <i class="fa-solid fa-right-from-bracket"></i> <span>Đăng xuất hệ thống</span>
                    </a>
                `;
            }

            // B. NẠP CHO KHỐI DROPDOWN HEADER GÓC PHẢI
            const updateText = (id, txt) => {
                const el = document.getElementById(id);
                if (el) el.innerText = txt;
            };

            updateText('header-user-name', user.ho_ten);
            updateText('header-user-name-btn', user.ho_ten);
            updateText('header-user-role', vaitroLabel);
            updateText('header-user-role-btn', vaitroLabel);
            updateText('header-avatar', initials);
            updateText('header-avatar-btn', initials);
        }

        // C. ĐỒNG BỘ PHÂN QUYỀN HỆ THỐNG
        dong_bo_phan_quyen_giao_dien();
    });
})();

// 2. Hàm Đăng xuất dùng chung
function dang_xuat_he_thong() {
    if (confirm("Xác nhận đăng xuất khỏi hệ thống?")) {
        localStorage.clear();
        // Kiểm tra nếu đang nằm trong thư mục con pages/ thì lùi 1 cấp để ra gốc
        if (window.location.pathname.includes('/pages/')) {
            window.location.href = '../index.html';
        } else {
            window.location.href = 'index.html';
        }
    }
}

// 3. Hàm đồng bộ hóa phân quyền từ backend và thực hiện ẩn/hiện chức năng tương ứng
async function dong_bo_phan_quyen_giao_dien() {
    const token = localStorage.getItem('erp_token');
    if (!token) return;

    try {
        const res = await fetch(`${window.API_BASE_URL}/api/auth/my-permissions`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const perms = await res.json();
            localStorage.setItem('erp_permissions', JSON.stringify(perms));
            ap_dung_quyen_len_giao_dien(perms);
        } else {
            const cached = localStorage.getItem('erp_permissions');
            if (cached) {
                ap_dung_quyen_len_giao_dien(JSON.parse(cached));
            }
        }
    } catch (err) {
        console.warn("⚠️ Lỗi đồng bộ phân quyền từ máy chủ, sử dụng quyền cache:", err);
        const cached = localStorage.getItem('erp_permissions');
        if (cached) {
            ap_dung_quyen_len_giao_dien(JSON.parse(cached));
        }
    }
}

// 4. Áp dụng ẩn/hiện menu, nút bấm dựa trên ma trận phân quyền
function ap_dung_quyen_len_giao_dien(perms) {
    const userJson = localStorage.getItem('erp_user');
    if (!userJson) return;
    const user = JSON.parse(userJson);

    // A. Ẩn/Hiện các tab menu ở Sidebar điều hướng dựa trên quyền XEM (xem)
    const menuMapping = [
        { href: 'dashboard.html', feat: 'DASHBOARD' },
        { href: 'thietbi.html', feat: 'DANH_SACH_TB' },
        { href: 'vattu.html', feat: 'CHI_TIET_TB' },
        { href: 'sinhmavattu.html', feat: 'NHAP_EXCEL' },
        { href: 'qrcode.html', feat: 'QR_CODE' },
        { href: 'baotri.html', feat: 'LICH_BAO_TRI' },
        { href: 'bando.html', feat: 'BAN_DO_2D' },
        { href: 'phauthuat.html', feat: 'PHAU_THUAT' }
    ];

    menuMapping.forEach(m => {
        const linkEl = document.querySelector(`a[href*="${m.href}"]`);
        if (linkEl) {
            const perm = perms.find(p => p.ma_chuc_nang === m.feat);
            if (!perm || !perm.xem) {
                linkEl.style.display = 'none';
            }
        }
    });

    // Ẩn tiêu đề cha "Quản lý kho" nếu cả 3 subpages (Thiết bị, Vật tư, Sinh mã) đều bị ẩn
    const tbEl = document.querySelector('a[href*="thietbi.html"]');
    const vtEl = document.querySelector('a[href*="vattu.html"]');
    const smEl = document.querySelector('a[href*="sinhmavattu.html"]');
    if (tbEl && vtEl && smEl) {
        if (tbEl.style.display === 'none' && vtEl.style.display === 'none' && smEl.style.display === 'none') {
            const khoParent = document.querySelector('[onclick*="toggleStorageMenu"]');
            const dropdownContainer = document.getElementById('storage-dropdown');
            if (khoParent) khoParent.style.display = 'none';
            if (dropdownContainer) dropdownContainer.style.display = 'none';
        }
    }

    // Ẩn menu Cài đặt nếu không phải Admin
    const caidatLink = document.querySelector(`a[href*="caidat.html"]`);
    if (caidatLink && user.quyen !== 'Admin') {
        caidatLink.style.display = 'none';
    }

    // B. Kiểm tra trang hiện tại và ẩn các nút Thêm/Sửa/Xóa/Phê duyệt nếu không có quyền GHI/DUYỆT
    const currentPath = window.location.pathname.toLowerCase();
    let currentFeat = null;
    for (const m of menuMapping) {
        if (currentPath.includes(m.href)) {
            currentFeat = m.feat;
            break;
        }
    }

    if (currentFeat) {
        const perm = perms.find(p => p.ma_chuc_nang === currentFeat);
        if (perm) {
            // 1. Không có quyền GHI (ghi) -> Ẩn các nút thêm mới, nhập liệu, tải tệp
            if (!perm.ghi) {
                const writeSelectors = [
                    'button[onclick*="mo_modal_them"]',
                    'button[onclick*="them_thiet_bi"]',
                    'button[onclick*="mo_modal_lap_ke_hoach"]',
                    'button[onclick*="toggleModal"]',
                    'button[onclick*="moModal"]',
                    'button[onclick*="Import"]',
                    'button[onclick*="excel"]',
                    'button[onclick*="Excel"]',
                    'button[type="submit"]',
                    'input[type="file"]'
                ];
                writeSelectors.forEach(sel => {
                    document.querySelectorAll(sel).forEach(el => {
                        el.style.display = 'none';
                    });
                });

                // Lọc thêm các nút chứa từ khóa liên quan đến thao tác thêm/sửa/xóa/lưu
                document.querySelectorAll('button').forEach(btn => {
                    const txt = btn.innerText.toLowerCase();
                    if (txt.includes('thêm') || txt.includes('sửa') || txt.includes('xóa') || txt.includes('lưu') || txt.includes('nhập') || txt.includes('tải tệp') || txt.includes('tải lên')) {
                        btn.style.display = 'none';
                    }
                });
            }

            // 2. Không có quyền DUYỆT (duyet) -> Ẩn các nút liên quan đến phê duyệt, từ chối, thiết lập định mức
            if (!perm.duyet) {
                const approveSelectors = [
                    'button[onclick*="duyet"]',
                    'button[onclick*="Duyet"]',
                    'button[onclick*="phe_duyet"]',
                    'button[onclick*="tu_choi"]'
                ];
                approveSelectors.forEach(sel => {
                    document.querySelectorAll(sel).forEach(el => {
                        el.style.display = 'none';
                    });
                });

                document.querySelectorAll('button').forEach(btn => {
                    const txt = btn.innerText.toLowerCase();
                    if (txt.includes('phê duyệt') || txt.includes('từ chối') || txt.includes('chấp nhận') || txt.includes('xác nhận lưu')) {
                        btn.style.display = 'none';
                    }
                });
            }
        }
    }
}

// Bộc lộ hàm đồng bộ ra ngoài window để gọi thủ công khi cần
window.dong_bo_phan_quyen_giao_dien = dong_bo_phan_quyen_giao_dien;