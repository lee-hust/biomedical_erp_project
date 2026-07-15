// =========================================================================
// PHÂN HỆ KHỞI ĐỘNG TOÀN CỤC & BIẾN TRẠNG THÁI CALENDAR
// =========================================================================
let trang_hien_tai_thiet_bi = 1;
const so_dong_tren_trang_thiet_bi = 10;
let thoi_gian_lich_hien_tai = new Date(); // Mốc thời gian mặc định của hệ thống
let che_do_xem_lich = 'month';            // Chế độ xem mặc định ban đầu
let danh_sach_lich_bao_tri_he_thong = [];  // Bộ nhớ đệm lưu trữ dữ liệu lịch gộp từ SQL

// Helper định dạng ngày chuẩn Việt Nam DD/MM/YYYY, có fallback rỗng an toàn.
// Trả '' khi giá trị null/undefined/không hợp lệ → ô bảng rỗng đúng vị trí,
// không bao giờ đẩy lệch cột ngang.
function formatVNDate(value) {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
}

// Tự động nạp dữ liệu danh sách thiết bị khi trình duyệt tải xong cây thư mục DOM
document.addEventListener("DOMContentLoaded", () => {
    console.log("🚀 Hệ thống ERP Quản lý thiết bị y tế khởi động thành công!");

    // 🔥 BỔ SUNG: Kích hoạt hàm tính năm thực tế lùi 1 năm
    khoi_tao_nhan_nam_kiem_ke_dong();

    if (typeof tai_tat_ca_bo_loc_dong_thietbi === "function") {
        tai_tat_ca_bo_loc_dong_thietbi();
    }
    if (typeof dong_bo_danh_sach_thiet_bi === "function") {
        dong_bo_danh_sach_thiet_bi();
    }

    // Nạp 5 thẻ KPI tổng quan thiết bị
    if (typeof loadEquipmentKPICards === "function") {
        loadEquipmentKPICards();
    }

    // 👉 ĐÃ KÍCH HOẠT: Gọi hàm nạp dữ liệu động cho các thanh bộ lọc khi load trang
    if (typeof tai_tat_ca_bo_loc_dong_thietbi === "function") {
        tai_tat_ca_bo_loc_dong_thietbi();
    }

    // Nạp danh sách thiết bị ở trang chủ
    if (typeof dong_bo_danh_sach_thiet_bi === "function") {
        dong_bo_danh_sach_thiet_bi();
    }

    // Cấu hình khởi chạy mặc định cho phân hệ Lịch Calendar
    chuyen_che_do_xem_lich('month');
    dong_bo_du_lieu_calendar_tong_hop();
});

// =========================================================================
// 1. NHÓM CHỨC NĂNG QUẢN LÝ THIẾT BỊ (CRUD & SỰ KIỆN DANH SÁCH)
// =========================================================================

// CẬP NHẬT TRONG FILE: frontend/js/thietbi.js

// Hàm tự động gọi API lấy danh sách thiết bị (Đã tích hợp phân trang công nghiệp)
async function dong_bo_danh_sach_thiet_bi() {
    try {
        he_thong_tai_thiet_bi_can_sua();
        const selectKhoaLoc = document.getElementById('select-khoa-phong');
        if (selectKhoaLoc && selectKhoaLoc.options.length <= 1) {
            await he_thong_nap_bo_loc_danh_sach_v2();
        }

        const khoa = document.getElementById('select-khoa-phong') ? document.getElementById('select-khoa-phong').value : 'all';
        const trang_thai = document.getElementById('select-trang-thai-tb') ? document.getElementById('select-trang-thai-tb').value : 'all';
        const han_kiem_dinh = document.getElementById('filter-han-kiem-dinh') ? document.getElementById('filter-han-kiem-dinh').value : 'all';
        const searchElement = document.getElementById('input-tim-kiem-tb') || document.querySelector('header input[type="text"]');
        const search = searchElement ? searchElement.value.trim() : '';

        const url = `http://localhost:3000/api/thietbi/danh-sach?khoa=${encodeURIComponent(khoa)}&trangThai=${encodeURIComponent(trang_thai)}&hanKiemDinh=${encodeURIComponent(han_kiem_dinh)}&search=${encodeURIComponent(search)}&page=${trang_hien_tai_thiet_bi}&limit=${so_dong_tren_trang_thiet_bi}`;

        const dap_ung = await fetch(url);
        if (!dap_ung.ok) throw new Error("Mất kết nối API danh sách thiết bị");

        const phan_hoi = await dap_ung.json();
        const danh_sach = phan_hoi.data;
        const pagination = phan_hoi.pagination;

        const khong_gian_bang = document.getElementById('bang-thiet-bi-body');
        if (!khong_gian_bang) return;

        khong_gian_bang.innerHTML = '';

        if (danh_sach.length === 0) {
            khong_gian_bang.innerHTML = `<tr><td colspan="13" class="p-8 text-center text-gray-400 italic text-xs font-medium">Không tìm thấy thiết bị y tế nào phù hợp.</td></tr>`;
            document.getElementById('thong-tin-phan-trang-thiet-bi').innerText = "Hiển thị 0 thiết bị";
            document.getElementById('nut-phan-trang-thiet-bi').innerHTML = '';
            return;
        }

        danh_sach.forEach(tb => {
            const text_trang_thai = tb.trang_thai ? tb.trang_thai.trim() : 'Chưa rõ';
            const trang_thai_chu_thuong = text_trang_thai.toLowerCase();

            // ---- CHẤM MÀU TRẠNG THÁI + TOOLTIP (thay cho badge chữ rối mắt) ----
            // dot_classes: đúng theo spec Tailwind. tip_chi_tiet: câu mô tả đầy đủ
            // hiện trong micro-popover khi rê chuột (xem .status-tip trong thietbi.css).
            let dot_classes = 'bg-slate-400 shadow-sm shadow-slate-400/40';
            let tip_chi_tiet = `Trạng thái: ${text_trang_thai}`;

            if (trang_thai_chu_thuong === 'hoạt động') {
                dot_classes  = 'bg-emerald-500 shadow-sm shadow-emerald-500/50';
                tip_chi_tiet = 'Trạng thái: Đang hoạt động bình thường';
            }
            else if (trang_thai_chu_thuong === 'sắp kiểm định') {
                dot_classes  = 'bg-amber-500 shadow-sm shadow-amber-500/50';
                tip_chi_tiet = 'Trạng thái: Sắp đến hạn kiểm định';
            }
            else if (trang_thai_chu_thuong === 'quá kiểm định') {
                dot_classes  = 'bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse';
                tip_chi_tiet = 'Trạng thái: Đã QUÁ HẠN kiểm định';
            }
            else if (trang_thai_chu_thuong === 'lỗi' || trang_thai_chu_thuong === 'hỏng') {
                dot_classes  = 'bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse';
                tip_chi_tiet = 'Trạng thái: Máy đang báo lỗi bảo trì';
            }

            // FOCAL POINT: highlight rows in a critical/warning state via thietbi.css utility classes.
            // .status-row-critical → soft pulsing red underlay + neon left rail
            // .status-row-warning  → soft pulsing amber underlay + neon left rail
            let lop_trang_thai_dong = '';
            if (trang_thai_chu_thuong === 'lỗi' || trang_thai_chu_thuong === 'quá kiểm định' || trang_thai_chu_thuong === 'hỏng') {
                lop_trang_thai_dong = 'status-row-critical';
            } else if (trang_thai_chu_thuong === 'sắp kiểm định') {
                lop_trang_thai_dong = 'status-row-warning';
            }

            const fNgaySuDung = tb.ngay_su_dung ? new Date(tb.ngay_su_dung).toLocaleDateString('vi-VN') : '—';
            const fNgayKhauHao = tb.ngay_tinh_khau_hao ? new Date(tb.ngay_tinh_khau_hao).toLocaleDateString('vi-VN') : '—';
            // Ngày nhập kho: định dạng DD/MM/YYYY an toàn, ô rỗng nếu thiếu (không đẩy lệch cột).
            const fNgayNhapKho = formatVNDate(tb.ngay_nhap_kho);

            // Biểu diễn giao diện: Nếu là bộ combo (Đơn vị tính là 'bộ'), hiển thị thêm icon folder mở rộng
            const la_bo_combo = tb.don_vi_tinh && tb.don_vi_tinh.trim().toLowerCase() === 'bộ';
            const icon_mo_rong = la_bo_combo
                ? `<button onclick="toggle_hien_thi_thiet_bi_con('${tb.ma_thiet_bi}', this)" class="mr-1.5 text-blue-500 hover:text-blue-700 cursor-pointer transition-transform duration-200"><i class="fa-solid fa-square-caret-down text-sm"></i></button>`
                : '';

            const badge_loai_tai_san = la_bo_combo
                ? `<span class="ml-1.5 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[9px] px-1 rounded font-bold uppercase">Combo bộ</span>`
                : '';

            // =============================================================
            // STRICT COLUMN POSITION LOCK — 13 explicit <td> cells, one per
            // <thead> column, in the exact declared order:
            //   1 Mã vạch | 2 Thẻ tài sản | 3 Tên thiết bị | 4 Ngày nhập kho
            //   5 Model | 6 Số Seri | 7 Đơn vị | 8 SL | 9 Khoa/Phòng
            //   10 Ngày sử dụng | 11 Ngày kiểm định | 12 Tình trạng | 13 Thao tác
            // Every field passes through ?? / helper so NULL/undefined renders an
            // empty cell in its own column — adjacent cells can never shift left.
            // NOTE: no `flex` on <td> (it destroys table-cell layout); the
            // flex wrapper lives on an inner <div> instead.
            // =============================================================
            const dong_thong_tin = `
                <tr class="${lop_trang_thai_dong} border-b border-gray-100 dark:border-slate-700/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors duration-300" data-status="${trang_thai_chu_thuong}" style="position:relative;z-index:0">
                    <td class="p-4 font-mono text-slate-500 dark:text-slate-400">${tb.ma_vach ?? ''}</td>
                    <td class="p-4 font-bold text-slate-500 dark:text-slate-400">${tb.the_tai_san ?? ''}</td>
                    <td class="p-4 font-bold text-slate-900 dark:text-white">
                        <div class="flex items-center">
                            ${icon_mo_rong}
                            <span>${tb.ten_thiet_bi ?? ''}</span>
                            ${badge_loai_tai_san}
                        </div>
                    </td>
                    <td class="p-4 text-center whitespace-nowrap">${tb.ngay_nhap_kho ? fNgayNhapKho : ''}</td>
                    <td class="p-4 font-semibold text-blue-600 dark:text-blue-400">${tb.model ?? ''}</td>
                    <td class="p-4 font-mono font-semibold">${tb.serial_number ?? ''}</td>
                    <td class="p-4 text-center">${tb.don_vi_tinh ?? 'chiếc'}</td>
                    <td class="p-4 text-center font-bold text-indigo-600 dark:text-indigo-400">${tb.so_luong ?? 1}</td>
                    <td class="p-4">${tb.ten_khoa ?? 'Chưa bàn giao'}</td>
                    <td class="p-4 text-center">${fNgaySuDung}</td>
                    <td class="p-4 text-center">${fNgayKhauHao}</td>
                    <td class="p-4">
                        <div class="status-dot-wrap" tabindex="0" role="img" aria-label="${tip_chi_tiet}">
                            <span class="status-dot ${dot_classes}"></span>
                            <span class="status-tip" role="tooltip">${tip_chi_tiet}</span>
                        </div>
                    </td>
                    <td class="p-4 text-right">
                        <div class="flex items-center justify-end space-x-3 text-sm">
                            <button onclick="viewDeviceDetail('${tb.ma_thiet_bi}')" class="text-blue-500 hover:text-blue-700 transition cursor-pointer" title="Xem hồ sơ"><i class="fa-solid fa-eye"></i></button>
                            <button onclick="mo_modal_sua('${tb.ma_thiet_bi}')" class="text-amber-500 hover:text-amber-700 transition cursor-pointer" title="Sửa thông tin"><i class="fa-solid fa-pen-to-square"></i></button>
                            <button onclick="xu_ly_xoa_thiet_bi('${tb.ma_thiet_bi}')" class="text-red-500 hover:text-red-700 transition cursor-pointer" title="Thu hồi lưu kho"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </td>
                </tr>
                <tr id="child-container-${tb.ma_thiet_bi}" class="hidden bg-gray-50/40 dark:bg-slate-900/20">
                    <td colspan="13" class="p-0">
                        <div class="border-l-4 border-blue-500 ml-4 my-2 overflow-hidden">
                            <table class="w-full text-left text-[11px] bg-white dark:bg-slate-900/40">
                                <tbody id="child-rows-${tb.ma_thiet_bi}" class="divide-y divide-gray-100 dark:divide-slate-800 text-gray-500">
                                    </tbody>
                            </table>
                        </div>
                    </td>
                </tr>`;
            khong_gian_bang.insertAdjacentHTML('beforeend', dong_thong_tin);
        });

        ve_thanh_dieu_huong_phan_trang_thiet_bi(pagination);
    } catch (loi) {
        console.error('Hệ thống gặp sự cố khi tải danh sách thiết bị y tế:', loi);
    }
}

// HÀM MỚI TINH: Vẽ các nút bấm chuyển trang và nhãn báo cáo chỉ số dòng dữ liệu
function ve_thanh_dieu_huong_phan_trang_thiet_bi(pagination) {
    const { totalRecords, totalPages, currentPage, limit } = pagination;

    // 1. Cập nhật nhãn thông tin
    const tu_dong = (currentPage - 1) * limit + 1;
    const den_dong = Math.min(currentPage * limit, totalRecords);
    document.getElementById('thong-tin-phan-trang-thiet-bi').innerText = `Hiển thị từ dòng ${tu_dong} đến ${den_dong} trong tổng số ${totalRecords} thiết bị tài sản`;

    // 2. Vẽ cụm nút bấm điều hướng trang con
    const khung_chua_nut = document.getElementById('nut-phan-trang-thiet-bi');
    khung_chua_nut.innerHTML = '';

    // Nút lùi trang (Trang trước)
    const disabled_prev = currentPage === 1 ? 'pointer-events-none opacity-40' : 'cursor-pointer';
    let html_nut = `<button onclick="chuyen_trang_thiet_bi(${currentPage - 1})" class="relative inline-flex items-center rounded-l-md px-2 py-2 text-gray-400 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 ${disabled_prev}"><i class="fa-solid fa-chevron-left text-[10px]"></i></button>`;

    // Vẽ danh sách số thứ tự trang
    for (let i = 1; i <= totalPages; i++) {
        if (i === currentPage) {
            // Trang hiện tại đang xem (Được active màu xanh)
            html_nut += `<button class="relative z-10 inline-flex items-center bg-[#0064e0] px-3 py-2 text-xs font-bold text-white focus:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">${i}</button>`;
        } else {
            // Các trang phụ khác
            html_nut += `<button onclick="chuyen_trang_thiet_bi(${i})" class="relative inline-flex items-center px-3 py-2 text-xs font-semibold text-gray-900 dark:text-slate-300 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 cursor-pointer">${i}</button>`;
        }
    }

    // Nút tiến trang (Trang sau)
    const disabled_next = currentPage === totalPages ? 'pointer-events-none opacity-40' : 'cursor-pointer';
    html_nut += `<button onclick="chuyen_trang_thiet_bi(${currentPage + 1})" class="relative inline-flex items-center rounded-r-md px-2 py-2 text-gray-400 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 ${disabled_next}"><i class="fa-solid fa-chevron-right text-[10px]"></i></button>`;

    khung_chua_nut.innerHTML = html_nut;
}

// Hàm nhảy trang khi nhấn nút số
function chuyen_trang_thiet_bi(soTrangMoi) {
    trang_hien_tai_thiet_bi = soTrangMoi;
    dong_bo_danh_sach_thiet_bi(); // Tải lại bảng theo chỉ số trang mới
}

// Hàm lấy dữ liệu hồ sơ chi tiết của thiết bị từ PostgreSQL khi bấm hình con mắt
async function viewDeviceDetail(deviceid) {
    try {
        const dap_ung = await fetch(`http://localhost:3000/api/thietbi/chi-tiet/${deviceid}`);
        if (!dap_ung.ok) throw new Error('không tìm thấy hồ sơ thiết bị');

        const tb = await dap_ung.json();

        document.getElementById('detail-device-name').innerText = tb.ten_thiet_bi;
        document.getElementById('detail-device-id').innerText = tb.ma_thiet_bi;

        const o_gia_tri = document.getElementById('detail-device-gia-tri');
        if (o_gia_tri) {
            o_gia_tri.innerText = Number(tb.gia_tri_mua || 0).toLocaleString('vi-VN') + ' VND';
        }

        const the_anh = document.getElementById('detail-device-img');
        const khung_icon = document.getElementById('detail-device-icon-placeholder');

        if (tb.hinh_anh) {
            the_anh.src = tb.hinh_anh;
            the_anh.classList.remove('hidden');
            khung_icon.classList.add('hidden');
        } else {
            the_anh.src = '';
            the_anh.classList.add('hidden');
            khung_icon.classList.remove('hidden');
        }

        // Kéo dữ liệu sửa chữa và bảo trì của riêng máy này đổ vào các sub-tab tương ứng
        if (typeof tai_nhat_ky_sua_chua_subtab === 'function') tai_nhat_ky_sua_chua_subtab(deviceid);
        if (typeof tai_lich_bao_tri_subtab === 'function') tai_lich_bao_tri_subtab(deviceid);

        if (typeof tai_vat_tu_subtab_lien_ket === 'function') tai_vat_tu_subtab_lien_ket(deviceid);

        doi_sub_tab_chi_tiet('info');
        switchSubTab('chi-tiet');
    } catch (loi) {
        console.error('Sự cố khi lấy hồ sơ chi tiết thiết bị:', loi);
        alert('Không thể tải dữ liệu chi tiết của thiết bị y tế này.');
    }
}

// Gửi gói tin dữ liệu POST lên API máy chủ Node.js để chèn tài sản mới
async function xu_ly_them_thiet_bi(event) {
    event.preventDefault();

    const the_tai_san = document.getElementById('add-the-tai-san').value.trim();
    const serial_number = document.getElementById('add-serial').value.trim();
    const ma_tu_sinh = `TB-${the_tai_san}-${serial_number}`.toUpperCase().replace(/\s+/g, '');

    // Bốc dữ liệu mảng con từ khung giao diện động
    const mang_con = [];
    const childRows = document.querySelectorAll('#khu-vuc-add-dong-con .item-dong-con-form');
    childRows.forEach(row => {
        const t_con = row.querySelector('.inp-child-ten').value.trim();
        const s_con = row.querySelector('.inp-child-serial').value.trim();
        const m_con = row.querySelector('.inp-child-model').value.trim();
        if (t_con && s_con) {
            mang_con.push({ ten_thiet_bi: t_con, serial_number: s_con, model: m_con, don_vi_tinh: 'chiếc' });
        }
    });

    const thiet_bi_moi = {
        ma_thiet_bi: ma_tu_sinh,
        ma_vach: document.getElementById('add-ma-vach').value.trim() || null,
        the_tai_san: the_tai_san,
        ten_thiet_bi: document.getElementById('add-ten-tb').value.trim(),
        hang_san_xuat: document.getElementById('add-hang-sx').value.trim() || null,
        model: document.getElementById('add-model').value.trim() || null,
        serial_number: serial_number,
        so_luong: parseInt(document.getElementById('add-so-luong').value) || 1,
        don_vi_tinh: document.getElementById('add-dvt').value.trim() || 'chiếc',
        ma_khoa: document.getElementById('add-ma-khoa').value,
        ngay_su_dung: document.getElementById('add-ngay-su-dung').value || null,
        ngay_tinh_khau_hao: document.getElementById('add-ngay-khau-hao').value || null,
        trang_thai: document.getElementById('add-trang-thai').value,
        cong_suat: document.getElementById('add-cong-suat').value.trim() || null,
        dien_ap: document.getElementById('add-dien-ap').value.trim() || null,
        gia_tri_mua: document.getElementById('add-gia-tri').value ? parseFloat(document.getElementById('add-gia-tri').value) : 0,
        ghi_chu: document.getElementById('add-ghi-chu').value.trim() || null,
        danh_sach_con: mang_con
    };

    try {
        const dap_ung = await fetch('http://localhost:3000/api/thietbi/them', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(thiet_bi_moi)
        });

        if (dap_ung.ok) {
            alert(`Đã thêm thiết bị mới thành công!`);
            dong_modal_them();
            trang_hien_tai_thiet_bi = 1;
            dong_bo_danh_sach_thiet_bi();
        } else {
            alert('Thất bại khi lưu: ' + await dap_ung.text());
        }
    } catch (loi) { alert('Không thể kết nối đến máy chủ API backend.'); }
}

// =========================================================================
// HOÀN THÀNH: HÀM MỞ MODAL SỬA VÀ ĐỒNG BỘ MÃ KHOA CHỮ HOA CHUẨN XÁC
// =========================================================================
async function mo_modal_sua(deviceid) {
    try {
        console.log(`🔍 Đang truy xuất thông tin sửa hồ sơ thiết bị: ${deviceid}`);

        // 1. Gọi API nạp danh mục khoa phòng chữ hoa
        const resKhoa = await fetch('http://localhost:3000/api/thietbi/danh-muc-khoa');
        const selectKhoaSua = document.getElementById('edit-ma-khoa');

        if (resKhoa.ok && selectKhoaSua) {
            const danh_sach_khoa = await resKhoa.json();
            selectKhoaSua.innerHTML = '<option value="">-- Chọn khoa/phòng điều phối (*) --</option>';
            danh_sach_khoa.forEach(k => {
                selectKhoaSua.innerHTML += `<option value="${k.ma_khoa.trim().toUpperCase()}">${k.ten_khoa.trim()}</option>`;
            });
        }

        // 2. Tải thông tin hồ sơ chi tiết của tài sản
        const dap_ung = await fetch(`http://localhost:3000/api/thietbi/chi-tiet/${deviceid}`);
        if (!dap_ung.ok) throw new Error('Không lấy được thông tin hồ sơ chi tiết thiết bị');
        const tb = await dap_ung.json();

        // 3. Đổ dữ liệu thô an toàn lên Form HTML
        gan_gia_tri_an_toan('edit-ma-tb', tb.ma_thiet_bi);
        gan_gia_tri_an_toan('edit-ma-vach', tb.ma_vach);
        gan_gia_tri_an_toan('edit-the-tai-san', tb.the_tai_san);
        gan_gia_tri_an_toan('edit-ten-tb', tb.ten_thiet_bi);
        gan_gia_tri_an_toan('edit-hang-sx', tb.hang_san_xuat);
        gan_gia_tri_an_toan('edit-model', tb.model);
        gan_gia_tri_an_toan('edit-serial', tb.serial_number);
        gan_gia_tri_an_toan('edit-so-luong', tb.so_luong);
        gan_gia_tri_an_toan('edit-dvt', tb.don_vi_tinh);

        // 🔥 CẬP NHẬT: Ép giá trị dropdown về 'Hoạt động' nếu trạng thái động do thời gian kiểm định quyết định
        if (tb.trang_thai === 'Sắp kiểm định' || tb.trang_thai === 'Quá kiểm định') {
            gan_gia_tri_an_toan('edit-trang-thai', 'Hoạt động');
        } else {
            gan_gia_tri_an_toan('edit-trang-thai', tb.trang_thai);
        }

        gan_gia_tri_an_toan('edit-gia-tri', tb.gia_tri_mua);
        gan_gia_tri_an_toan('edit-ghi-chu', tb.ghi_chu);

        if (document.getElementById('form-sua-thiet-bi')) {
            document.getElementById('form-sua-thiet-bi').setAttribute('data-ma-cha', tb.ma_thiet_bi_cha || '');
        }

        // 🔥 VÁ LỖI DATE NULL: Gọi qua hàm bọc an toàn mới
        gan_gia_tri_an_toan('edit-ngay-su-dung', format_date_to_input_safe(tb.ngay_su_dung));
        gan_gia_tri_an_toan('edit-ngay-khau-hao', format_date_to_input_safe(tb.ngay_tinh_khau_hao));

        // Khớp select option theo mã khoa chữ hoa (VD: "2TBG")
        if (selectKhoaSua && tb.ma_khoa) {
            selectKhoaSua.value = tb.ma_khoa.trim().toUpperCase();
        }

        // 4. HIỂN THỊ KHỐI DANH SÁCH CON ĐỘNG TRÊN FORM SỬA
        const vungLinhKienForm = document.getElementById('vung-chua-danh-sach-con-edit');
        const khuVucRowsEdit = document.getElementById('khu-vuc-edit-dong-con');
        if (khuVucRowsEdit) khuVucRowsEdit.innerHTML = '';

        const dvt_sach = tb.don_vi_tinh ? tb.don_vi_tinh.trim().toLowerCase() : '';
        const la_may_cha_combo = !tb.ma_thiet_bi_cha && (dvt_sach === 'bộ' || dvt_sach === 'hệ thống');

        if (la_may_cha_combo && vungLinhKienForm) {
            vungLinhKienForm.classList.remove('hidden');
            const resChildren = await fetch(`http://localhost:3000/api/thietbi/danh-sach-con/${tb.ma_thiet_bi}`);
            if (resChildren.ok) {
                const listCon = await resChildren.json();
                listCon.forEach(child => them_dong_linh_kien_con('khu-vuc-edit-dong-con', child));
            }
        } else if (vungLinhKienForm) {
            vungLinhKienForm.classList.add('hidden');
        }

        // 5. HIỂN THỊ NÚT XÓA VẬT LÝ AN TOÀN TRÊN FORM
        const btnXoaVatLy = document.getElementById('btn-xoa-vật-ly-tb');
        if (btnXoaVatLy) {
            btnXoaVatLy.classList.remove('hidden');
            btnXoaVatLy.onclick = () => xu_ly_xoa_vat_ly_thiet_bi_he_thong(tb.ma_thiet_bi);
        }

        document.getElementById('modal-sua-thiet-bi').classList.remove('hidden');
    } catch (loi) {
        console.error("❌ Lỗi mở modal sửa thiết bị:", loi);
        alert('Hệ thống gặp sự cố khi đồng bộ thông tin hồ sơ thiết bị.');
    }
}

// =========================================================================
// HOÀN THÀNH: HÀM SUBMIT FORM LƯU DỮ LIỆU CHỈNH SỬA LÊN BACKEND
// =========================================================================
async function xu_ly_sua_thiet_bi(event) {
    event.preventDefault();
    const ma_thiet_bi = document.getElementById('edit-ma-tb').value;
    const ma_thiet_bi_cha = document.getElementById('form-sua-thiet-bi').getAttribute('data-ma-cha') || null;

    const danh_sach_con_cap_nhat = [];
    const childRowsEdit = document.querySelectorAll('#khu-vuc-edit-dong-con .item-dong-con-form');
    childRowsEdit.forEach(row => {
        const t_c = row.querySelector('.inp-child-ten').value.trim();
        const s_c = row.querySelector('.inp-child-serial').value.trim();
        const m_c = row.querySelector('.inp-child-model').value.trim();
        const matb_con = row.getAttribute('data-matb') || null;
        if (t_c && s_c) {
            danh_sach_con_cap_nhat.push({ ma_thiet_bi: matb_con, ten_thiet_bi: t_c, serial_number: s_c, model: m_c });
        }
    });

    const thong_tin_cap_nhat = {
        ma_vach: document.getElementById('edit-ma-vach').value.trim() || null,
        the_tai_san: document.getElementById('edit-the-tai-san').value.trim() || null,
        ten_thiet_bi: document.getElementById('edit-ten-tb').value.trim(),
        hang_san_xuat: document.getElementById('edit-hang-sx').value.trim() || null,
        model: document.getElementById('edit-model').value.trim() || null,
        serial_number: document.getElementById('edit-serial').value.trim() || null,
        so_luong: parseInt(document.getElementById('edit-so-luong').value) || 1,
        don_vi_tinh: document.getElementById('edit-dvt').value.trim() || 'chiếc',
        ma_khoa: document.getElementById('edit-ma-khoa').value,
        ngay_su_dung: document.getElementById('edit-ngay-su-dung').value || null,
        ngay_tinh_khau_hao: document.getElementById('edit-ngay-khau-hao').value || null,
        trang_thai: document.getElementById('edit-trang-thai').value,
        gia_tri_mua: document.getElementById('edit-gia-tri').value ? parseFloat(document.getElementById('edit-gia-tri').value) : 0,
        ghi_chu: document.getElementById('edit-ghi-chu').value.trim() || null,
        ma_thiet_bi_cha: ma_thiet_bi_cha,
        danh_sach_con_cap_nhat: danh_sach_con_cap_nhat
    };

    try {
        const dap_ung = await fetch(`http://localhost:3000/api/thietbi/sua/${ma_thiet_bi}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(thong_tin_cap_nhat)
        });

        if (dap_ung.ok) {
            alert('Cập nhật thông tin cấu hình bộ thiết bị y tế thành công!');
            dong_modal_sua();
            dong_bo_danh_sach_thiet_bi();
        } else {
            alert('Gặp lỗi khi lưu thông tin chỉnh sửa: ' + await dap_ung.text());
        }
    } catch (loi) { alert('Mất kết nối API cập nhật dữ liệu sửa đổi.'); }
}

// Hàm điều phối xử lý Thu hồi máy móc về kho (Bypass lệnh xóa vật lý)
async function xu_ly_xoa_thiet_bi(deviceid) {
    // 1. Thay thế câu hỏi confirm trơn bằng hộp thoại Prompt để thu thập lý do cụ thể
    const xac_nhan = confirm(`Bạn có chắc chắn muốn ngừng vận hành và thu hồi thiết bị ${deviceid} về lưu kho không?\n(Thiết bị này sẽ không được xuất hiện trên tuyến hoạt động nữa)`);
    if (!xac_nhan) return;

    const ly_do_nhap = prompt("Vui lòng nhập lý do thu hồi lưu kho tài sản này:", "Hỏng nặng chờ thanh lý / Lạc hậu công nghệ");
    if (ly_do_nhap === null) return; // Người dùng ấn Hủy bỏ form

    try {
        // 2. Chuyển đổi phương thức sang PUT gửi kèm body JSON lý do
        const dap_ung = await fetch(`http://localhost:3000/api/thietbi/thu-hoi-kho/${deviceid}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ly_do: ly_do_nhap })
        });

        const ket_qua = await dap_ung.json();

        if (dap_ung.ok) {
            alert(ket_qua.message || 'Đã đưa tài sản về trạng thái lưu kho cố định!');

            // 3. Nạp lại bảng danh sách để cập nhật giao diện
            if (typeof dong_bo_danh_sach_thiet_bi === 'function') {
                dong_bo_danh_sach_thiet_bi();
            }
        } else {
            alert('Thất bại: Máy chủ từ chối lệnh thu hồi.');
        }
    } catch (loi) {
        alert('Lỗi đường truyền hệ thống không thể kết nối đến API.');
    }
}

// Xử lý nạp ảnh Base64 lên database
async function xu_ly_tai_anh_len() {
    const input_file = document.getElementById('input-upload-anh');
    const file = input_file.files[0];
    if (!file) return;

    const doc_file = new FileReader();
    doc_file.onloadend = async () => {
        const chuoi_base64 = doc_file.result;
        const ma_thiet_bi = document.getElementById('detail-device-id').innerText;

        try {
            const dap_ung = await fetch(`http://localhost:3000/api/thietbi/cap-nhat-anh/${ma_thiet_bi}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hinh_anh: chuoi_base64 })
            });

            if (dap_ung.ok) {
                alert('Đã cập nhật hình ảnh thiết bị y tế thành công!');
                const the_anh = document.getElementById('detail-device-img');
                const khung_icon = document.getElementById('detail-device-icon-placeholder');
                the_anh.src = chuoi_base64;
                the_anh.classList.remove('hidden');
                khung_icon.classList.add('hidden');
            } else {
                alert('Thất bại: Không thể lưu trữ hình ảnh lên máy chủ hệ thống.');
            }
        } catch (loi) {
            console.error(loi);
            alert('Sự cố kết nối hệ thống mạng.');
        }
    };
    doc_file.readAsDataURL(file);
}

// =========================================================================
// 2. NHÓM CHỨC NĂNG ĐIỀU KHIỂN ĐÓNG MỞ MODAL & SUB-TAB CON
// =========================================================================
// Bí danh cũ — giữ để tương thích ngược. Reset thực tế dùng dat_lai_bo_loc_v2().
function dat_lai_bo_loc() {
    dong_bo_danh_sach_thiet_bi();
}

function mo_modal_them() { document.getElementById('modal-them-thiet-bi').classList.remove('hidden'); }
function dong_modal_them() { document.getElementById('modal-them-thiet-bi').classList.add('hidden'); document.getElementById('form-them-thiet-bi').reset(); }
function dong_modal_sua() { document.getElementById('modal-sua-thiet-bi').classList.add('hidden'); document.getElementById('form-sua-thiet-bi').reset(); }
function toggleStorageMenu() {
    document.getElementById('storage-dropdown').classList.toggle('hidden');
    document.getElementById('storage-arrow').classList.toggle('rotate-180');
}

// Điều khiển cấu trúc sub-tab bên trong mục Xem chi tiết thiết bị y tế.
// LƯU Ý: Chỉ toggle class .is-active + .hidden để giữ nguyên .tb-subtab base
// (từ thietbi.css) — nếu ghi đè className trực tiếp sẽ xóa mất sliding underline
// và toàn bộ hover state của design system.
function doi_sub_tab_chi_tiet(subTabName) {
    const tabs = ['info', 'suachua', 'baotri', 'vattu'];
    tabs.forEach(t => {
        const header = document.getElementById(`subtab-header-${t}`);
        const panel  = document.getElementById(`subtab-panel-${t}`);
        if (header) header.classList.toggle('is-active', t === subTabName);
        if (panel)  panel.classList.toggle('hidden',    t !== subTabName);
    });
}

// Tải bảng Nhật ký sửa chữa của riêng thiết bị tài sản đang xem
async function tai_nhat_ky_sua_chua_subtab(deviceid) {
    try {
        const res = await fetch(`http://localhost:3000/api/thietbi/nhat-ky-sua-chua/${deviceid}`);
        const data = await res.json();
        const tbody = document.getElementById('bang-sub-suachua-body');
        if (!tbody) return;

        tbody.innerHTML = data.length === 0 ? `<tr><td colspan="5" class="p-4 text-center text-gray-400 italic">Hệ thống chưa ghi nhận lịch sử sửa chữa nào.</td></tr>` : '';

        data.forEach(item => {
            // Hiển thị thêm badge phân biệt sửa chữa nội bộ hay thuê đối tác
            let badgeXuLy = item.loai_xu_ly === 'Nội bộ'
                ? `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-blue-100 text-blue-700 font-bold">Nội bộ</span>`
                : `<span class="ml-1 px-1.5 py-0.5 rounded text-[9px] bg-purple-100 text-purple-700 font-bold">Đối tác</span>`;

            tbody.innerHTML += `
                <tr class="hover:bg-gray-50/50 dark:hover:bg-slate-800/30 border-b border-gray-100 dark:border-slate-800 text-xs">
                    <td class="p-3 text-gray-400 font-bold">${item.ngay}</td>
                    <td class="p-3">
                        <p class="text-gray-900 dark:text-white font-medium">${item.noi_dung_sua}</p>
                        <p class="text-[10px] text-gray-400 mt-0.5 font-mono">Phiếu: <span class="text-blue-500 font-bold">${item.ma_phieu_sua || '—'}</span> ${badgeXuLy}</p>
                    </td>
                    <td class="p-3 text-gray-600 dark:text-gray-300">
                        <p>${item.ky_thuat_vien}</p>
                        <p class="text-[9px] text-gray-400 italic">Phụ trách: ${item.phu_trach || '—'}</p>
                    </td>
                    <td class="p-3 text-right font-bold text-red-500">${Number(item.chi_phi).toLocaleString('vi-VN')} đ</td>
                </tr>`;
        });
    } catch (e) { console.error("Sự cố nạp subtab sửa chữa:", e); }
}

// Tải bảng Lịch trình bảo trì định kỳ của riêng thiết bị tài sản đang xem
async function tai_lich_bao_tri_subtab(deviceid) {
    try {
        const res = await fetch(`http://localhost:3000/api/thietbi/lich-bao-tri/${deviceid}`);
        const data = await res.json();
        const tbody = document.getElementById('bang-sub-baotri-body');
        if (!tbody) return;

        tbody.innerHTML = data.length === 0 ? `<tr><td colspan="5" class="p-4 text-center text-gray-400 italic">Chưa lập kế hoạch kiểm định hay bảo trì định kỳ cho thiết bị.</td></tr>` : '';

        data.forEach(item => {
            let cl = item.trang_thai === 'Đã hoàn thành' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600' : (item.trang_thai === 'Đang tiến hành' ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600' : 'bg-gray-100 dark:bg-slate-800 text-gray-500');

            // Nếu có hợp đồng liên kết thì hiển thị thông tin hợp đồng bổ trợ
            let thongTinHopDong = item.ma_hop_dong
                ? `<p class="text-[10px] text-emerald-500 font-medium mt-0.5"><i class="fa-solid fa-file-signature text-[9px]"></i> HĐ: ${item.ten_hop_dong} (${item.ma_hop_dong})</p>`
                : `<p class="text-[10px] text-gray-400 mt-0.5 italic">Không thuộc hợp đồng bao thầu</p>`;

            tbody.innerHTML += `
                <tr class="hover:bg-gray-50/50 dark:hover:bg-slate-800/30 border-b border-gray-100 dark:border-slate-800 text-xs">
                    <td class="p-3 text-blue-500 font-bold">${item.ngay}</td>
                    <td class="p-3">
                        <p class="text-gray-900 dark:text-white font-medium">${item.noi_dung_bao_tri}</p>
                        ${thongTinHopDong}
                    </td>
                    <td class="p-3 text-gray-600 dark:text-gray-300">
                        <p>${item.ky_thuat_vien}</p>
                        <p class="text-[9px] text-gray-400 font-mono">ĐTT: ${item.ma_doi_tac || 'Nội bộ'}</p>
                    </td>
                    <td class="p-3 text-right font-bold text-gray-700 dark:text-slate-300">${Number(item.chi_phi_du_kien || 0).toLocaleString('vi-VN')} đ</td>
                    <td class="p-3 text-center"><span class="${cl} px-2 py-0.5 rounded text-[10px] font-bold">● ${item.trang_thai}</span></td>
                </tr>`;
        });
    } catch (e) { console.error("Sự cố nạp subtab bảo trì:", e); }
}

// Điều khiển chuyển đổi 3 phân vùng Tab cha của mô-đun
function switchSubTab(tabName) {
    const danh_sach_tabs = ['danh-sach', 'chi-tiet', 'calendar'];
    danh_sach_tabs.forEach(t => {
        const khung_noi_dung = document.getElementById(`content-tab-${t}`);
        const nut_bam_sidebar = document.getElementById(`btn-sub-${t}`);
        const cham_tron_dinh_vi = document.getElementById(`dot-sub-${t}`);

        if (t === tabName) {
            if (khung_noi_dung) khung_noi_dung.classList.remove('hidden');
            if (nut_bam_sidebar) {
                nut_bam_sidebar.classList.remove('text-slate-400', 'hover:bg-slate-800/40', 'hover:text-white', 'font-semibold');
                nut_bam_sidebar.classList.add('bg-slate-800/60', 'text-white', 'font-bold');
            }
            if (cham_tron_dinh_vi) cham_tron_dinh_vi.classList.remove('hidden');
        } else {
            if (khung_noi_dung) khung_noi_dung.classList.add('hidden');
            if (nut_bam_sidebar) {
                nut_bam_sidebar.classList.remove('bg-slate-800/60', 'text-white', 'font-bold');
                nut_bam_sidebar.classList.add('text-slate-400', 'hover:bg-slate-800/40', 'hover:text-white', 'font-semibold');
            }
            if (cham_tron_dinh_vi) cham_tron_dinh_vi.classList.add('hidden');
        }
    });

    // Kích hoạt đồng bộ hóa vẽ lịch khi bấm chọn Menu con Calendar
    if (tabName === 'calendar') {
        che_do_xem_lich = 'month';
        thoi_gian_lich_hien_tai = new Date();
        chuyen_che_do_xem_lich('month');
        dong_bo_du_lieu_calendar_tong_hop();
    }
}

// =========================================================================
// 3. MÔ-ĐUN THUẬT TOÁN KỸ THUẬT XỬ LÝ LỊCH CALENDAR ĐA CHẾ ĐỘ XEM
// =========================================================================

// Hàm API kết nối cơ sở dữ liệu lấy toàn bộ danh sách lịch bảo trì & sửa chữa kết hợp (UNION ALL)
async function dong_bo_du_lieu_calendar_tong_hop() {
    console.log("🔄 Đang gửi yêu cầu gọi API lấy dữ liệu lịch gộp tổng hợp...");
    try {
        const res = await fetch('http://localhost:3000/api/thietbi/calendar/tat-ca');
        if (!res.ok) throw new Error(`Máy chủ báo lỗi trạng thái: ${res.status}`);

        danh_sach_lich_bao_tri_he_thong = await res.json();
        console.log("✅ Đã nạp dữ liệu gộp từ Postgres thành công:", danh_sach_lich_bao_tri_he_thong);

        // Đổ dữ liệu đồng bộ lên 3 khối vùng chức năng
        cap_nhat_khoi_thong_ke_kpi();
        dung_giao_dien_calendar_dong();
        nap_bang_danh_sach_phu_hom_nay();
    } catch (error) {
        console.error('❌ Lỗi kết nối hoặc xử lý dữ liệu Calendar:', error);
        dung_giao_dien_calendar_dong();
    }
}

// Hàm phân tích mảng dữ liệu đếm trạng thái tự động tính toán KPI phía trên
function cap_nhat_khoi_thong_ke_kpi() {
    const tong_so = danh_sach_lich_bao_tri_he_thong.length;
    const da_hoan_thanh = danh_sach_lich_bao_tri_he_thong.filter(item => item.trang_thai === 'Đã hoàn thành').length;
    const dang_tien_hanh = danh_sach_lich_bao_tri_he_thong.filter(item => item.trang_thai === 'Đang tiến hành').length;
    const cho_duyet = danh_sach_lich_bao_tri_he_thong.filter(item => item.trang_thai === 'Chờ duyệt').length;

    const chuoi_iso_hom_nay = new Date().toISOString().split('T')[0];
    const sap_toi = danh_sach_lich_bao_tri_he_thong.filter(item => item.ngay_iso >= chuoi_iso_hom_nay && item.trang_thai !== 'Đã hoàn thành').length;

    const phan_tram_done = tong_so > 0 ? ((da_hoan_thanh / tong_so) * 100).toFixed(1) : 0;
    const phan_tram_doing = tong_so > 0 ? ((dang_tien_hanh / tong_so) * 100).toFixed(1) : 0;

    const e = id => document.getElementById(id);

    if (e('kpi-tong-so'))         animateCounter(e('kpi-tong-so'),         tong_so);
    if (e('kpi-da-hoan-thanh'))   animateCounter(e('kpi-da-hoan-thanh'),   da_hoan_thanh);
    if (e('kpi-dang-tien-hanh'))  animateCounter(e('kpi-dang-tien-hanh'),  dang_tien_hanh);
    if (e('kpi-sap-toi'))         animateCounter(e('kpi-sap-toi'),         sap_toi);
    if (e('kpi-cho-duyet'))       animateCounter(e('kpi-cho-duyet'),       cho_duyet);

    if (e('kpi-percent-hoan-thanh')) {
        const v = parseFloat(phan_tram_done) || 0;
        animateCounter(e('kpi-percent-hoan-thanh'), v, {
            format: n => `${n.toFixed(1)}% hiệu suất`
        });
    }
    if (e('kpi-percent-tien-hanh')) {
        const v = parseFloat(phan_tram_doing) || 0;
        animateCounter(e('kpi-percent-tien-hanh'), v, {
            format: n => `${n.toFixed(1)}% tải lượng`
        });
    }
}

// Bộ phân phối chiến lược render cấu trúc ô lưới dựa theo bộ switch chế độ xem
function dung_giao_dien_calendar_dong() {
    const viewport = document.getElementById('calendar-render-viewport');
    const label = document.getElementById('calendar-current-label');

    if (!label || !viewport) return;

    if (che_do_xem_lich === 'year') {
        label.innerText = `Năm ${thoi_gian_lich_hien_tai.getFullYear()}`;
        dung_lich_dang_nam(viewport);
    } else if (che_do_xem_lich === 'month') {
        const thang = thoi_gian_lich_hien_tai.getMonth() + 1;
        const nam = thoi_gian_lich_hien_tai.getFullYear();
        label.innerText = `Tháng ${thang}, ${nam}`;
        dung_lich_dang_thang(viewport);
    } else if (che_do_xem_lich === 'week') {
        label.innerText = lay_thong_tin_chuoi_tuan(thoi_gian_lich_hien_tai);
        dung_lich_dang_tuan(viewport);
    } else if (che_do_xem_lich === 'day') {
        const d = thoi_gian_lich_hien_tai.getDate();
        const m = thoi_gian_lich_hien_tai.getMonth() + 1;
        const y = thoi_gian_lich_hien_tai.getFullYear();
        label.innerText = `Ngày ${d}/${m}/${y}`;
        dung_lich_dang_ngay(viewport);
    }
}

// THUẬT TOÁN ĐIỀU PHỐI CHẾ ĐỘ XEM NĂM (YEAR VIEW - MA TRẬN TÓM TẮT 12 THÁNG)
function dung_lich_dang_nam(container) {
    const nam_hien_tai = thoi_gian_lich_hien_tai.getFullYear();
    let html = `<div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">`;
    const mang_ten_thang = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

    for (let t = 0; t < 12; t++) {
        const danh_sach_trong_thang = danh_sach_lich_bao_tri_he_thong.filter(item => {
            if (!item.ngay_iso) return false;
            const thong_tin_ngay = item.ngay_iso.split('-');
            return parseInt(thong_tin_ngay[0]) === nam_hien_tai && parseInt(thong_tin_ngay[1]) === (t + 1);
        });

        const cho_duyet = danh_sach_trong_thang.filter(item => item.trang_thai === 'Chờ duyệt').length;
        const dang_tien_hanh = danh_sach_trong_thang.filter(item => item.trang_thai === 'Đang tiến hành').length;
        const da_hoan_thanh = danh_sach_trong_thang.filter(item => item.trang_thai === 'Đã hoàn thành').length;

        const check_thuc_te = new Date();
        const la_thang_nay = t === check_thuc_te.getMonth() && nam_hien_tai === check_thuc_te.getFullYear();
        const lop_vo_boc = la_thang_nay ? 'border-2 border-blue-500 shadow-md ring-2 ring-blue-500/10' : 'border border-gray-100 dark:border-slate-800';

        html += `
            <div class="bg-gray-50/50 dark:bg-slate-900/40 p-3 rounded-2xl ${lop_vo_boc} flex flex-col justify-between min-h-[165px]">
                <div>
                    <div class="flex justify-between items-center border-b dark:border-slate-800/80 pb-2 mb-2">
                        <span class="text-xs font-black ${la_thang_nay ? 'text-blue-600 dark:text-blue-400' : 'text-gray-900 dark:text-white'} uppercase">${mang_ten_thang[t]}</span>
                        <span class="text-[9px] bg-gray-200 dark:bg-slate-800 px-1.5 py-0.5 rounded font-black text-gray-500 dark:text-slate-400">${danh_sach_trong_thang.length} việc</span>
                    </div>
                    <div class="space-y-1 overflow-y-auto max-h-[72px] pr-0.5 mb-2">
        `;

        if (danh_sach_trong_thang.length === 0) {
            html += `<p class="text-[10px] text-gray-400 dark:text-slate-600 italic text-center pt-3">Không có lịch trình</p>`;
        } else {
            danh_sach_trong_thang.slice(0, 2).forEach(ev => {
                const ngay_nho = ev.ngay_iso.split('-')[2];
                let mau_cham_tron = ev.loai === 'Sửa chữa' ? 'text-red-500' : (ev.trang_thai === 'Đã hoàn thành' ? 'text-emerald-500' : 'text-amber-500');
                html += `<div class="text-[9px] text-gray-600 dark:text-slate-400 font-semibold truncate"><span class="${mau_cham_tron} mr-0.5">●</span><span class="font-extrabold text-blue-500 mr-0.5">${ngay_nho}:</span>${ev.ten_thiet_bi}</div>`;
            });
            if (danh_sach_trong_thang.length > 2) {
                html += `<p class="text-[8px] text-gray-400 font-extrabold text-right mt-0.5">+${danh_sach_trong_thang.length - 2} việc khác...</p>`;
            }
        }

        html += `
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-0.5 pt-2 border-t border-gray-100 dark:border-slate-800/60 text-center text-[8px] font-bold tracking-tight">
                    <div class="text-gray-400">Chờ: <span class="font-black text-gray-700 dark:text-slate-300">${cho_duyet}</span></div>
                    <div class="text-amber-500">Chạy: <span class="font-black text-amber-600 dark:text-amber-400">${dang_tien_hanh}</span></div>
                    <div class="text-emerald-500">Xong: <span class="font-black text-emerald-600 dark:text-emerald-400">${da_hoan_thanh}</span></div>
                </div>
            </div>`;
    }
    html += `</div>`;
    container.innerHTML = html;
}

// THUẬT TOÁN ĐIỀU PHỐI CHẾ ĐỘ XEM THÁNG (MONTH VIEW - ĐỔ KẾ HOẠCH VÀO TRONG Ô NGÀY)
function dung_lich_dang_thang(container) {
    const nam = thoi_gian_lich_hien_tai.getFullYear();
    const thang = thoi_gian_lich_hien_tai.getMonth();

    const ngay_dau_tien = new Date(nam, thang, 1);
    const ngay_cuoi_cung = new Date(nam, thang + 1, 0);

    let chi_so_dau_tuan = ngay_dau_tien.getDay() === 0 ? 6 : ngay_dau_tien.getDay() - 1;
    const tong_so_ngay = ngay_cuoi_cung.getDate();

    let html = `
        <div class="grid grid-cols-7 border-t border-l border-gray-100 dark:border-slate-700 text-center text-[10px] font-bold text-gray-400 bg-gray-50/50 dark:bg-slate-800/50">
            <div class="p-2 border-r border-b dark:border-slate-700">Thứ 2</div>
            <div class="p-2 border-r border-b dark:border-slate-700">Thứ 3</div>
            <div class="p-2 border-r border-b dark:border-slate-700">Thứ 4</div>
            <div class="p-2 border-r border-b dark:border-slate-700">Thứ 5</div>
            <div class="p-2 border-r border-b dark:border-slate-700">Thứ 6</div>
            <div class="p-2 border-r border-b dark:border-slate-700">Thứ 7</div>
            <div class="p-2 border-r border-b dark:border-slate-700">Chủ nhật</div>
        </div>
        <div class="grid grid-cols-7 border-l border-gray-100 dark:border-slate-700">
    `;

    for (let i = 0; i < chi_so_dau_tuan; i++) {
        html += `<div class="h-20 p-1 border-r border-b bg-gray-50/40 dark:bg-slate-800/10 dark:border-slate-700"></div>`;
    }

    for (let ngay = 1; ngay <= tong_so_ngay; ngay++) {
        const chuoi_thang = String(thang + 1).padStart(2, '0');
        const chuoi_ngay = String(ngay).padStart(2, '0');
        const dinh_dang_ngay_iso = `${nam}-${chuoi_thang}-${chuoi_ngay}`;

        const danh_sach_trong_ngay = danh_sach_lich_bao_tri_he_thong.filter(item => item.ngay_iso === dinh_dang_ngay_iso);

        const check_hom_nay = new Date();
        const la_hom_nay = ngay === check_hom_nay.getDate() && thang === check_hom_nay.getMonth() && nam === check_hom_nay.getFullYear();
        const lop_nen_ngay = la_hom_nay ? 'bg-blue-500/10 border-blue-500/40' : 'bg-white dark:bg-slate-800';

        html += `
            <div class="h-20 p-1.5 border-r border-b dark:border-slate-700 ${lop_nen_ngay} flex flex-col justify-between overflow-hidden">
                <span class="text-[10px] font-bold ${la_hom_nay ? 'text-blue-600 dark:text-blue-400 bg-blue-500/20 px-1.5 py-0.5 rounded-full' : 'text-gray-900 dark:text-gray-200'}">${ngay}</span>
                <div class="mt-0.5 space-y-0.5 flex-grow overflow-y-auto pr-0.5">
        `;

        danh_sach_trong_ngay.forEach(ev => {
            let mau_the = ev.loai === 'Sửa chữa'
                ? 'bg-red-500/10 text-red-600 border-red-500/20'
                : (ev.trang_thai === 'Đã hoàn thành' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-amber-500/10 text-amber-600 border-amber-500/20');

            html += `<div class="${mau_the} border p-0.5 rounded text-[8px] font-bold truncate" title="[${ev.loai}] ${ev.ten_thiet_bi}: ${ev.noi_dung}">● ${ev.ten_thiet_bi}</div>`;
        });

        html += `</div></div>`;
    }

    let tong_o_luoi = chi_so_dau_tuan + tong_so_ngay;
    let o_bo_sung = tong_o_luoi % 7 === 0 ? 0 : 7 - (tong_o_luoi % 7);
    for (let i = 0; i < o_bo_sung; i++) {
        html += `<div class="h-20 p-1 border-r border-b bg-gray-50/40 dark:bg-slate-800/10 dark:border-slate-700"></div>`;
    }

    html += `</div>`;
    container.innerHTML = html;
}

// THUẬT TOÁN ĐIỀU PHỐI CHẾ ĐỘ XEM TUẦN (WEEK VIEW - 7 CỘT DỌC ĐỨNG)
function dung_lich_dang_tuan(container) {
    const ngay_dau_tuan = lay_ngay_dau_tien_cua_tuan(thoi_gian_lich_hien_tai);
    let html = `<div class="grid grid-cols-7 gap-2">`;

    for (let i = 0; i < 7; i++) {
        const ngay_vong_lap = new Date(ngay_dau_tuan);
        ngay_vong_lap.setDate(ngay_dau_tuan.getDate() + i);

        const d = ngay_vong_lap.getDate();
        const m = String(ngay_vong_lap.getMonth() + 1).padStart(2, '0');
        const y = ngay_vong_lap.getFullYear();
        const dinh_dang_ngay_iso = `${y}-${m}-${String(d).padStart(2, '0')}`;

        const danh_sach_trong_ngay = danh_sach_lich_bao_tri_he_thong.filter(item => item.ngay_iso === dinh_dang_ngay_iso);
        const mang_nhan_thu = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

        html += `
            <div class="bg-gray-50 dark:bg-slate-900/50 border dark:border-slate-800 rounded-xl p-2 min-h-[220px] flex flex-col">
                <div class="text-center border-b dark:border-slate-800 pb-1.5 mb-1.5">
                    <p class="text-[9px] font-bold text-gray-400 uppercase">${mang_nhan_thu[i]}</p>
                    <p class="text-xs font-black text-gray-900 dark:text-white mt-0.5">${d}/${m}</p>
                </div>
                <div class="space-y-1 flex-1 overflow-y-auto">
        `;

        if(danh_sach_trong_ngay.length === 0) {
            html += `<p class="text-[9px] text-gray-400 dark:text-slate-600 text-center italic mt-4">Trống</p>`;
        }

        danh_sach_trong_ngay.forEach(ev => {
            let m_border = ev.loai === 'Sửa chữa' ? 'border-red-500 text-red-600 bg-red-500/5' : (ev.trang_thai === 'Đã hoàn thành' ? 'border-emerald-500 text-emerald-600 bg-emerald-500/5' : 'border-amber-500 text-amber-600 bg-amber-500/5');
            html += `
                <div class="p-1.5 border-l-2 ${m_border} bg-white dark:bg-slate-800 rounded-r-md text-[9px] truncate">
                    <p class="font-extrabold truncate text-gray-900 dark:text-white">[${ev.loai}] ${ev.ten_thiet_bi}</p>
                </div>`;
        });
        html += `</div></div>`;
    }
    html += `</div>`;
    container.innerHTML = html;
}

// THUẬT TOÁN ĐIỀU PHỐI CHẾ ĐỘ XEM NGÀY (DAY VIEW - CHI TIẾT THEO DÒNG KHỐI)
function dung_lich_dang_ngay(container) {
    const y = thoi_gian_lich_hien_tai.getFullYear();
    const m = String(thoi_gian_lich_hien_tai.getMonth() + 1).padStart(2, '0');
    const d = String(thoi_gian_lich_hien_tai.getDate()).padStart(2, '0');
    const dinh_dang_ngay_iso = `${y}-${m}-${d}`;

    const danh_sach_trong_ngay = danh_sach_lich_bao_tri_he_thong.filter(item => item.ngay_iso === dinh_dang_ngay_iso);
    let html = `<div class="max-w-2xl mx-auto space-y-2">`;

    if (danh_sach_trong_ngay.length === 0) {
        html += `
            <div class="text-center py-8 bg-gray-50 dark:bg-slate-900/30 rounded-2xl border border-dashed dark:border-slate-800">
                <p class="text-xs text-gray-400 font-bold">Không có lịch trình bảo trì y tế nào cho ngày này.</p>
            </div>`;
    } else {
        danh_sach_trong_ngay.forEach(ev => {
            let m_border = ev.loai === 'Sửa chữa' ? 'border-red-500 bg-red-500/5' : (ev.trang_thai === 'Đã hoàn thành' ? 'border-emerald-500 bg-emerald-500/5' : 'border-amber-500 bg-amber-500/5');
            let m_text = ev.loai === 'Sửa chữa' ? 'text-red-500' : (ev.trang_thai === 'Đã hoàn thành' ? 'text-emerald-500' : 'text-amber-500');
            html += `
                <div class="p-3 border-l-4 ${m_border} bg-gray-50 dark:bg-slate-900 rounded-r-xl flex justify-between items-center text-xs font-semibold">
                    <div>
                        <h4 class="text-xs font-black text-gray-900 dark:text-white">${ev.ten_thiet_bi} (${ev.loai})</h4>
                        <p class="text-[10px] text-gray-400 font-medium">Nội dung: ${ev.noi_dung}</p>
                    </div>
                    <span class="${m_text} font-bold text-[10px] shrink-0 ml-4">● ${ev.trang_thai}</span>
                </div>`;
        });
    }
    html += `</div>`;
    container.innerHTML = html;
}

// Hàm render bảng tổng hợp gộp chung (Đã bổ sung cột nút icon Sửa/Xóa động)
function nap_bang_danh_sach_phu_hom_nay() {
    const tbody = document.getElementById('bang-calendar-tong-hop-body');
    if (!tbody) return;

    if (danh_sach_lich_bao_tri_he_thong.length === 0) {
        tbody.innerHTML = `<tr><td colspan='5' class='p-3 text-center text-gray-400 italic'>Không có lịch trình bảo trì hay sửa chữa nào trong hệ thống.</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    danh_sach_lich_bao_tri_he_thong.forEach(item => {
        let statusClass = item.trang_thai === 'Đã hoàn thành' ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600' : (item.trang_thai === 'Đang tiến hành' ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600' : 'bg-red-50 dark:bg-red-500/10 text-red-500');

        let typeBadge = item.loai === 'Sửa chữa'
            ? `<span class="ml-2 bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-[9px] font-extrabold px-1.5 py-0.5 rounded"><i class="fa-solid fa-screwdriver-wrench mr-0.5"></i>Sửa chữa</span>`
            : `<span class="ml-2 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 text-[9px] font-extrabold px-1.5 py-0.5 rounded"><i class="fa-solid fa-clock-history mr-0.5"></i>Bảo trì định kỳ</span>`;

        tbody.innerHTML += `
            <tr class="hover:bg-gray-50/50 dark:hover:bg-slate-800/40 transition-colors text-xs">
                <td class="p-3">
                    <p class="font-bold text-gray-900 dark:text-white flex items-center">${item.ten_thiet_bi} ${typeBadge}</p>
                    <p class="text-[10px] text-gray-400 mt-0.5">Kế hoạch ngày: <span class="text-blue-500 font-semibold">${item.ngay}</span> • Nội dung: ${item.noi_dung}</p>
                </td>
                <td class="p-3 text-gray-600 dark:text-gray-300">${item.ten_khoa || 'Chưa phân khoa'}</td>
                <td class="p-3 text-gray-600 dark:text-gray-300">${item.ky_thuat_vien}</td>
                <td class="p-3"><span class="${statusClass} px-2.5 py-0.5 rounded-md font-bold text-[10px]">● ${item.trang_thai}</span></td>
                <td class="p-3 text-right pr-6 space-x-2 shrink-0 whitespace-nowrap">
                    <button onclick="mo_modal_sua_ke_hoach(${item.id}, '${item.loai}')" class="text-gray-400 hover:text-amber-500 transition cursor-pointer text-xs" title="Chỉnh sửa tác vụ">
                        <i class="fa-regular fa-pen-to-square"></i>
                    </button>
                    <button onclick="xu_ly_xoa_ke_hoach(${item.id}, '${item.loai}')" class="text-gray-400 hover:text-red-500 transition cursor-pointer text-xs" title="Xóa bỏ kế hoạch">
                        <i class="fa-regular fa-trash-can"></i>
                    </button>
                </td>
            </tr>`;
    });
}

// -------------------------------------------------------------------------
// BỘ HÀM ĐIỀU PHỐI ĐÓNG MỞ VÀ XỬ LÝ LƯU/XÓA API TRÊN BIỂU MẪU CALENDAR ĐỘNG
// -------------------------------------------------------------------------
async function mo_modal_them_ke_hoach() {
    document.getElementById('modal-ke-hoach-title').innerText = "Lập kế hoạch tác vụ mới";
    document.getElementById('kh-mode').value = "them";
    document.getElementById('kh-id').value = "";

    const form = document.getElementById('form-ke-hoach-calendar');
    if (form) form.reset();

    document.getElementById('kh-loai').disabled = false;
    document.getElementById('modal-ke-hoach-calendar').classList.remove('hidden');

    await tai_danh_sach_thiet_bi_vao_select();
    doi_loai_ke_hoach_form();
}

function dong_modal_ke_hoach() {
    document.getElementById('modal-ke-hoach-calendar').classList.add('hidden');
    document.getElementById('form-ke-hoach-calendar').reset();
}

function doi_loai_ke_hoach_form() {
    const loai = document.getElementById('kh-loai').value;
    if (loai === 'Bảo trì') {
        document.getElementById('kh-vung-trang-thai').classList.remove('hidden');
        document.getElementById('kh-vung-chi-phi').classList.add('hidden');
    } else {
        document.getElementById('kh-vung-trang-thai').classList.add('hidden');
        document.getElementById('kh-vung-chi-phi').classList.remove('hidden');
    }
}

async function mo_modal_sua_ke_hoach(id, loai) {
    try {
        const endpoint = loai === 'Sửa chữa'
            ? `http://localhost:3000/api/thietbi/nhat-ky-sua-chua/don-le/${id}`
            : `http://localhost:3000/api/thietbi/lich-bao-tri/don-le/${id}`;

        document.getElementById('modal-ke-hoach-calendar').classList.remove('hidden');

        const res = await fetch(endpoint);
        if (!res.ok) throw new Error("Không lấy được dữ liệu chi tiết tác vụ.");
        const data = await res.json();

        document.getElementById('modal-ke-hoach-title').innerText = `Chỉnh sửa tác vụ ${loai}`;
        document.getElementById('kh-mode').value = "sua";
        document.getElementById('kh-id').value = id;
        document.getElementById('kh-loai').value = loai;
        document.getElementById('kh-loai').disabled = true;

        await tai_danh_sach_thiet_bi_vao_select(data.ma_thiet_bi);

        document.getElementById('kh-ngay').value = data.ngay;
        document.getElementById('kh-ktv').value = data.ky_thuat_vien;

        if (loai === 'Sửa chữa') {
            document.getElementById('kh-noi-dung').value = data.noi_dung_sua;
            document.getElementById('kh-chi-phi').value = data.chi_phi || 0;
        } else {
            document.getElementById('kh-noi-dung').value = data.noi_dung_bao_tri;
            document.getElementById('kh-trang-thai').value = data.trang_thai;
        }

        doi_loai_ke_hoach_form();
    } catch (e) {
        console.error(e);
        alert("Có lỗi xảy ra khi nạp thông tin sửa đổi tác vụ.");
    }
}

async function xu_ly_luu_ke_hoach(event) {
    event.preventDefault();
    const mode = document.getElementById('kh-mode').value;
    const id = document.getElementById('kh-id').value;
    const loai = document.getElementById('kh-loai').value;

    let bodyData = {
        ma_thiet_bi: document.getElementById('kh-ma-tb').value,
        ky_thuat_vien: document.getElementById('kh-ktv').value
    };

    let url = 'http://localhost:3000/api/thietbi/';

    if (loai === 'Sửa chữa') {
        url += mode === 'them' ? 'nhat-ky-sua-chua/them' : `nhat-ky-sua-chua/sua/${id}`;
        bodyData.ngay_sua_chua = document.getElementById('kh-ngay').value;
        bodyData.noi_dung_sua = document.getElementById('kh-noi-dung').value;
        bodyData.chi_phi = parseFloat(document.getElementById('kh-chi-phi').value) || 0;
    } else {
        url += mode === 'them' ? 'lich-bao-tri/them' : `lich-bao-tri/sua/${id}`;
        bodyData.ngay_bao_tri = document.getElementById('kh-ngay').value;
        bodyData.noi_dung_bao_tri = document.getElementById('kh-noi-dung').value;
        bodyData.trang_thai = document.getElementById('kh-trang-thai').value;
    }

    try {
        const res = await fetch(url, {
            method: mode === 'them' ? 'POST' : 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyData)
        });

        if (res.ok) {
            alert(mode === 'them' ? "Đã lập kế hoạch mới thành công!" : "Cập nhật thay đổi kế hoạch thành công!");
            dong_modal_ke_hoach();
            dong_bo_du_lieu_calendar_tong_hop();
        } else {
            const errText = await res.text();
            alert("Lưu thất bại: " + errText);
        }
    } catch (e) {
        alert("Mất kết nối mạng tới máy chủ API.");
    }
}

async function xu_ly_xoa_ke_hoach(id, loai) {
    const xac_nhan = confirm(`Xác nhận xóa tác vụ [${loai}] này khỏi hệ thống? Dữ liệu trên lưới ô lịch Calendar tương ứng sẽ bị gỡ bỏ.`);
    if (!xac_nhan) return;

    const endpoint = loai === 'Sửa chữa'
        ? `http://localhost:3000/api/thietbi/nhat-ky-sua-chua/xoa/${id}`
        : `http://localhost:3000/api/thietbi/lich-bao-tri/xoa/${id}`;

    try {
        const res = await fetch(endpoint, { method: 'DELETE' });
        if (res.ok) {
            alert("Đã gỡ bỏ tác vụ khỏi cơ sở dữ liệu vĩnh viễn!");
            dong_bo_du_lieu_calendar_tong_hop();
        } else {
            alert("Gặp lỗi khi xóa bản ghi.");
        }
    } catch (e) {
        alert("Lỗi kết nối máy chủ API.");
    }
}

// CÁC HÀM TIỆN ÍCH ĐIỀU HƯỚNG VÀ XỬ LÝ LỊCH (NAVIGATORS)
function chuyen_che_do_xem_lich(viewMode) {
    che_do_xem_lich = viewMode;
    const views = ['year', 'month', 'week', 'day'];
    views.forEach(v => {
        const btn = document.getElementById(`btn-view-${v}`);
        if (!btn) return;
        if(v === viewMode) {
            btn.className = "px-3 py-1 bg-white dark:bg-slate-700 shadow-sm rounded-md text-gray-800 dark:text-white transition cursor-pointer";
        } else {
            btn.className = "px-3 py-1 text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:hover:text-white transition cursor-pointer";
        }
    });
    dung_giao_dien_calendar_dong();
}

function dieu_huong_lich(huong) {
    if (che_do_xem_lich === 'year') {
        thoi_gian_lich_hien_tai.setFullYear(thoi_gian_lich_hien_tai.getFullYear() + huong);
    } else if (che_do_xem_lich === 'month') {
        thoi_gian_lich_hien_tai.setMonth(thoi_gian_lich_hien_tai.getMonth() + huong);
    } else if (che_do_xem_lich === 'week') {
        thoi_gian_lich_hien_tai.setDate(thoi_gian_lich_hien_tai.getDate() + (huong * 7));
    } else if (che_do_xem_lich === 'day') {
        thoi_gian_lich_hien_tai.setDate(thoi_gian_lich_hien_tai.getDate() + huong);
    }
    dung_giao_dien_calendar_dong();
}

function ve_ngay_hom_nay() {
    thoi_gian_lich_hien_tai = new Date();
    dung_giao_dien_calendar_dong();
}

function lay_ngay_dau_tien_cua_tuan(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
}

function lay_thong_tin_chuoi_tuan(date) {
    const monday = lay_ngay_dau_tien_cua_tuan(date);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return `Tuần: ${monday.getDate()}/${monday.getMonth()+1} - ${sunday.getDate()}/${sunday.getMonth()+1}`;
}

async function tai_danh_sach_thiet_bi_vao_select(selectedId = '') {
    const selectBox = document.getElementById('kh-ma-tb');
    if (!selectBox) return;

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/danh-sach?khoa=all&trangThai=all&hanKiemDinh=all&limit=1000');
        if (!res.ok) throw new Error(`Lỗi backend: ${res.status}`);

        const devices = await res.json();
        if (!devices || devices.length === 0) {
            selectBox.innerHTML = '<option value="">⚠️ Cơ sở dữ liệu thiết bị đang trống</option>';
            return;
        }

        selectBox.innerHTML = '<option value="">-- Chọn thiết bị y tế xử lý --</option>';
        devices.forEach(tb => {
            const isSelected = tb.ma_thiet_bi === selectedId ? 'selected' : '';
            selectBox.innerHTML += `<option value="${tb.ma_thiet_bi}" ${isSelected}>[${tb.ma_thiet_bi}] - ${tb.ten_thiet_bi}</option>`;
        });
    } catch (e) {
        selectBox.innerHTML = '<option value="">❌ Lỗi: Không thể kết nối tới API Backend</option>';
    }
}

// =========================================================================
// MÔ-ĐUN LOGIC XỬ LÝ KHỐI BÁO CÁO KINH TẾ TÀI SẢN CHO BAN GIÁM ĐỐC
// =========================================================================
function dong_bao_cao_cho_sep() {
    document.getElementById('modal-bao-cao-cho-sep').classList.add('hidden');
}

let danh_sach_bao_cao_cho_sep = [];

// TRONG FILE: js/thietbi.js

// HÀM: MỞ BÁO CÁO VÀ HIỂN THỊ DỮ LIỆU LIÊN THÔNG CHO BGĐ (ĐÃ NÂNG CẤP LOGIC KHUYẾN NGHỊ)
async function mo_bao_cao_tai_chinh_cho_sep() {
    const tbody = document.getElementById('bang-bao-cao-cho-sep-body');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-gray-400 font-bold italic animate-pulse">🔄 Đang chạy thuật toán phân tích...</td></tr>`;
    document.getElementById('modal-bao-cao-cho-sep').classList.remove('hidden');

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/bao-cao/tai-san-kem-hieu-qua');
        if (!res.ok) throw new Error("Không thể kết nối máy chủ API.");

        danh_sach_bao_cao_cho_sep = await res.json();
        tbody.innerHTML = '';

        if (danh_sach_bao_cao_cho_sep.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-gray-400 italic">Hệ thống chưa ghi nhận phát sinh chi phí sửa chữa/bảo trì nào.</td></tr>`;
            return;
        }

        danh_sach_bao_cao_cho_sep.forEach(item => {
            const nguyen_gia = parseFloat(item.gia_tri_mua || 0);
            const tien_sua = parseFloat(item.tong_tien_sua || 0);
            const ty_le = parseFloat(item.ty_le_hao_phi || 0);
            const so_lan = parseInt(item.so_lan_hong || 0);

            // Cờ đánh dấu dòng bị lỗ vốn (Tiền sửa lớn hơn tiền mua)
            const la_thiet_bi_lo_von = tien_sua >= nguyen_gia && nguyen_gia > 0;

            // -----------------------------------------------------------
            // LOGIC 4 CẤP ĐỘ KHUYẾN NGHỊ ĐIỀU HÀNH
            // -----------------------------------------------------------
            let lop_mau_ty_le = '';
            let nhan_khuyen_nghi = '';

            if (ty_le >= 75) {
                // Mức 4: >= 75% -> Thanh lý
                lop_mau_ty_le = 'text-red-600 bg-red-50 border border-red-200 dark:bg-red-500/10 dark:border-red-500/20 font-black animate-pulse';
                nhan_khuyen_nghi = `<span class="bg-red-500 text-white px-2 py-0.5 rounded font-black text-[10px] shadow-sm"><i class="fa-solid fa-triangle-exclamation mr-0.5"></i> Đề xuất thanh lý</span>`;
            }
            else if (ty_le >= 40) {
                // Mức 3: 40% - 74.9% -> Theo dõi sát
                lop_mau_ty_le = 'text-amber-600 bg-amber-50 border border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/20 font-bold';
                nhan_khuyen_nghi = `<span class="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 px-2 py-0.5 rounded font-black text-[10px]"><i class="fa-solid fa-magnifying-glass-chart mr-0.5"></i> Theo dõi sát</span>`;
            }
            else if (ty_le >= 20) {
                // Mức 2: 20% - 39.9% -> Lưu ý chi phí
                lop_mau_ty_le = 'text-blue-600 bg-blue-50 border border-blue-200 dark:bg-blue-500/10 dark:border-blue-500/20 font-bold';
                nhan_khuyen_nghi = `<span class="bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 px-2 py-0.5 rounded font-black text-[10px]"><i class="fa-solid fa-coins mr-0.5"></i> Lưu ý chi phí</span>`;
            }
            else {
                // Mức 1: < 20% -> Sử dụng tốt
                lop_mau_ty_le = 'text-emerald-600 bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/20 font-bold';
                nhan_khuyen_nghi = `<span class="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 px-2 py-0.5 rounded font-black text-[10px]"><i class="fa-solid fa-check-circle mr-0.5"></i> Sử dụng tốt</span>`;
            }

            // Đổi màu nền cho dòng thiết bị vi phạm (Lỗ vốn)
            let lop_nen_dong = la_thiet_bi_lo_von
                ? 'bg-red-50/50 dark:bg-red-950/10 hover:bg-red-100/60 dark:hover:bg-red-950/20 transition-colors'
                : 'hover:bg-gray-50/50 dark:hover:bg-slate-800/40 transition-colors';

            tbody.innerHTML += `
                <tr class="${lop_nen_dong} text-xs border-b border-gray-100 dark:border-slate-800">
                    <td class="p-3">
                        <p class="font-black ${la_thiet_bi_lo_von ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}">${item.ten_thiet_bi}</p>
                        <p class="text-[10px] text-gray-400 mt-0.5">Mã số: <span class="font-bold text-blue-500">${item.ma_thiet_bi}</span> • Khoa phòng: ${item.ten_khoa || 'Chưa rõ'}</p>
                    </td>
                    <td class="p-3 text-center font-black text-gray-800 dark:text-slate-200">${so_lan} lần</td>
                    <td class="p-3 text-right font-bold text-gray-500">${nguyen_gia.toLocaleString('vi-VN')} đ</td>
                    <td class="p-3 text-right font-black ${la_thiet_bi_lo_von ? 'text-red-500 text-sm' : 'text-gray-900 dark:text-white'}">${tien_sua.toLocaleString('vi-VN')} đ</td>
                    <td class="p-3 text-center">
                        <span class="${lop_mau_ty_le} px-2 py-0.5 rounded font-black text-[10px]">${ty_le}%</span>
                    </td>
                    <td class="p-3 text-center shrink-0 whitespace-nowrap">${nhan_khuyen_nghi}</td>
                </tr>`;
        });
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-red-500 font-bold">❌ Lỗi: Không thể kết nối tới API báo cáo tổng hợp.</td></tr>`;
    }
}

// THUẬT TOÁN XUẤT FILE EXCEL (.CSV) BAN ĐẦU GỐC CỦA BẠN
function xuat_file_excel_bao_cao() {
    alert("Hệ thống đã nhận lệnh xuất dữ liệu CSV!");
    try {
        const body_bang = document.getElementById('bang-bao-cao-cho-sep-body');
        if (!body_bang || body_bang.rows.length === 0) return;

        let chuoi_csv_chuan = "\uFEFF";
        chuoi_csv_chuan += "Mã thiết bị,Tên thiết bị,Khoa phòng quản lý,Số lần bảo dưỡng sửa chữa,Nguyên giá mua vào (VND),Tổng chi phí sửa cộng dồn (VND),Tỷ lệ hao phí tài chính,Khuyến nghị điều hành\n";

        const danh_sach_dong = body_bang.querySelectorAll('tr');
        // Chỉ xuất 20 thiết bị đầu tiên để file excel gọn nhẹ, tránh quá tải
        Array.from(danh_sach_dong).slice(0, 20).forEach((dong) => {
            const danh_sach_o = dong.querySelectorAll('td');
            if (danh_sach_o.length >= 6) {
                const o_dau_tien = danh_sach_o[0];
                const the_p_ten = o_dau_tien.querySelector('p.font-black');
                const ten_thiet_bi = the_p_ten ? the_p_ten.innerText.trim().replace(/"/g, '""') : '';

                const chuoi_van_ban_phu = o_dau_tien.innerText.replace(the_p_ten ? the_p_ten.innerText : '', '').trim();
                let ma_thiet_bi = '—';
                let khoa_phong = '—';

                if (chuoi_van_ban_phu.includes('Mã số:')) {
                    const tim_ma = chuoi_van_ban_phu.match(/Mã số:\s*([^\s•]+)/);
                    if (tim_ma) ma_thiet_bi = tim_ma[1];
                }
                if (chuoi_van_ban_phu.includes('Khoa phòng:')) {
                    const cat_chuoi = chuoi_van_ban_phu.split('Khoa phòng:');
                    if (cat_chuoi.length > 1) khoa_phong = cat_chuoi[1].trim();
                }

                const so_lan_sua = danh_sach_o[1].innerText.trim().replace(/[^0-9]/g, '');
                const nguyen_gia = danh_sach_o[2].innerText.trim().replace(/[^0-9]/g, '');
                const tong_tien_sua = danh_sach_o[3].innerText.trim().replace(/[^0-9]/g, '');
                const ty_le_hao_phi = danh_sach_o[4].innerText.trim().replace(/"/g, '""');
                const khuyen_nghi_dieu_hanh = danh_sach_o[5].innerText.trim().replace(/"/g, '""');

                chuoi_csv_chuan += `"${ma_thiet_bi}","${ten_thiet_bi}","${khoa_phong}",${so_lan_sua || 0},${nguyen_gia || 0},${tong_tien_sua || 0},"${ty_le_hao_phi}","${khuyen_nghi_dieu_hanh}"\n`;
            }
        });

        const khoi_blob = new Blob([chuoi_csv_chuan], { type: 'text/csv;charset=utf-8;' });
        const duong_dan_tai_ve_ao = URL.createObjectURL(khoi_blob);

        const the_anchor_kich_hoat = document.createElement("a");
        const chuoi_ngay_thang = new Date().toISOString().split('T')[0];

        the_anchor_kich_hoat.href = duong_dan_tai_ve_ao;
        the_anchor_kich_hoat.download = `Bao_cao_hieu_qua_kinh_te_thiet_bi_${chuoi_ngay_thang}.csv`;

        document.body.appendChild(the_anchor_kich_hoat);
        the_anchor_kich_hoat.click();
        document.body.removeChild(the_anchor_kich_hoat);
        URL.revokeObjectURL(duong_dan_tai_ve_ao);
    } catch (loi_he_thong) {
        alert("Lỗi: " + loi_he_thong.message);
    }
}

// Hàm nạp các bộ lọc động từ Database PostgreSQL lên giao diện
async function tai_tat_ca_bo_loc_dong_thietbi() {
    try {
        const [resKhoa, resTrangThai, resHang] = await Promise.all([
            fetch('http://localhost:3000/api/khoa-phong/danh-sach'),
            fetch('http://localhost:3000/api/thietbi/danh-sach-trang-thai'),
            fetch('http://localhost:3000/api/thietbi/danh-sach-hang')
        ]);

        if (resKhoa.ok) {
            const khoaData = await resKhoa.json();
            const selectKhoa = document.getElementById('select-khoa-phong');
            if (selectKhoa) {
                selectKhoa.innerHTML = '<option value="all">Tất cả khoa/phòng</option>';
                khoaData.forEach(k => {
                    selectKhoa.innerHTML += `<option value="${k.ma_khoa}">${k.ten_khoa}</option>`;
                });
            }
        }

        if (resTrangThai.ok) {
            const statusData = await resTrangThai.json();
            const selectStatus = document.getElementById('select-trang-thai');
            if (selectStatus) {
                selectStatus.innerHTML = '<option value="all">Tất cả trạng thái</option>';
                statusData.forEach(s => {
                    selectStatus.innerHTML += `<option value="${s.trang_thai}">${s.trang_thai}</option>`;
                });
            }
        }

        if (resHang.ok) {
            const hangData = await resHang.json();
            const selectHang = document.getElementById('select-hang-san-xuat');
            if (selectHang) {
                selectHang.innerHTML = '<option value="all">Tất cả hãng</option>';
                hangData.forEach(h => {
                    selectHang.innerHTML += `<option value="${h.hang_san_xuat}">${h.hang_san_xuat}</option>`;
                });
            }
        }
    } catch (err) {
        console.error("❌ Lỗi nạp bộ lọc thiết bị:", err);
    }
}

// =========================================================================
// LUỒNG XỬ LÝ MỚI: TỰ ĐỘNG ĐỒNG BỘ DANH MỤC VÀ MỞ FORM (KHÔNG XUNG ĐỘT)
// =========================================================================

// Hàm 1: Âm thầm gọi API để lấy danh sách khoa từ Postgres và đổ vào Form
async function he_thong_nap_khoa_phong_vao_form_v2() {
    const selectKhoa = document.getElementById('add-ma-khoa');
    if (!selectKhoa) return;

    try {
        // Gọi API độc lập đã tạo ở Backend
        const res = await fetch('http://localhost:3000/api/thietbi/danh-muc-khoa');
        if (!res.ok) throw new Error("Mất kết nối đến API danh mục khoa");

        const danh_sach_khoa = await res.json();

        // Đặt lại tùy chọn hướng dẫn mặc định
        selectKhoa.innerHTML = '<option value="">-- Chọn khoa/phòng bàn giao (*) --</option>';

        // Duyệt qua dữ liệu thực tế từ bảng public.khoa_phong để render động
        danh_sach_khoa.forEach(k => {
            selectKhoa.innerHTML += `<option value="${k.ma_khoa}">${k.ten_khoa}</option>`;
        });

    } catch (err) {
        console.error("Sự cố khi nạp danh mục khoa phòng vào form:", err);
        selectKhoa.innerHTML = '<option value="">-- Lỗi tải danh sách khoa --</option>';
    }
}

// Hàm 2: Hàm mở modal mới hoàn toàn - Tích hợp tự động nạp dữ liệu
function mo_modal_them_thiet_bi_v2() {
    he_thong_nap_khoa_phong_vao_form_v2();
    document.getElementById('khu-vuc-add-dong-con').innerHTML = ''; // Làm sạch dòng cũ
    // Tạo sẵn 2 dòng con trống làm gợi ý trực quan cho người dùng nhập
    them_dong_linh_kien_con('khu-vuc-add-dong-con');
    them_dong_linh_kien_con('khu-vuc-add-dong-con');

    const modalThem = document.getElementById('modal-them-thiet-bi');
    if (modalThem) modalThem.classList.remove('hidden');
}

// Hàm độc lập: Bật thông báo nhập nhanh và đồng bộ khoa mới lên Postgres
async function bat_thong_bao_them_khoa_nhanh() {
    const ten_khoa_moi = prompt("Nhập TÊN Khoa/Phòng mới (Ví dụ: Khoa Nhi):");
    if (!ten_khoa_moi || ten_khoa_moi.trim() === "") return;

    const ma_khoa_moi = prompt("Nhập MÃ Khoa/Phòng viết tắt (Ví dụ: nhi):");
    if (!ma_khoa_moi || ma_khoa_moi.trim() === "") return;

    try {
        // Gọi API POST lên Backend để lưu vào DB
        const res = await fetch('http://localhost:3000/api/thietbi/them-khoa-nhanh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_khoa: ma_khoa_moi.trim(),
                ten_khoa: ten_khoa_moi.trim()
            })
        });

        const ket_qua = await res.json();

        if (!res.ok) {
            alert(ket_qua.error || "Có lỗi xảy ra khi thêm khoa mới");
            return;
        }

        alert(`Thành công: Đã thêm "${ket_qua.data.ten_khoa}" vào cơ sở dữ liệu!`);

        // Sau khi thêm thành công, gọi lại hàm nạp dữ liệu v2 để dropdown cập nhật ngay lập tức
        if (typeof he_thong_nap_khoa_phong_vao_form_v2 === "function") {
            await he_thong_nap_khoa_phong_vao_form_v2();

            // Tự động chọn luôn khoa vừa mới thêm cho người dùng tiện nhập liệu
            const selectKhoa = document.getElementById('add-ma-khoa');
            if (selectKhoa) {
                selectKhoa.value = ma_khoa_moi.trim().toLowerCase();
            }
        }

    } catch (err) {
        console.error("Lỗi xử lý thêm khoa nhanh tại Frontend:", err);
        alert("Mất kết nối đến máy chủ, không thể thêm khoa phòng!");
    }
}

// =========================================================================
// HÀM MỚI TINH: TỰ ĐỘNG NẠP DỮ LIỆU VÀO THANH BỘ LỌC CHÍNH (KHÔNG XUNG ĐỘT)
// =========================================================================

// Hàm 1: Nạp dữ liệu động từ API v2 vào 3 ô của thanh bộ lọc chính
async function he_thong_nap_bo_loc_danh_sach_v2() {
    try {
        const res = await fetch('http://localhost:3000/api/thietbi/danh-muc-bo-loc-v2');
        if (!res.ok) throw new Error("Mất kết nối API danh mục v2");
        const du_lieu_kho = await res.json();

        // Nạp bộ lọc Khoa/Phòng
        const selectKhoaLoc = document.getElementById('select-khoa-phong');
        if (selectKhoaLoc) {
            selectKhoaLoc.innerHTML = '<option value="all">Tất cả khoa/phòng</option>';
            du_lieu_kho.khoa.forEach(k => {
                selectKhoaLoc.innerHTML += `<option value="${k.ma_khoa}">${k.ten_khoa}</option>`;
            });
        }

        // Nạp bộ lọc Trạng thái vận hành
        const selectTrangThaiLoc = document.getElementById('select-trang-thai-tb');
        if (selectTrangThaiLoc) {
            selectTrangThaiLoc.innerHTML = '<option value="all">Tất cả trạng thái</option>';
            du_lieu_kho.trangThai.forEach(tt => {
                const textHienThi = tt.charAt(0).toUpperCase() + tt.slice(1);
                selectTrangThaiLoc.innerHTML += `<option value="${tt}">${textHienThi}</option>`;
            });
        }

        // Bộ lọc "Phân loại thời hạn kiểm định" là tĩnh (4 option cố định trong
        // HTML) — không nạp động từ API nữa. Bộ lọc Hãng cũ đã được gỡ bỏ.
    } catch (err) {
        console.error("❌ Sự cố tải danh mục bộ lọc v2:", err);
    }
}

// Hàm 2: Đặt lại thanh bộ lọc v2 về 'all' mặc định
function dat_lai_bo_loc_v2() {
    trang_hien_tai_thiet_bi = 1; // 🔥 Ép về trang đầu
    if (document.getElementById('select-khoa-phong')) document.getElementById('select-khoa-phong').value = 'all';
    if (document.getElementById('select-trang-thai-tb')) document.getElementById('select-trang-thai-tb').value = 'all';
    if (document.getElementById('filter-han-kiem-dinh')) document.getElementById('filter-han-kiem-dinh').value = 'all';
    const oTimKiem = document.getElementById('input-tim-kiem-tb');
    if (oTimKiem) oTimKiem.value = '';
    dong_bo_danh_sach_thiet_bi();
}

// Hàm độc lập: Tải danh sách thiết bị lỗi/sắp bảo trì và hiển thị lên bảng điều phối
async function he_thong_tai_thiet_bi_can_sua() {
    const vungDanhSach = document.getElementById('danh-sach-thiet-bi-sua-chua');
    if (!vungDanhSach) return;

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/can-sua-chua');
        if (!res.ok) throw new Error("Mất kết nối API");
        const thiet_bi_loi = await res.json();

        vungDanhSach.innerHTML = '';

        if (thiet_bi_loi.length === 0) {
            vungDanhSach.innerHTML = `<p class="text-xs text-gray-500 dark:text-gray-400 italic text-center py-4">🎉 Hiện tại không có thiết bị nào bị lỗi hoặc cần bảo trì.</p>`;
            return;
        }

        thiet_bi_loi.forEach(tb => {
            const trangThaiThuong = tb.trang_thai.toLowerCase();

            // Nhãn trạng thái (Badge) đã được phân tách Sáng/Tối rõ ràng
            let mauNenBadge = 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400';
            if (['lỗi', 'hỏng', 'đang hỏng'].includes(trangThaiThuong)) {
                mauNenBadge = 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400';
            }

            const formatTrangThai = tb.trang_thai.charAt(0).toUpperCase() + tb.trang_thai.slice(1);

            // ĐÃ FIX: Chữ đen nền trắng (Sáng) - Chữ trắng nền xám đen (Tối)
            const khungThietBi = `
                <div onclick="nhan_vien_chon_thiet_bi_sua('${tb.ma_thiet_bi}')" 
                     class="flex items-center justify-between p-3 bg-white dark:bg-slate-800/40 hover:bg-gray-50 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700/50 rounded-xl cursor-pointer transition-all shadow-sm dark:shadow-none group">
                    <div class="space-y-1">
                        <p class="text-xs font-bold text-gray-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">${tb.ten_thiet_bi}</p>
                        <p class="text-[11px] font-mono text-gray-500 dark:text-gray-400">${tb.ma_thiet_bi} • Khoa: ${tb.ma_khoa || '—'}</p>
                    </div>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${mauNenBadge}">
                        ${formatTrangThai}
                    </span>
                </div>
            `;
            vungDanhSach.insertAdjacentHTML('beforeend', khungThietBi);
        });
    } catch (err) {
        console.error("Lỗi nạp danh sách thiết bị sửa chữa:", err);
        vungDanhSach.innerHTML = `<p class="text-xs text-red-600 dark:text-red-400 text-center py-4">Lỗi tải dữ liệu thiết bị.</p>`;
    }
}

// Hàm xử lý hành động khi nhân viên click chọn thiết bị để sửa
function nhan_vien_chon_thiet_bi_sua(maThietBi) {
    // Bạn có thể mở modal nhận việc, hoặc điền nhanh mã thiết bị vào form phiếu sửa chữa tại đây
    alert(`Bạn đã chọn xử lý thiết bị: ${maThietBi}. Hãy tiến hành lập phiếu sửa chữa!`);

    // Ví dụ: tự động điền vào form nếu có
    const inputMaTB = document.getElementById('phieu-ma-thiet-bi');
    if (inputMaTB) inputMaTB.value = maThietBi;
}

// Tự động kích hoạt tải danh sách khi mở trang
document.addEventListener('DOMContentLoaded', () => {
    he_thong_tai_thiet_bi_can_sua();
});


// =========================================================================
// LUỒNG XỬ LÝ MỚI: QUẢN LÝ THIẾT BỊ SỰ CỐ VÀ ĐIỀU PHỐI SỬA CHỮA (ĐỘC LẬP)
// =========================================================================

// Hàm 1: Gọi API tải danh sách các thiết bị Lỗi / Sắp bảo trì và vẽ lên giao diện
async function he_thong_tai_thiet_bi_can_sua() {
    const vungDanhSach = document.getElementById('danh-sach-thiet-bi-sua-chua');
    if (!vungDanhSach) return;

    try {
        // Gọi API lọc thiết bị sự cố từ Backend
        const res = await fetch('http://localhost:3000/api/thietbi/can-sua-chua');
        if (!res.ok) throw new Error("Mất kết nối đến API thiết bị sửa chữa");
        const thiet_bi_loi = await res.json();

        // Xóa thông báo trạng thái cũ
        vungDanhSach.innerHTML = '';

        // Nếu không có thiết bị nào lỗi, hiển thị thông báo chúc mừng
        if (thiet_bi_loi.length === 0) {
            vungDanhSach.innerHTML = `<p class="text-xs text-gray-400 italic text-center py-4">🎉 Hiện tại không có thiết bị nào bị lỗi hoặc cần bảo trì.</p>`;
            return;
        }

        // Duyệt qua từng thiết bị lỗi và render thành thẻ Card chuẩn Sáng/Tối
        thiet_bi_loi.forEach(tb => {
            const trangThaiThuong = tb.trang_thai ? tb.trang_thai.trim().toLowerCase() : '';

            let mauNenBadge = 'bg-amber-100 text-amber-700 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30';

            if (['lỗi', 'hỏng', 'đang hỏng'].includes(trangThaiThuong)) {
                mauNenBadge = 'bg-red-100 text-red-700 border border-red-300 dark:bg-red-500/20 dark:text-red-400 dark:border-red-500/30';
            }

            const formatTrangThai = tb.trang_thai ? (tb.trang_thai.charAt(0).toUpperCase() + tb.trang_thai.slice(1)) : 'Sự cố';

            const khungThietBi = `
                <div onclick="nhan_vien_chon_thiet_bi_sua('${tb.ma_thiet_bi}')" 
                     class="flex items-center justify-between p-3.5 bg-gray-50/90 hover:bg-gray-100 dark:bg-slate-800/40 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700/60 hover:border-blue-400 dark:hover:border-slate-600 rounded-xl cursor-pointer transition-all group shadow-sm">
                    <div class="space-y-1">
                        <p class="text-xs font-black text-gray-800 dark:text-gray-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">${tb.ten_thiet_bi}</p>
                        <p class="text-[11px] font-mono font-medium text-gray-500 dark:text-gray-400">${tb.ma_thiet_bi} • Khoa: ${tb.ma_khoa || '—'}</p>
                    </div>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold ${mauNenBadge}">
                        ${formatTrangThai}
                    </span>
                </div>
            `;
            vungDanhSach.insertAdjacentHTML('beforeend', khungThietBi);
        });
    } catch (err) {
        console.error("❌ Lỗi nạp danh sách thiết bị sửa chữa:", err);
        vungDanhSach.innerHTML = `<p class="text-xs text-red-400 text-center py-4">Lỗi tải dữ liệu thiết bị sự cố.</p>`;
    }
}

// Hàm 2: Chiếc cầu nối lưu mã thiết bị vào localStorage và chuyển hướng sang trang lập phiếu
function nhan_vien_chon_thiet_bi_sua(maThietBi) {
    if (!maThietBi) return;
    localStorage.setItem('thiet_bi_cho_sua', maThietBi);
    window.location.href = '/pages/phieusuachua.html';
}

// =========================================================================
// LUỒNG XỬ LÝ MỚI: QUẢN LÝ THIẾT BỊ SỰ CỐ VÀ ĐIỀU PHỐI SỬA CHỮA (ĐỘC LẬP V2)
// =========================================================================

// Hàm 1: Gọi API độc lập để tải danh sách các thiết bị Lỗi / Sắp bảo trì và vẽ lên giao diện
async function he_thong_tai_thiet_bi_can_sua_v2() {
    const vungDanhSach = document.getElementById('danh-sach-thiet-bi-sua-chua');
    if (!vungDanhSach) return;

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/can-sua-chua');
        if (!res.ok) throw new Error("Mất kết nối đến API thiết bị sửa chữa");
        const thiet_bi_loi = await res.json();

        vungDanhSach.innerHTML = '';

        if (thiet_bi_loi.length === 0) {
            vungDanhSach.innerHTML = `<p class="text-xs text-gray-400 italic text-center py-4">🎉 Hiện tại không có thiết bị nào bị lỗi hoặc cần bảo trì.</p>`;
            return;
        }

        thiet_bi_loi.forEach(tb => {
            const trangThaiThuong = tb.trang_thai ? tb.trang_thai.trim().toLowerCase() : '';

            let mauNenBadge = 'bg-amber-100 text-amber-700 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30';

            if (['lỗi', 'hỏng', 'đang hỏng'].includes(trangThaiThuong)) {
                mauNenBadge = 'bg-red-100 text-red-700 border border-red-300 dark:bg-red-500/20 dark:text-red-400 dark:border-red-500/30';
            }

            const formatTrangThai = tb.trang_thai ? (tb.trang_thai.charAt(0).toUpperCase() + tb.trang_thai.slice(1)) : 'Sự cố';

            const khungThietBi = `
                <div onclick="nhan_vien_chon_thiet_bi_sua_v2('${tb.ma_thiet_bi}')" 
                     class="flex items-center justify-between p-3.5 bg-gray-50/90 hover:bg-gray-100 dark:bg-slate-800/40 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700/60 hover:border-blue-400 dark:hover:border-slate-600 rounded-xl cursor-pointer transition-all group shadow-sm">
                    <div class="space-y-1">
                        <p class="text-xs font-black text-gray-800 dark:text-gray-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">${tb.ten_thiet_bi}</p>
                        <p class="text-[11px] font-mono font-medium text-gray-500 dark:text-gray-400">${tb.ma_thiet_bi} • Khoa: ${tb.ma_khoa || '—'}</p>
                    </div>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold ${mauNenBadge}">
                        ${formatTrangThai}
                    </span>
                </div>
            `;
            vungDanhSach.insertAdjacentHTML('beforeend', khungThietBi);
        });
    } catch (err) {
        console.error("❌ Lỗi nạp danh sách thiết bị sửa chữa:", err);
        vungDanhSach.innerHTML = `<p class="text-xs text-red-400 text-center py-4">Lỗi tải dữ liệu thiết bị sự cố.</p>`;
    }
}

// Hàm 2: Chiếc cầu nối lưu mã thiết bị vào localStorage và điều hướng thông minh sang trang lập phiếu
function nhan_vien_chon_thiet_bi_sua_v2(maThietBi) {
    if (!maThietBi) return;

    // Lưu tạm mã thiết bị vào bộ nhớ trình duyệt để trang lập phiếu bốc ra sử dụng
    localStorage.setItem('thiet_bi_cho_sua', maThietBi);

    // Chuyển hướng màn hình trực tiếp sang trang lập phiếu sửa chữa trong thư mục pages
    window.location.href = '/pages/phieusuachua.html';
}

// Hàm 3: Sử dụng một addEventListener hoàn toàn độc lập để tự kích hoạt khi tải trang
// Trình duyệt sẽ xếp hàng sự kiện này chạy song song với sự kiện cũ của bạn, không lo đè code
document.addEventListener('DOMContentLoaded', () => {
    he_thong_tai_thiet_bi_can_sua_v2();
});


// Hàm gom tất cả lỗi và thông tin KTV để đẩy dữ liệu lưu phiếu lên API
// 2. Hàm gom tất cả các lỗi và thông tin KTV để đẩy dữ liệu lưu phiếu lên API
// Hàm gom tất cả các lỗi và thông tin KTV để đẩy dữ liệu lưu phiếu lên Backend
async function luu_phieu_sua_chua_doc_lap_v2() {
    const maTB = document.getElementById('phieu-ma-thiet-bi').value;
    const loaiXuLy = document.querySelector('input[name="loai_xu_ly"]:checked').value;
    const tenKTV = document.getElementById('phieu-ktv').value.trim();
    const chiPhi = document.getElementById('phieu-chi-phi').value || 0;

    let maDoiTac = null;
    if (loaiXuLy === 'Đối tác') {
        const selectDoiTac = document.getElementById('phieu-ma-doi-tac');
        if (selectDoiTac) maDoiTac = selectDoiTac.value;
        if (!maDoiTac) return alert("Vui lòng chọn Đối tác thực hiện từ danh sách!");
    }

    if (!tenKTV) {
        return alert("Vui lòng nhập tên Kỹ thuật viên / Người phụ trách!");
    }

    const cacOChecked = document.querySelectorAll('input[name="chk-loi-thiet-bi"]:checked');
    if (cacOChecked.length === 0) {
        alert("Vui lòng tích chọn ít nhất một lỗi hoặc sự cố thực tế trước khi hoàn thành phiếu!");
        return;
    }

    const chuoiDanhSachLoi = Array.from(cacOChecked).map(cb => cb.value).join(', ');

    try {
        const btnSubmit = document.querySelector('button[onclick="luu_phieu_sua_chua_doc_lap_v2()"]');
        const originalText = btnSubmit.innerHTML;
        btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span> Đang lưu...</span>`;
        btnSubmit.disabled = true;

        const res = await fetch('http://localhost:3000/api/thietbi/hoan-thanh-sua-chua', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_phieu_sua: 'PSC-' + Date.now(),
                ma_thiet_bi: maTB,
                noi_dung_sua: chuoiDanhSachLoi,
                loai_xu_ly: loaiXuLy,
                ky_thuat_vien: tenKTV, // ĐỐI BIẾN: Đổi từ nguoi_phu_trach thành ky_thuat_vien đồng bộ hoàn toàn
                ma_doi_tac: maDoiTac,
                chi_phi: chiPhi
            })
        });

        const ketQua = await res.json();
        if (!res.ok) {
            btnSubmit.innerHTML = originalText;
            btnSubmit.disabled = false;
            return alert(ketQua.error || "Có lỗi xảy ra khi lưu phiếu");
        }

        alert("Thành công: " + ketQua.message);
        localStorage.removeItem('thiet_bi_cho_sua');
        window.location.href = 'thietbi.html';

    } catch (err) {
        console.error("❌ Lỗi gửi dữ liệu lập phiếu:", err);
        alert("Mất kết nối server, không thể hoàn thành phiếu sửa chữa!");
    }
}

function khoi_tao_nhan_nam_kiem_ke_dong() {
    // 1. Lấy năm hiện tại của máy tính người dùng (Ví dụ: 2026)
    const nam_hien_tai = new Date().getFullYear();

    // 2. Tính toán năm lùi lại 1 năm theo yêu cầu thực tế
    const nam_kiem_ke = nam_hien_tai - 1; // Kết quả: 2025

    // 3. Đổ năm vừa tính vào tiêu đề cột của bảng danh sách
    const elThTable = document.getElementById('th-nam-khau-hao');
    if (elThTable) {
        elThTable.innerText = `Khấu Hao ${nam_kiem_ke}`;
    }

    // 4. Duyệt qua tất cả các class biểu mẫu Form để đính năm động đồng loạt
    const cac_the_nhan = document.querySelectorAll('.lbl-nam-truoc');
    cac_the_nhan.forEach(the => {
        the.innerText = nam_kiem_ke;
    });
}

async function xu_ly_file_excel_thiet_bi(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Kích hoạt hiệu ứng Loading trên nút bấm
    const btnText = document.getElementById('txt-btn-excel');
    if (btnText) btnText.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang đọc file...';

    const reader = new FileReader();

    reader.onload = async (e) => {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];

            // 1. Chuyển Sheet thành JSON. Tham số dateNF ép định dạng ngày chuẩn SQL YYYY-MM-DD
            const json_thua = XLSX.utils.sheet_to_json(worksheet, { raw: false, dateNF: 'yyyy-mm-dd', defval: "" });

            // 2. Map (Ánh xạ) các cột bằng tiếng Việt sang key chuẩn của API
            // Helper: chuẩn hóa tên cột về dạng lowercase, bỏ dấu, bỏ [BẮT BUỘC]/(*)/... để lookup linh hoạt
            const chuanHoa = (s) => String(s || '')
                .replace(/\[[^\]]*\]/g, ' ')
                .replace(/\(\s*[\*＊]?\s*\)/g, ' ')
                .replace(/[\*＊]/g, ' ')
                .normalize('NFD').replace(/[̀-ͯ]/g, '')
                .replace(/[đĐ]/g, 'd')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '');
            // Sanitize giá trị ô: strip chú thích "[BẮT BUỘC]" / "[Tùy chọn]" người dùng để lại
            const clean = (v) => {
                if (v === null || v === undefined) return null;
                if (typeof v === 'number' || v instanceof Date) return v;
                const s = String(v).replace(/\[[^\]]*\]/g, '').trim();
                return s === '' ? null : s;
            };

            const payload = json_thua.map(row => {
                // Xây map "normalized column name" → "raw value" cho row hiện tại
                const rowMap = {};
                for (const k of Object.keys(row)) rowMap[chuanHoa(k)] = row[k];

                // getVal: nhận nhiều alias, trả về giá trị đã sanitize
                const getVal = (...aliases) => {
                    for (const a of aliases) {
                        const key = chuanHoa(a);
                        if (rowMap[key] !== undefined && rowMap[key] !== null && rowMap[key] !== '') {
                            return clean(rowMap[key]);
                        }
                    }
                    return null;
                };

                return {
                    // Trường bắt buộc
                    ma_thiet_bi:       getVal('Mã thiết bị', 'ma_thiet_bi'),
                    ten_thiet_bi:      getVal('Tên thiết bị', 'Tên', 'ten_thiet_bi') || '',
                    serial_number:     getVal('Số Seri', 'Serial', 'serial_number') || '',
                    ngay_su_dung:      getVal('Ngày Sử Dụng', 'ngay_su_dung'),
                    // Trường tùy chọn — schema thiet_bi
                    hang_san_xuat:     getVal('Hãng sản xuất', 'hang_san_xuat'),
                    model:             getVal('Model', 'Thiết bị', 'model'),
                    ma_khoa:           getVal('Mã khoa', 'Vị Trí KK dán tem 2025', 'Vị Trí KK dán tem', 'ma_khoa') || 'KHOA-CHUNG',
                    gia_tri_mua:       (() => { const n = Number(getVal('Giá trị mua', 'gia_tri_mua')); return Number.isFinite(n) ? n : null; })(),
                    dien_ap:           getVal('Điện áp', 'dien_ap'),
                    cong_suat:         getVal('Công suất', 'cong_suat'),
                    the_tai_san:       getVal('Thẻ tài sản', 'the_tai_san'),
                    ma_vach:           getVal('Mã vạch', 'Mã Vạch', 'ma_vach'),
                    don_vi_tinh:       getVal('Đơn vị tính', 'ĐVT', 'don_vi_tinh') || 'chiếc',
                    ngay_tinh_khau_hao: getVal('Ngày tính khấu hao', 'Ngày Tính Khấu Hao', 'ngay_tinh_khau_hao'),
                    ghi_chu:           getVal('Ghi chú', 'Ghi chú 2025', 'ghi_chu'),
                    so_luong:          parseInt(getVal('Số lượng', 'SL', 'so_luong'), 10) || 1,
                    ma_thiet_bi_cha:   getVal('Mã thiết bị cha', 'ma_thiet_bi_cha')
                };
            }).filter(item => item.ten_thiet_bi && item.ten_thiet_bi.trim() !== ""); // Loại dòng rỗng

            if (payload.length === 0) {
                alert("File Excel trống hoặc cấu trúc cột không khớp. Vui lòng kiểm tra lại!");
                return;
            }

            if (btnText) btnText.innerHTML = '<i class="fa-solid fa-cloud-arrow-up mr-1"></i>Đang lưu DB...';

            // 3. Đẩy mảng dữ liệu lên API Backend
            const res = await fetch('http://localhost:3000/api/thietbi/import-excel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ data: payload })
            });

            // 4. Xử lý phản hồi từ máy chủ
            const ket_qua = await res.json();

            if (res.ok) {
                // Thiết lập nội dung chuỗi thông báo kết quả
                let thong_bao_he_thong = `🎉 Tiến trình xử lý file hoàn tất!\n- Chèn mới thành công: ${ket_qua.so_luong_thanh_cong || 0} thiết bị.`;

                // Số thiết bị đã điều chuyển khoa (UPDATE ma_khoa + ngay_su_dung, giữ nguyên ngay_nhap_kho)
                if (ket_qua.so_luong_di_chuyen > 0) {
                    thong_bao_he_thong += `\n- Đã điều chuyển khoa (giữ nguyên ngày nhập kho gốc): ${ket_qua.so_luong_di_chuyen} thiết bị.`;
                    if (Array.isArray(ket_qua.danh_sach_di_chuyen) && ket_qua.danh_sach_di_chuyen.length > 0) {
                        const mo_ta = ket_qua.danh_sach_di_chuyen
                            .slice(0, 5)
                            .map(d => `${d.ma_thiet_bi} → ${d.ma_khoa_moi}`)
                            .join(', ');
                        thong_bao_he_thong += `\n  Ví dụ: ${mo_ta}${ket_qua.danh_sach_di_chuyen.length > 5 ? '…' : ''}`;
                    }
                }

                // (Tương thích ngược) Nếu backend còn trả về so_luong_trung > 0 do luồng legacy
                if (ket_qua.so_luong_trung > 0) {
                    thong_bao_he_thong += `\n\n⚠️ CẢNH BÁO TRÙNG LẶP:\n- Đã tự động bỏ qua: ${ket_qua.so_luong_trung} hàng do trùng mã tài sản hoặc số Seri trong hệ thống.\n- Danh sách Seri bị bỏ qua: ${(ket_qua.danh_sach_trung || []).join(', ')}`;
                }

                alert(thong_bao_he_thong);

                // Trả về trang 1 và đồng bộ lại danh sách hiển thị
                if (typeof trang_hien_tai_thiet_bi !== 'undefined') {
                    trang_hien_tai_thiet_bi = 1;
                }
                if (typeof dong_bo_danh_sach_thiet_bi === 'function') {
                    dong_bo_danh_sach_thiet_bi();
                }
            } else {
                alert("Lỗi nhập dữ liệu: " + (ket_qua.error || "Có lỗi xảy ra trên máy chủ."));
            }

        } catch (err) {
            console.error("Lỗi quá trình xử lý file Excel:", err);
            alert("Lỗi hệ thống khi đọc file. Vui lòng kiểm tra lại định dạng tệp Excel.");
        } finally {
            // 5. Khôi phục lại trạng thái ban đầu của nút bấm và input file
            if (btnText) btnText.innerHTML = 'Nhập Excel';
            event.target.value = ''; // Xóa giá trị input để có thể chọn lại chính tệp đó trong lần tiếp theo
        }
    };

    // Thực thi đọc tệp
    reader.readAsArrayBuffer(file);
}

// THÊM VÀO CUỐI FILE: frontend/js/thietbi.js

// Hàm đóng/mở và nạp dữ liệu động cho các thiết bị con lồng nhau
async function toggle_hien_thi_thiet_bi_con(maThiethBiCha, buttonElement) {
    const container = document.getElementById(`child-container-${maThiethBiCha}`);
    const rowsTarget = document.getElementById(`child-rows-${maThiethBiCha}`);

    if (!container || !rowsTarget) return;

    // Nếu đang mở -> Thực hiện đóng lại
    if (!container.classList.contains('hidden')) {
        container.classList.add('hidden');
        buttonElement.style.transform = 'rotate(0deg)';
        return;
    }

    try {
        rowsTarget.innerHTML = `<tr><td class="p-3 text-center italic text-gray-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang bóc tách danh mục thiết bị con...</td></tr>`;
        container.classList.remove('hidden');
        buttonElement.style.transform = 'rotate(180deg)';

        // Gọi API phụ để lấy danh sách con (Dựa vào API danh sách có sẵn của bạn)
        const res = await fetch(`http://localhost:3000/api/thietbi/danh-sach-con/${maThiethBiCha}`);
        if (!res.ok) throw new Error("Không tải được danh sách con");

        const cac_thiet_bi_con = await res.json();
        rowsTarget.innerHTML = '';

        if (cac_thiet_bi_con.length === 0) {
            rowsTarget.innerHTML = `<tr><td class="p-3 text-center italic text-gray-400">Không tìm thấy linh kiện con trực thuộc bộ tổng này.</td></tr>`;
            return;
        }

        // Duyệt vẽ các dòng con lồng bên trong
        cac_thiet_bi_con.forEach(con => {
            const dong_con = `
                <tr class="hover:bg-blue-50/20 dark:hover:bg-slate-800/30 transition">
                    <td class="p-2.5 pl-6 font-mono text-gray-400">${con.ma_vach || '—'}</td>
                    <td class="p-2.5 text-gray-400 font-bold">${con.the_tai_san || '—'}</td>
                    <td class="p-2.5 text-gray-900 dark:text-slate-200 font-bold"><i class="fa-solid fa-turn-up rotate-90 mr-2 text-gray-300"></i>${con.ten_thiet_bi}</td>
                    <td class="p-2.5 text-gray-500">${con.hang_san_xuat || '—'}</td>
                    <td class="p-2.5 font-semibold text-blue-400">${con.model || '—'}</td>
                    <td class="p-2.5 font-mono text-amber-600 font-semibold"><i class="fa-solid fa-barcode mr-1 text-[10px]"></i>${con.serial_number || '—'}</td>
                    <td class="p-2.5 text-center font-bold">1</td>
                    <td class="p-2.5 text-center">${con.don_vi_tinh || 'chiếc'}</td>
                    <td class="p-2.5 text-gray-400">${con.ten_khoa || '—'}</td>
                    <td class="p-2.5 text-center text-gray-400">${con.ngay_su_dung ? new Date(con.ngay_su_dung).toLocaleDateString('vi-VN') : '—'}</td>
                    <td class="p-2.5 text-center text-gray-400">${con.ngay_tinh_khau_hao ? new Date(con.ngay_tinh_khau_hao).toLocaleDateString('vi-VN') : '—'}</td>
                    <td class="p-2.5"><span class="bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded text-[10px] font-bold">● ${con.trang_thai}</span></td>
                    <td class="p-2.5 text-right pr-6">
                        <button onclick="mo_modal_sua('${con.ma_thiet_bi}')" class="text-amber-500 hover:text-amber-700 transition cursor-pointer mr-2">
                            <i class="fa-solid fa-pen-to-square"></i>
                        </button>
                    </td>
                </tr>`;
            rowsTarget.insertAdjacentHTML('beforeend', dong_con);
        });
    } catch (err) {
        rowsTarget.innerHTML = `<tr><td class="p-3 text-center text-red-500 italic">Lỗi hệ thống không thể bóc tách linh kiện: ${err.message}</td></tr>`;
    }
}

function gan_gia_tri_an_toan(idPhanTu, giaTri) {
    const phan_tu = document.getElementById(idPhanTu);
    if (phan_tu) {
        phan_tu.value = giaTri !== undefined && giaTri !== null ? giaTri : '';
    } else {
        console.warn(`⚠️ Kiểm thử giao diện: Không tìm thấy thẻ có ID "${idPhanTu}" trên file HTML`);
    }
}

function dinh_dang_ngay_cho_input(ngayRaw) {
    if (!ngayRaw) return '';
    try {
        const d = new Date(ngayRaw);
        if (isNaN(d.getTime())) return '';
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    } catch (e) {
        return '';
    }
}

function them_dong_linh_kien_con(containerId, dataCon = null) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const codeDong = Date.now() + Math.floor(Math.random() * 100);
    const ten = dataCon ? dataCon.ten_thiet_bi : '';
    const model = dataCon ? dataCon.model : '';
    const sn = dataCon ? dataCon.serial_number : '';
    const matb = dataCon ? dataCon.ma_thiet_bi : '';

    const html_dong = `
        <div id="row-child-item-${codeDong}" class="item-dong-con-form flex items-center gap-2 bg-white dark:bg-slate-800 p-2 rounded-xl border border-gray-200 dark:border-slate-700 shadow-sm" data-matb="${matb}">
            <input type="text" class="inp-child-ten w-1/3 p-1.5 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-bold text-gray-800 dark:text-white focus:outline-none" required placeholder="Tên cây con (VD: Cây 20-200ul)" value="${ten}">
            <input type="text" class="inp-child-model w-1/4 p-1.5 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg text-xs text-gray-700 dark:text-slate-300 focus:outline-none" placeholder="Cấu hình / Model" value="${model}">
            <input type="text" class="inp-child-serial w-1/3 p-1.5 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg text-xs font-mono text-gray-800 dark:text-white focus:outline-none" required placeholder="Số Seri riêng biệt" value="${sn}">
            <button type="button" onclick="document.getElementById('row-child-item-${codeDong}').remove()" class="text-red-500 hover:text-red-700 p-1 cursor-pointer transition-colors" title="Gỡ bỏ linh kiện"><i class="fa-solid fa-circle-minus text-sm"></i></button>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', html_dong);
}

// Bọc an toàn: Định dạng date PostgreSQL thành chuỗi chuẩn cho thẻ input HTML5 (YYYY-MM-DD)
function format_date_to_input_safe(rawDate) {
    if (!rawDate) return '';
    try {
        const d = new Date(rawDate);
        if (isNaN(d.getTime())) return '';
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    } catch (e) { return ''; }
}

async function xu_ly_xoa_vat_ly_thiet_bi_he_thong(maThietBiTarget) {
    const doubleCheck = confirm(`🛑 CẢNH BÁO KIỂM THỬ:\nBạn có chắc chắn muốn XÓA VĨNH VIỄN thiết bị ${maThietBiTarget}?\nHành động này sẽ xóa sạch cả các linh kiện con trực thuộc cùng lịch sử sửa chữa, không thể khôi phục.`);
    if (!doubleCheck) return;

    try {
        const res = await fetch(`http://localhost:3000/api/thietbi/xoa-v\u1EADt-ly/${maThietBiTarget}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok) {
            alert(data.message || "Đã xóa vĩnh viễn tài sản khỏi cơ sở dữ liệu.");
            dong_modal_sua();
            dong_bo_danh_sach_thiet_bi();
        } else {
            alert("Lỗi máy chủ từ chối lệnh xóa: " + data);
        }
    } catch (err) {
        alert("Lỗi hệ thống đường truyền không thể thực thi lệnh xóa.");
    }
}

// =========================================================================
// PHÂN HỆ QUẢN LÝ VẬT TƯ TIÊU HAO ĐI KÈM THIẾT BỊ (Front-end Logic)
// =========================================================================
let ma_thiet_bi_dang_xem_subtab = '';

async function tai_vat_tu_subtab_lien_ket(deviceid) {
    ma_thiet_bi_dang_xem_subtab = deviceid;
    const tbody = document.getElementById('bang-sub-vattu-body');
    const selectVattu = document.getElementById('select-sub-cap-vattu');
    if (!tbody) return;

    try {
        // 1. Đồng thời nạp danh mục dropdown và danh sách vật tư máy đang dùng
        const [resLinked, resAll] = await Promise.all([
            fetch(`http://localhost:3000/api/thietbi/vat-tu-lien-ket/${deviceid}`),
            fetch('http://localhost:3000/api/thietbi/vat-tu-kho/tat-ca')
        ]);

        // 2. Xử lý vẽ thanh chọn dropdown vật tư
        if (resAll.ok && selectVattu) {
            const allVt = await resAll.json();
            selectVattu.innerHTML = '<option value="">-- Chọn vật tư tiêu hao cần cấp phát --</option>';
            allVt.forEach(v => {
                const expiryAttr = v.han_su_dung_lo ? `data-expiry="${v.han_su_dung_lo}"` : '';
                selectVattu.innerHTML += `<option value="${v.ma_vat_tu}" ${expiryAttr}>[${v.ma_vat_tu}] - ${v.ten_vat_tu} (Còn tồn: ${v.so_luong_ton} ${v.don_vi_tinh})</option>`;
            });

            selectVattu.onchange = function() {
                const selectedOpt = selectVattu.options[selectVattu.selectedIndex];
                const expiry = selectedOpt ? selectedOpt.getAttribute('data-expiry') : '';
                const dateInput = document.getElementById('input-sub-date-vattu');
                if (dateInput) {
                    dateInput.value = expiry || '';
                }
            };
        }

        // 3. Xử lý render bảng danh sách vật tư đi kèm máy
        const linkedData = await resLinked.json();
        tbody.innerHTML = linkedData.length === 0
            ? `<tr><td colspan="7" class="p-4 text-center text-gray-400 italic">Thiết bị hiện chưa được cấp phát vật tư tiêu hao đi kèm nào.</td></tr>`
            : '';

        linkedData.forEach(item => {
            tbody.innerHTML += `
                <tr class="hover:bg-gray-50/50 dark:hover:bg-slate-800/30 border-b border-gray-100 dark:border-slate-800 text-xs">
                    <td class="p-3 font-mono font-bold text-gray-400">${item.ma_vat_tu}</td>
                    <td class="p-3 text-gray-900 dark:text-white font-bold">${item.ten_vat_tu}</td>
                    <td class="p-3 text-center text-blue-600 font-extrabold text-sm">${item.so_luong_cap} <span class="text-[10px] text-gray-400 font-normal">${item.don_vi_tinh}</span></td>
                    <td class="p-3 text-center text-gray-500 font-bold">${item.so_luong_ton} ${item.don_vi_tinh}</td>
                    <td class="p-3 text-center font-mono font-semibold text-emerald-600">${item.ngay_cap_phat || '—'}</td>
                    <td class="p-3 text-center font-mono font-semibold text-amber-600">${item.han_su_dung || '—'}</td>
                    <td class="p-3 text-right pr-6">
                        <button onclick="xu_ly_cap_phat_lai_vat_tu('${item.ma_vat_tu}', ${item.so_luong_cap})" class="text-blue-500 hover:text-blue-700 transition cursor-pointer mr-3" title="Cấp phát lại"><i class="fa-solid fa-arrows-rotate"></i></button>
                        <button onclick="xu_ly_xoa_vat_tu_khoi_may('${item.ma_vat_tu}')" class="text-red-500 hover:text-red-700 transition cursor-pointer" title="Hủy cấp phát"><i class="fa-solid fa-trash-can"></i></button>
                    </td>
                </tr>`;
        });
    } catch (e) {
        console.error("Lỗi nạp subtab vật tư:", e);
    }
}

// Hàm gửi dữ liệu liên kết vật tư mới vào máy
async function thuc_thi_cap_phat_vattu_cho_may() {
    const ma_vt = document.getElementById('select-sub-cap-vattu').value;
    const qty = document.getElementById('input-sub-qty-vattu').value;
    const expiry = document.getElementById('input-sub-date-vattu').value;

    if (!ma_vt) return alert("Vui lòng chọn một loại vật tư từ danh sách kho!");

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/vat-tu-lien-ket/them', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_thiet_bi: ma_thiet_bi_dang_xem_subtab,
                ma_vat_tu: ma_vt,
                so_luong_cap: qty,
                han_su_dung: expiry || null
            })
        });

        if (res.ok) {
            alert("Đã cấp phát thêm vật tư thành công!");
            document.getElementById('input-sub-qty-vattu').value = 1;
            document.getElementById('input-sub-date-vattu').value = '';
            tai_vat_tu_subtab_lien_ket(ma_thiet_bi_dang_xem_subtab); // Nạp lại lưới
        } else {
            alert("Lỗi máy chủ: " + await res.text());
        }
    } catch (err) {
        alert("Mất kết nối API cấp phát.");
    }
}

// Hàm hủy liên kết thu hồi vật tư ra khỏi máy y tế
async function xu_ly_xoa_vat_tu_khoi_may(maVatTuXoa) {
    if (!confirm(`Xác nhận gỡ bỏ/thu hồi mã vật tư [${maVatTuXoa}] ra khỏi thiết bị y tế này?`)) return;

    try {
        const res = await fetch(`http://localhost:3000/api/thietbi/vat-tu-lien-ket/xoa/${ma_thiet_bi_dang_xem_subtab}/${maVatTuXoa}`, {
            method: 'DELETE'
        });

        if (res.ok) {
            alert("Đã hủy cấp phát thành công!");
            tai_vat_tu_subtab_lien_ket(ma_thiet_bi_dang_xem_subtab);
        } else {
            alert("Lỗi không thể xóa: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối mạng.");
    }
}

// Hàm cấp phát lại một loại vật tư cho thiết bị
async function xu_ly_cap_phat_lai_vat_tu(maVatTu, soLuongCap) {
    if (!confirm(`Xác nhận cấp phát lại mã vật tư [${maVatTu}]? \nSố lượng cấp: ${soLuongCap}. \nHệ thống sẽ tự động trừ tồn kho chung và ghi nhật ký xuất kho.`)) return;

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/vat-tu-lien-ket/cap-phat-lai', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_thiet_bi: ma_thiet_bi_dang_xem_subtab,
                ma_vat_tu: maVatTu
            })
        });

        if (res.ok) {
            alert("Đã cấp phát lại vật tư thành công!");
            tai_vat_tu_subtab_lien_ket(ma_thiet_bi_dang_xem_subtab); // Nạp lại lưới
        } else {
            alert("Lỗi máy chủ: " + await res.text());
        }
    } catch (err) {
        alert("Mất kết nối API cấp phát lại.");
    }
}

// Hàm cấp phát lại toàn bộ vật tư cho thiết bị hiện tại
async function xu_ly_cap_phat_lai_tat_ca() {
    if (!confirm(`Xác nhận cấp phát lại toàn bộ vật tư đi kèm của thiết bị này cho tháng mới? \nHệ thống sẽ tự động đối chiếu tồn kho và trừ kho.`)) return;

    try {
        const res = await fetch('http://localhost:3000/api/thietbi/vat-tu-lien-ket/cap-phat-lai-tat-ca', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_thiet_bi: ma_thiet_bi_dang_xem_subtab
            })
        });

        if (res.ok) {
            alert("Đã cấp phát lại toàn bộ vật tư thành công!");
            tai_vat_tu_subtab_lien_ket(ma_thiet_bi_dang_xem_subtab); // Nạp lại lưới
        } else {
            alert("Lỗi máy chủ: " + await res.text());
        }
    } catch (err) {
        alert("Mất kết nối API cấp phát lại toàn bộ.");
    }
}

// =========================================================================
// TẢI FILE EXCEL/CSV MẪU CHO IMPORT THIẾT BỊ
// Sinh CSV chuẩn UTF-8 (kèm BOM để Excel Việt hóa hiển thị đúng dấu).
// 18 cột theo DDL public.thiet_bi + 1 dòng mẫu chứa chú thích "[BẮT BUỘC]" /
// "[Tùy chọn]" — cả header lẫn giá trị đều được sanitize khi re-import.
// =========================================================================
function tai_file_excel_mau() {
    const HEADERS = [
        "STT",
        "Mã thiết bị (*)",
        "Tên thiết bị (*)",
        "Hãng sản xuất",
        "Model",
        "Số Seri (*)",
        "Mã khoa",
        "Giá trị mua",
        "Điện áp",
        "Công suất",
        "Thẻ tài sản",
        "Mã vạch",
        "Đơn vị tính",
        "Ngày Sử Dụng (*)",
        "Ngày tính khấu hao",
        "Ghi chú",
        "Số lượng",
        "Mã thiết bị cha"
    ];

    const SAMPLE_ROW = [
        "1",
        "TB-001 [BẮT BUỘC]",
        "Bơm tiêm điện [BẮT BUỘC]",
        "Terumo",
        "TE-SS700",
        "SN-181101 [BẮT BUỘC]",
        "KP-GAYME",
        "15000000",
        "220V",
        "50W",
        "TS-001746",
        "20191231",
        "chiếc",
        "06/07/2019 [BẮT BUỘC]",
        "06/07/2019",
        "Hàng kiểm thử",
        "1",
        "[Tùy chọn]"
    ];

    // Escape ô CSV: nếu chứa dấu phẩy / xuống dòng / ngoặc kép → bọc ngoặc kép + double ngoặc kép nội bộ
    const escapeCell = (v) => {
        const s = String(v ?? '');
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const toRow = (arr) => arr.map(escapeCell).join(',');

    const csvContent = '﻿' + [toRow(HEADERS), toRow(SAMPLE_ROW)].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Mau_Nhap_ThietBi.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// =========================================================================
// 5 KPI TỔNG QUAN THIẾT BỊ (mirror phong cách các thẻ KPI trong Vật tư)
// =========================================================================
async function loadEquipmentKPICards() {
    try {
        const res = await fetch(`${window.API_BASE_URL}/api/thietbi/thong-ke-kpi`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const k = await res.json();

        const el = id => document.getElementById(id);

        // Integer KPIs
        [
            ['kpi-tb-tong-so',            k.tong_thiet_bi],
            ['kpi-tb-san-sang',           k.san_sang],
            ['kpi-tb-canh-bao-kiem-dinh', k.canh_bao_kiem_dinh],
            ['kpi-tb-qua-han-kiem-dinh',  k.qua_han_kiem_dinh],
            ['kpi-tb-bao-loi',            k.bao_loi],
        ].forEach(([id, v]) => {
            const e = el(id);
            if (e) animateCounter(e, v);
        });

        // Money value
        const eTien = el('kpi-tb-tong-gia-tri');
        if (eTien) {
            animateCounter(eTien, Number(k.tong_gia_tri) || 0, {
                format: v => {
                    if (v >= 1_000_000_000) return (v / 1_000_000_000).toFixed(2) + ' tỷ';
                    if (v >= 1_000_000)     return (v / 1_000_000).toFixed(1) + ' tr';
                    return Math.round(v).toLocaleString('vi-VN');
                }
            });
        }

        // Percentage — animate the number part
        const ePct = el('kpi-tb-ty-le-san-sang');
        if (ePct) {
            animateCounter(ePct, Number(k.ty_le_san_sang) || 0, {
                format: v => `Tỷ lệ sẵn sàng: ${v.toFixed(1)}%`
            });
        }
    } catch (err) {
        console.error("Lỗi tải KPI thiết bị:", err);
    }
}
