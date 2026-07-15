let dang_sua_ma_doi_tac = null; // Biến cờ duy nhất (Chỉ khai báo 1 lần)

// ==========================================
// 1. KHỞI CHẠY KHI TẢI TRANG
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    dong_bo_danh_sach_doi_tac(true);
});

async function dong_bo_danh_sach_doi_tac(isFirstLoad = false) {
    const search = document.getElementById('filter-search')?.value || '';
    const diem = document.getElementById('filter-diem')?.value || '';

    const url = new URL('http://localhost:3000/api/baotri/nha-cung-cap');
    if (search) url.searchParams.append('search', search);
    if (diem) url.searchParams.append('diem', diem);

    try {
        const res = await fetch(url.toString());
        const dsDoiTac = await res.json();

        if (isFirstLoad) {
            tao_goi_y_tim_kiem(dsDoiTac);
        }
        render_bang_doi_tac(dsDoiTac);
    } catch (error) {
        console.error("Lỗi khi tải danh sách đối tác:", error);
    }
}

// ==========================================
// 2. VẼ DỮ LIỆU RA BẢNG HTML
// ==========================================
function render_bang_doi_tac(dsDoiTac) {
    const tbody = document.getElementById('bang-nha-cung-cap-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (dsDoiTac.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-gray-500 italic dark:text-slate-400">Chưa có dữ liệu nhà cung cấp phù hợp.</td></tr>`;
        return;
    }

    dsDoiTac.forEach(dt => {
        // 1. Cấu hình màu sắc cho Nhóm thiết bị phụ trách
        const nhom = (dt.nhom_thiet_bi_phu_trach || '').toLowerCase();
        let mauNhom = 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'; // Mặc định

        if (nhom.includes('chẩn đoán hình ảnh')) {
            mauNhom = 'bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400';
        } else if (nhom.includes('vật tư')) {
            mauNhom = 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400';
        } else if (nhom.includes('khí y tế')) {
            mauNhom = 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-600 dark:text-cyan-400';
        }

// 2. Xử lý hiển thị Tỷ lệ SLA đáp ứng
        let tyLeSla = parseFloat(dt.ty_le_sla) || 0;
        let hienThiSla = tyLeSla > 0 ? tyLeSla.toFixed(1) : 'Chưa có dữ liệu';
        let mauSla = tyLeSla >= 4.5 ? 'text-emerald-600 dark:text-emerald-400' :
            (tyLeSla >= 3.5 ? 'text-amber-500 font-bold' : 'text-red-500 font-bold');

// 3. Trạng thái hợp tác → CHẤM MÀU + TOOLTIP thay cho badge chữ.
        //    'Cần xem xét hợp đồng' → đỏ nhấp nháy (nguy cấp).
        //    'Đang giám sát lỗi'    → hổ phách (cảnh báo).
        //    Khác (mặc định 'Đang liên kết') → xanh emerald (an toàn).
        let trangThaiHopTac = dt.trang_thai_hop_tac || 'Đang liên kết';
        let dot_classes = 'bg-emerald-500 shadow-sm shadow-emerald-500/50';
        let tip_chi_tiet = `Trạng thái: ${trangThaiHopTac}`;
        if (trangThaiHopTac === 'Cần xem xét hợp đồng') {
            dot_classes = 'bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse';
        } else if (trangThaiHopTac === 'Đang giám sát lỗi') {
            dot_classes = 'bg-amber-500 shadow-sm shadow-amber-500/50';
        }

        let diem = Math.round(parseFloat(dt.diem_danh_gia)) || 0;
        let saoHtml = '';
        for (let i = 1; i <= 5; i++) {
            saoHtml += (i <= diem)
                ? `<i class="fa-solid fa-star"></i>`
                : `<i class="fa-regular fa-star text-gray-300 dark:text-slate-600"></i>`;
        }
        const diem_hien_thi = isNaN(parseFloat(dt.diem_danh_gia))
            ? '0.0'
            : parseFloat(dt.diem_danh_gia).toFixed(1);

        // STRICT COLUMN POSITION LOCK — 6 <td> khớp <thead>:
        //   1 Thông tin NCC | 2 Nhóm | 3 SLA | 4 Trạng thái | 5 Đánh giá | 6 Thao tác
        // Mọi field text đi qua ?? → ô rỗng vẫn giữ đúng vị trí cột.
        tbody.innerHTML += `
            <tr>
                <td class="py-4 px-6 cell-wrap">
                    <span class="block font-bold text-slate-900 dark:text-white text-sm">${dt.ten_cong_ty ?? ''}</span>
                    <span class="block text-[11px] text-slate-400 font-medium mt-0.5">MST: ${dt.mst ?? '---'} • LH: ${dt.so_dien_thoai ?? '---'}</span>
                </td>
                <td class="py-4 px-6">
                    <span class="px-2.5 py-1 ${mauNhom} rounded-lg text-[11px] font-bold">${dt.nhom_thiet_bi_phu_trach ?? 'Chưa phân nhóm'}</span>
                </td>
                <td class="py-4 px-6 text-center ${mauSla} font-bold">${tyLeSla}</td>
                <td class="py-4 px-6 text-center">
                    <div class="status-dot-wrap" tabindex="0" role="img" aria-label="${tip_chi_tiet}">
                        <span class="status-dot ${dot_classes}"></span>
                        <span class="status-tip" role="tooltip">${tip_chi_tiet}</span>
                    </div>
                </td>
                <td class="py-4 px-6 cell-wrap">
                    <div class="flex items-center space-x-1 text-amber-400 text-sm">
                        ${saoHtml}
                        <span class="text-xs font-bold text-slate-500 dark:text-slate-400 pl-1">(${diem_hien_thi})</span>
                    </div>
                </td>
                <td class="py-4 px-6 text-center">
                    <div class="flex items-center justify-center space-x-3 text-sm">
                        <button onclick="mo_modal_danh_gia('${dt.ma_doi_tac ?? ''}')" class="text-blue-500 hover:text-blue-700 transition cursor-pointer" title="Cập nhật điểm">
                            <i class="fa-solid fa-star-half-stroke text-base"></i>
                        </button>
                        <button onclick="mo_modal_sua('${dt.ma_doi_tac ?? ''}', '${dt.ten_cong_ty ?? ''}', '${dt.mst ?? ''}', '${dt.so_dien_thoai ?? ''}', '${dt.email ?? ''}', '${dt.nhom_thiet_bi_phu_trach ?? ''}')" class="text-amber-500 hover:text-amber-700 transition cursor-pointer" title="Sửa thông tin">
                            <i class="fa-solid fa-pen-to-square text-base"></i>
                        </button>
                        <button onclick="xoa_doi_tac('${dt.ma_doi_tac ?? ''}', '${dt.ten_cong_ty ?? ''}')" class="text-red-500 hover:text-red-700 transition cursor-pointer" title="Xóa đối tác">
                            <i class="fa-solid fa-trash-can text-base"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });
}

// ==========================================
// 3. CÁC HÀM TIỆN ÍCH CHUNG
// ==========================================
function tao_goi_y_tim_kiem(danhSach) {
    const datalist = document.getElementById('goi-y-doi-tac');
    if (!datalist) return;
    datalist.innerHTML = '';
    danhSach.forEach(dt => {
        if (dt.ten_cong_ty) datalist.innerHTML += `<option value="${dt.ten_cong_ty}"></option>`;
        if (dt.mst) datalist.innerHTML += `<option value="${dt.mst}"></option>`;
    });
}

function toggleModal(show) {
    const modal = document.getElementById('modal-doi-tac');
    if (modal) modal.classList.toggle('hidden', !show);
}

async function xoa_doi_tac(ma_doi_tac, ten_cong_ty) {
    if (!confirm(`Hành động này sẽ xóa vĩnh viễn đối tác: ${ten_cong_ty}. Xác nhận tiếp tục?`)) return;
    try {
        const res = await fetch(`http://localhost:3000/api/baotri/doi-tac/${ma_doi_tac}`, { method: 'DELETE' });
        if (res.ok) dong_bo_danh_sach_doi_tac();
        else alert('Có lỗi xảy ra khi xóa!');
    } catch (err) { console.error(err); }
}

// ==========================================
// 4. KỊCH BẢN ĐÓNG/MỞ MODAL (ĐIỀU HƯỚNG FORM)
// ==========================================
function mo_modal_them_moi() {
    dang_sua_ma_doi_tac = null; // Bật cờ thêm mới
    document.getElementById('form-doi-tac').reset();
    document.getElementById('ma_doi_tac').disabled = false;

    // Gắn lệnh thực thi: Bấm Lưu -> Chạy hàm Thêm
    document.getElementById('form-doi-tac').onsubmit = gui_du_lieu_them_doi_tac;
    toggleModal(true);
}

function mo_modal_sua(ma, ten, mst, sdt, email, nhom) {
    dang_sua_ma_doi_tac = ma; // Bật cờ sửa
    document.getElementById('ma_doi_tac').value = ma;
    document.getElementById('ma_doi_tac').disabled = true;

    document.getElementById('ten_cong_ty').value = ten;
    document.getElementById('mst').value = (mst === 'null' || !mst) ? '' : mst;
    document.getElementById('so_dien_thoai').value = (sdt === 'null' || !sdt) ? '' : sdt;
    document.getElementById('email').value = (email === 'null' || !email) ? '' : email;
    document.getElementById('nhom_thiet_bi_phu_trach').value = (nhom === 'null' || !nhom || nhom === 'undefined') ? '' : nhom;

    // Gắn lệnh thực thi: Bấm Lưu -> Chạy hàm Sửa
    document.getElementById('form-doi-tac').onsubmit = gui_du_lieu_sua_doi_tac;
    toggleModal(true);
}

// ==========================================
// 5. KỊCH BẢN GỬI DỮ LIỆU LÊN SERVER
// ==========================================
async function gui_du_lieu_them_doi_tac(e) {
    e.preventDefault();
    const data = {
        ma_doi_tac: document.getElementById('ma_doi_tac').value,
        ten_cong_ty: document.getElementById('ten_cong_ty').value,
        mst: document.getElementById('mst').value,
        so_dien_thoai: document.getElementById('so_dien_thoai').value,
        email: document.getElementById('email').value,
        nhom_thiet_bi_phu_trach: document.getElementById('nhom_thiet_bi_phu_trach').value
    };

    try {
        const res = await fetch('http://localhost:3000/api/baotri/them-doi-tac', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            alert('Đăng ký đối tác thành công!');
            toggleModal(false);
            dong_bo_danh_sach_doi_tac();
        } else {
            const err = await res.json();
            alert('Lỗi thêm mới: ' + (err.error || ''));
        }
    } catch (err) { alert('Lỗi kết nối: ' + err.message); }
}

async function gui_du_lieu_sua_doi_tac(e) {
    e.preventDefault();
    if (!dang_sua_ma_doi_tac) return alert("Lỗi: Không tìm thấy mã đối tác cần sửa!");

    const data = {
        ten_cong_ty: document.getElementById('ten_cong_ty').value,
        mst: document.getElementById('mst').value,
        so_dien_thoai: document.getElementById('so_dien_thoai').value,
        email: document.getElementById('email').value,
        nhom_thiet_bi_phu_trach: document.getElementById('nhom_thiet_bi_phu_trach').value
    };

    try {
        const res = await fetch(`http://localhost:3000/api/baotri/doi-tac/${dang_sua_ma_doi_tac}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            alert('Cập nhật thông tin đối tác thành công!');
            toggleModal(false);
            dong_bo_danh_sach_doi_tac();
        } else {
            const err = await res.json();
            alert('Lỗi cập nhật: ' + (err.error || ''));
        }
    } catch (err) { alert('Lỗi kết nối: ' + err.message); }
}

// ==========================================
// 6. KỊCH BẢN ĐÁNH GIÁ ĐIỂM
// ==========================================
function mo_modal_danh_gia(ma_doi_tac) {
    document.getElementById('danh_gia_ma_doi_tac').value = ma_doi_tac;
    document.getElementById('form-danh-gia').reset();
    document.getElementById('modal-danh-gia').classList.remove('hidden');
}

function dong_modal_danh_gia() {
    document.getElementById('modal-danh-gia').classList.add('hidden');
}

document.getElementById('form-danh-gia').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        ma_doi_tac: document.getElementById('danh_gia_ma_doi_tac').value,
        diem_so: document.getElementById('diem_so').value,
        nhan_xet: document.getElementById('nhan_xet').value,
        ty_le_sla: document.getElementById('ty_le_sla').value
    };

    try {
        const res = await fetch('http://localhost:3000/api/baotri/danh-gia', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (res.ok) {
            dong_modal_danh_gia();
            dong_bo_danh_sach_doi_tac();
        }else {
            const err = await res.json();
            alert('Lỗi lưu đánh giá: ' + (err.error || ''));
        }
    } catch (err) { alert('Lỗi: ' + err.message); }
});

// ==========================================
// 7. KỊCH BẢN XUẤT BÁO CÁO EXCEL (2 BẢNG)
// ==========================================
function mo_modal_xuat_bao_cao() {
    document.getElementById('modal-xuat-bao-cao').classList.remove('hidden');
    nap_danh_sach_doi_tac_bao_cao();
}

function dong_modal_xuat_bao_cao() {
    document.getElementById('modal-xuat-bao-cao').classList.add('hidden');
}

async function nap_danh_sach_doi_tac_bao_cao() {
    try {
        const res = await fetch('http://localhost:3000/api/baotri/danh-sach-chon');
        const list = await res.json();
        const select = document.getElementById('bao_cao_ma_doi_tac');
        select.innerHTML = '<option value="">-- Chọn đối tác cần báo cáo --</option>';
        list.forEach(dt => {
            select.innerHTML += `<option value="${dt.ma_doi_tac}">${dt.ten_cong_ty} (${dt.ma_doi_tac})</option>`;
        });
    } catch (err) {
        console.error("Lỗi tải ds đối tác:", err);
    }
}

document.getElementById('form-xuat-bao-cao').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ma_doi_tac = document.getElementById('bao_cao_ma_doi_tac').value;
    if (!ma_doi_tac) return alert("Vui lòng chọn đối tác!");

    const btnSubmit = document.getElementById('btn-xac-nhan-xuat');
    const textGoc = btnSubmit.innerHTML;

    try {
        // Bật trạng thái Loading
        btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang xử lý...`;
        btnSubmit.disabled = true;

        // Fetch dữ liệu báo cáo
        const res = await fetch(`http://localhost:3000/api/baotri/bao-cao-excel/${ma_doi_tac}`);
        const data = await res.json();

        if (!res.ok) throw new Error(data.error);

        // Kiểm tra thư viện XLSX
        if (typeof XLSX === 'undefined') throw new Error("Không tìm thấy thư viện xuất Excel. Kiểm tra lại thẻ <script>.");

        const wb = XLSX.utils.book_new();

        // -----------------------------------------------------
        // SHEET 1: CHI TIẾT 1 THÁNG GẦN NHẤT
        // -----------------------------------------------------
        const formatChiTiet = data.chi_tiet.map((item, index) => ({
            "STT": index + 1,
            "Ngày đánh giá": new Date(item.ngay_danh_gia).toLocaleString('vi-VN'),
            "Người đánh giá": item.nguoi_danh_gia,
            "Điểm sao (Star)": parseFloat(item.diem_so).toFixed(1),
            "Tỷ lệ SLA đáp ứng": parseFloat(item.ty_le_sla).toFixed(1),
            "Nhận xét chi tiết": item.nhan_xet || ''
        }));
        const wsChiTiet = XLSX.utils.json_to_sheet(formatChiTiet.length ? formatChiTiet : [{"Thông báo": "Không có dữ liệu đánh giá trong 1 tháng qua"}]);
        XLSX.utils.book_append_sheet(wb, wsChiTiet, "Chi Tiết (1 Tháng)");

        // -----------------------------------------------------
        // SHEET 2: THỐNG KÊ PHÂN LOẠI
        // -----------------------------------------------------
        const tk = data.thong_ke;
        const formatThongKe = [
            { "Mức đánh giá": "Từ 4.0 đến 5.0 (Tốt)", "Lượt Đánh giá (Sao)": Number(tk.star_4_5), "Lượt Đáp ứng SLA": Number(tk.sla_4_5) },
            { "Mức đánh giá": "Từ 3.0 đến 3.9 (Khá)", "Lượt Đánh giá (Sao)": Number(tk.star_3_4), "Lượt Đáp ứng SLA": Number(tk.sla_3_4) },
            { "Mức đánh giá": "Từ 2.0 đến 2.9 (Trung bình)", "Lượt Đánh giá (Sao)": Number(tk.star_2_3), "Lượt Đáp ứng SLA": Number(tk.sla_2_3) },
            { "Mức đánh giá": "Dưới 2.0 (Kém)", "Lượt Đánh giá (Sao)": Number(tk.star_duoi_2), "Lượt Đáp ứng SLA": Number(tk.sla_duoi_2) },
            { "Mức đánh giá": "TỔNG SỐ LƯỢT ĐÁNH GIÁ", "Lượt Đánh giá (Sao)": Number(tk.tong_so_danh_gia), "Lượt Đáp ứng SLA": Number(tk.tong_so_danh_gia) }
        ];
        const wsThongKe = XLSX.utils.json_to_sheet(formatThongKe);
        XLSX.utils.book_append_sheet(wb, wsThongKe, "Thống kê Tổng Hợp");

        // Xuất file
        const safeName = data.ten_cong_ty.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        XLSX.writeFile(wb, `BaoCao_${safeName}_${ma_doi_tac}.xlsx`);

        // Đóng modal
        dong_modal_xuat_bao_cao();

    } catch (err) {
        alert("Lỗi xuất báo cáo: " + err.message);
    } finally {
        // Tắt Loading
        btnSubmit.innerHTML = textGoc;
        btnSubmit.disabled = false;
    }
});

// Thay thế toàn bộ hàm này trong file js/baotri.js
// Thay thế hoàn toàn hàm dong_bo_tab_lich_trinh_doi_tac cũ của bạn bằng đoạn mã chuẩn này:
async function dong_bo_tab_lich_trinh_doi_tac() {
    try {
        const res = await fetch('http://localhost:3000/api/baotri/danh-sach-ke-hoach-doi-tac');
        const data = await res.json();
        const tbody = document.getElementById('bang-lich-trinh-doi-tac-body');
        if(!tbody) return;
        tbody.innerHTML = '';

        if(data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-gray-500 italic dark:text-slate-400">Không có kế hoạch bảo trì nào được ghi nhận.</td></tr>`;
            return;
        }

        data.forEach(item => {
            const chiPhi = parseFloat(item.chi_phi_du_kien || 0).toLocaleString('vi-VN');
            const isDone = item.trang_thai === 'Đã hoàn thành';

            const bgSelect = isDone ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : (item.trang_thai === 'Đang tiến hành' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-gray-50 text-gray-700');

            // 1. 👉 NÚT TẠO HỢP ĐỒNG: Chỉ hiện khi trạng thái là Đã hoàn thành
            const nutHopDong = isDone ?
                `<button onclick="mo_modal_hop_dong('${item.id}', '${item.ma_doi_tac}', '${item.ten_thiet_bi}', ${item.chi_phi_du_kien})" class="mt-2 text-[10px] bg-purple-100 text-purple-700 px-2 py-1 rounded shadow-sm hover:bg-purple-200 transition font-bold"><i class="fa-solid fa-file-signature mr-1"></i>Tạo / Sửa Hợp Đồng</button>`
                : '';

            // 2. 🔥 BỘ LIÊN KẾT DATABASE: Kiểm tra nếu có mã phiếu sửa chữa thì vẽ nhãn (Badge) màu tím ra màn hình
            const hienThiMaLienKet = item.ma_phieu_sua
                ? `<span class="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-400 font-mono font-bold"><i class="fa-solid fa-receipt mr-1 text-[8px]"></i>Liên kết: ${item.ma_phieu_sua}</span>`
                : '';

            // STRICT COLUMN POSITION LOCK — 5 <td> khớp <thead>:
            //   1 Thông tin TB/Sự cố | 2 Đối tác | 3 Chi phí | 4 Trạng thái | 5 Thao tác
            // Cột 4 giữ <select> vì đây là widget INTERACTIVE — người dùng đổi trạng
            // thái ngay tại chỗ (không thể thay bằng chấm màu tĩnh).
            // Ô cột 5 dùng .cell-wrap vì có button nhiều dòng.
            tbody.innerHTML += `
                <tr class="text-xs">
                    <td class="py-4 px-6 cell-wrap">
                        <span class="block font-black text-slate-900 dark:text-white">${item.ten_thiet_bi ?? ''}</span>
                        <div class="space-y-0.5 mt-0.5">
                            <span class="block text-[10px] text-slate-400">Nội dung: ${item.noi_dung_bao_tri ?? ''}</span>
                            ${hienThiMaLienKet}
                        </div>
                    </td>
                    <td class="py-4 px-6 text-blue-600 dark:text-blue-400 font-bold">${item.ten_cong_ty ?? 'N/A'}</td>
                    <td class="py-4 px-6 text-right font-black text-slate-800 dark:text-slate-200">${chiPhi} đ</td>
                    <td class="py-4 px-6 text-center">
                        <select onchange="thay_doi_trang_thai_ke_hoach_v2(${item.id ?? 0}, this.value)" class="p-1.5 border rounded-lg text-[11px] font-bold outline-none cursor-pointer ${bgSelect}" ${isDone ? 'disabled' : ''}>
                            <option value="Chờ duyệt"        ${item.trang_thai === 'Chờ duyệt'        ? 'selected' : ''}>Chờ duyệt</option>
                            <option value="Đang tiến hành"   ${item.trang_thai === 'Đang tiến hành'   ? 'selected' : ''}>Đang tiến hành</option>
                            <option value="Đã hoàn thành"    ${item.trang_thai === 'Đã hoàn thành'    ? 'selected' : ''}>Đã hoàn thành ✔</option>
                        </select>
                    </td>
                    <td class="py-4 px-6 cell-wrap">
                        <div class="flex flex-col items-center justify-center space-y-1 text-slate-400">
                            ${!isDone
                                ? `<div>
                                       <button onclick="mo_modal_sua_ke_hoach_doi_tac(${item.id ?? 0})" class="hover:text-amber-500 mr-2 cursor-pointer" title="Sửa"><i class="fa-solid fa-pen-to-square"></i></button>
                                       <button onclick="xu_ly_xoa_ke_hoach_doi_tac(${item.id ?? 0})" class="hover:text-red-500 cursor-pointer" title="Xóa"><i class="fa-solid fa-trash-can"></i></button>
                                   </div>`
                                : `<i class="fa-solid fa-lock text-emerald-500" title="Đã khóa"></i>`}
                            ${nutHopDong}
                        </div>
                    </td>
                </tr>
            `;
        });
    } catch(err) {
        console.error("Lỗi đồng bộ danh sách đối tác ra màn hình:", err);
    }
}

// Hàm gọi sang API liên hoàn vừa viết ở Bước 2
async function thay_doi_trang_thai_ke_hoach_v2(idKếHoạch, trangThaiMới) {
    if (trangThaiMới === 'Đã hoàn thành') {
        const xacNhan = confirm("Xác nhận hoàn thành nhiệm vụ? Hệ thống sẽ tự động lập Phiếu sửa chữa nghiệm thu, sinh Hợp đồng bảo trì và chuyển thiết bị về trạng thái Hoạt động.");
        if (!xacNhan) return dong_bo_tab_lich_trinh_doi_tac();
    }

    try {
        const res = await fetch(`http://localhost:3000/api/baotri/cap-nhat-trang-thai-ke-hoach/${idKếHoạch}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ trang_thai: trangThaiMới })
        });
        const data = await res.json();
        if (!res.ok) return alert(data.error || "Gặp sự cố khi cập nhật luồng");
        alert(data.message);
        dong_bo_tab_lich_trinh_doi_tac();
    } catch (err) { alert("Lỗi mạng: " + err.message); }
}

// Điều khiển sub-tab bảo trì. CHỈ toggle .is-active + .hidden để giữ nguyên
// .tb-subtab base class từ baotri.css. Ghi đè className như phiên bản cũ sẽ
// xóa mất sliding underline gradient của design system.
function chuyen_sub_tab_bao_tri(tabName) {
    const tabs = ['nha-cung-cap', 'lich-trinh-doi-tac', 'hop-dong-vattu'];
    tabs.forEach(t => {
        const btn = document.getElementById(`tab-btn-${t}`);
        const content = document.getElementById(`tab-content-${t}`);
        if (btn) btn.classList.toggle('is-active', t === tabName);
        if (content) content.classList.toggle('hidden', t !== tabName);
    });

    // Điều hướng luồng gọi dữ liệu tương ứng với từng Tab
    if (tabName === 'lich-trinh-doi-tac') {
        dong_bo_tab_lich_trinh_doi_tac();
    }
    else if (tabName === 'hop-dong-vattu') {
        dong_bo_tab_hop_dong();
    }
}
// ----------------- MODAL LẬP KẾ HOẠCH GIAO VIỆC -----------------
async function mo_modal_lap_ke_hoach_doi_tac() {
    document.getElementById('form-ke-hoach-doi-tac').reset();
    document.getElementById('kh-dt-mode').value = 'them';
    document.getElementById('modal-ke-hoach-doi-tac').classList.remove('hidden');

    // Nạp thiết bị lỗi
    try {
        const resTB = await fetch('http://localhost:3000/api/baotri/thiet-bi-sua-doi-tac');
        const listTB = await resTB.json();
        const selTB = document.getElementById('kh-dt-ma-tb');
        selTB.innerHTML = '<option value="">-- Chọn thiết bị đang gặp sự cố --</option>';
        listTB.forEach(tb => selTB.innerHTML += `<option value="${tb.ma_thiet_bi}">[${tb.ma_thiet_bi}] - ${tb.ten_thiet_bi} (${tb.trang_thai})</option>`);

        // Nạp đối tác
        const resDT = await fetch('http://localhost:3000/api/baotri/danh-sach-chon');
        const listDT = await resDT.json();
        const selDT = document.getElementById('kh-dt-ma-doi-tac');
        selDT.innerHTML = '<option value="">-- Chọn đối tác xử lý --</option>';
        listDT.forEach(dt => selDT.innerHTML += `<option value="${dt.ma_doi_tac}">${dt.ten_cong_ty}</option>`);
    } catch(e) { console.log(e); }
}

function dong_modal_lap_ke_hoach_doi_tac() {
    document.getElementById('modal-ke-hoach-doi-tac').classList.add('hidden');
}

// HÀM: Mở modal và nạp dữ liệu cũ để Sửa
async function mo_modal_sua_ke_hoach_doi_tac(id) {
    try {
        // Nạp sẵn select box trước
        await mo_modal_lap_ke_hoach_doi_tac();

        // Chuyển cờ sang chế độ sửa
        document.getElementById('kh-dt-mode').value = 'sua';
        document.getElementById('kh-dt-id').value = id;

        // Gọi API lấy dữ liệu cũ đắp vào form
        const res = await fetch(`http://localhost:3000/api/baotri/ke-hoach-doi-tac/${id}`);
        const data = await res.json();

        document.getElementById('kh-dt-ma-tb').value = data.ma_thiet_bi;
        document.getElementById('kh-dt-ma-doi-tac').value = data.ma_doi_tac;
        document.getElementById('kh-dt-ngay').value = data.ngay_bao_tri;
        document.getElementById('kh-dt-chi-phi').value = data.chi_phi_du_kien;
        document.getElementById('kh-dt-noi-dung').value = data.noi_dung_bao_tri;

    } catch (e) { alert("Lỗi khi tải dữ liệu sửa!"); }
}

// SỰ KIỆN: Xử lý Lưu (Tự động nhận diện Thêm hoặc Sửa)
document.getElementById('form-ke-hoach-doi-tac').addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = document.getElementById('kh-dt-mode').value;
    const id = document.getElementById('kh-dt-id').value;

    const data = {
        ma_thiet_bi: document.getElementById('kh-dt-ma-tb').value,
        ma_doi_tac: document.getElementById('kh-dt-ma-doi-tac').value,
        ngay_bao_tri: document.getElementById('kh-dt-ngay').value,
        chi_phi_du_kien: document.getElementById('kh-dt-chi-phi').value || 0,
        noi_dung_bao_tri: document.getElementById('kh-dt-noi-dung').value,
        ky_thuat_vien: "Đội ngũ đối tác"
    };

    // Quyết định hướng đi của dữ liệu
    const url = mode === 'them' ? 'http://localhost:3000/api/baotri/them-ke-hoach-doi-tac' : `http://localhost:3000/api/baotri/sua-ke-hoach-doi-tac/${id}`;
    const method = mode === 'them' ? 'POST' : 'PUT';

    try {
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            alert(mode === 'them' ? 'Lập kế hoạch thành công!' : 'Sửa kế hoạch thành công!');
            dong_modal_lap_ke_hoach_doi_tac();
            dong_bo_tab_lich_trinh_doi_tac();
        } else {
            const errData = await res.json();
            alert('Máy chủ từ chối: ' + (errData.error || "Lỗi không xác định"));
        }
    } catch(e) { alert('Mất kết nối máy chủ!'); }
});

// HÀM: Xóa kế hoạch khi ấn nút Thùng rác
async function xu_ly_xoa_ke_hoach_doi_tac(id) {
    if(!confirm("Bạn có chắc chắn muốn hủy kế hoạch này? Hệ thống sẽ gỡ bỏ dữ liệu vĩnh viễn.")) return;
    try {
        const res = await fetch(`http://localhost:3000/api/baotri/xoa-ke-hoach-doi-tac/${id}`, { method: 'DELETE' });
        if(res.ok) dong_bo_tab_lich_trinh_doi_tac();
        else alert("Lỗi hệ thống khi xóa!");
    } catch(e) { alert("Lỗi đường truyền mạng!"); }
}

// Mở Modal Hợp đồng & Tự động sinh/tải dữ liệu
async function mo_modal_hop_dong(idKeHoach, maDoiTac, tenThietBi, chiPhiDuKien) {
    document.getElementById('modal-hop-dong').classList.remove('hidden');
    document.getElementById('hd-id-ke-hoach').value = idKeHoach;
    document.getElementById('hd-ma-doi-tac').value = maDoiTac;

    const maHopDong = `HD-SC-${idKeHoach}`;
    document.getElementById('hd-ma-hop-dong').value = maHopDong;

    try {
        const res = await fetch(`http://localhost:3000/api/baotri/chi-tiet-hop-dong/${maHopDong}`);
        const data = await res.json();

        if (data) {
            document.getElementById('hd-ten-hop-dong').value = data.ten_hop_dong;
            document.getElementById('hd-ngay-bat-dau').value = data.ngay_bat_dau;
            document.getElementById('hd-ngay-ket-thuc').value = data.ngay_ket_thuc;
            document.getElementById('hd-gia-tri').value = parseInt(data.gia_tri_hop_dong);
            document.getElementById('hd-trang-thai').value = data.trang_thai;
        } else {
            document.getElementById('hd-ten-hop-dong').value = `Hợp đồng bảo trì sửa chữa thiết bị ${tenThietBi}`;
            const homNay = new Date().toISOString().split('T')[0];
            document.getElementById('hd-ngay-bat-dau').value = homNay;
            document.getElementById('hd-ngay-ket-thuc').value = homNay;
            document.getElementById('hd-gia-tri').value = chiPhiDuKien || 0;
            document.getElementById('hd-trang-thai').value = 'Hiệu lực';
        }
    } catch (e) {
        console.error("Lỗi nạp chi tiết form hợp đồng:", e);
    }
}

function dong_modal_hop_dong() {
    document.getElementById('modal-hop-dong').classList.add('hidden');
}

// Gửi dữ liệu Hợp đồng lên Server
// Gửi dữ liệu Hợp đồng lên Server (Đã nâng cấp bắt lỗi chi tiết)
document.getElementById('form-hop-dong').addEventListener('submit', async (e) => {
    e.preventDefault();

    // Tạo hiệu ứng Loading cho nút Lưu
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang lưu...';
    btn.disabled = true;

    const data = {
        ma_hop_dong: document.getElementById('hd-ma-hop-dong').value,
        ma_doi_tac: document.getElementById('hd-ma-doi-tac').value,
        ten_hop_dong: document.getElementById('hd-ten-hop-dong').value,
        ngay_bat_dau: document.getElementById('hd-ngay-bat-dau').value,
        ngay_ket_thuc: document.getElementById('hd-ngay-ket-thuc').value,
        gia_tri_hop_dong: document.getElementById('hd-gia-tri').value,
        trang_thai: document.getElementById('hd-trang-thai').value,
        id_ke_hoach: document.getElementById('hd-id-ke-hoach').value
    };

    try {
        const res = await fetch('http://localhost:3000/api/baotri/luu-hop-dong', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const result = await res.json(); // Lấy phản hồi từ Server

        if (res.ok) {
            alert("Lưu Hợp đồng & Quyết toán chi phí thành công!");
            dong_modal_hop_dong();
            dong_bo_tab_lich_trinh_doi_tac(); // Cập nhật lại giá tiền trên bảng lịch
            if(!document.getElementById('tab-content-hop-dong-vattu').classList.contains('hidden')) {
                dong_bo_tab_hop_dong();
            }
        } else {
            // 👉 Sẽ báo lỗi chính xác từ DB thay vì báo lỗi chung chung
            alert("Lỗi từ máy chủ: " + (result.error || "Không xác định"));
        }
    } catch(err) {
        alert("Mất kết nối mạng hoặc Server đã tắt! Vui lòng kiểm tra lại Terminal Node.js.");
        console.error(err);
    } finally {
        // Khôi phục nút bấm
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
});

let danhSachHopDongToanBo = [];
// Hàm lấy dữ liệu và vẽ Tab 3
async function dong_bo_tab_hop_dong() {
    try {
        const res = await fetch('http://localhost:3000/api/baotri/danh-sach-hop-dong');
        if (!res.ok) throw new Error("Không thể tải danh sách hợp đồng");

        danhSachHopDongToanBo = await res.json();
        render_bang_hop_dong(danhSachHopDongToanBo);
    } catch (err) {
        console.error("Lỗi đồng bộ tab hợp đồng:", err);
        const tbody = document.getElementById('bang-hop-dong-body');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-red-500 font-bold">Lỗi kết nối máy chủ dữ liệu hợp đồng!</td></tr>`;
        }
    }
}

// Wrapper cũ đã gỡ bỏ — dong_bo_tab_hop_dong() được gọi trực tiếp trong
// hàm chuyen_sub_tab_bao_tri gốc, wrapper này gây double-fetch không cần thiết.

function render_bang_hop_dong(data) {
    const tbody = document.getElementById('bang-hop-dong-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-gray-500 italic dark:text-slate-400">Không tìm thấy bản ghi hợp đồng nào phù hợp.</td></tr>`;
        return;
    }

    data.forEach(item => {
        let mauTrangThai = 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400';
        if (item.trang_thai === 'Chờ ký kết') mauTrangThai = 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400';
        if (item.trang_thai === 'Đã thanh lý') mauTrangThai = 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400';

        const dinhDangTien = parseFloat(item.gia_tri_hop_dong || 0).toLocaleString('vi-VN') + ' đ';
        const ngayBD = new Date(item.ngay_bat_dau).toLocaleDateString('vi-VN');
        const ngayKT = new Date(item.ngay_ket_thuc).toLocaleDateString('vi-VN');

        tbody.innerHTML += `
            <tr class="hover:bg-gray-50/50 dark:hover:bg-slate-800/30 transition border-b border-gray-100 dark:border-slate-800 text-xs">
                <td class="py-4 px-6 font-mono font-bold text-purple-600 dark:text-purple-400">${item.ma_hop_dong}</td>
                <td class="py-4 px-6 font-black text-gray-900 dark:text-white">${item.ten_hop_dong}</td>
                <td class="py-4 px-6 font-bold text-gray-600 dark:text-slate-300">${item.ten_cong_ty || 'Không rõ đối tác'}</td>
                <td class="py-4 px-6 text-center text-gray-500 dark:text-slate-400 font-medium">
                    ${ngayBD} <br> <i class="fa-solid fa-arrow-down text-[8px] my-0.5 text-gray-400"></i> <br> ${ngayKT}
                </td>
                <td class="py-4 px-6 text-right font-black text-gray-800 dark:text-slate-200 text-sm">${dinhDangTien}</td>
                <td class="py-4 px-6 text-center">
                    <span class="px-2.5 py-1 rounded-lg font-bold text-[10px] ${mauTrangThai}">${item.trang_thai}</span>
                </td>
            </tr>
        `;
    });
}

function loc_danh_sach_hop_dong() {
    const inputSearch = document.getElementById('tim-kiem-hop-dong');
    if (!inputSearch) return;

    const tuKhoa = inputSearch.value.trim().toLowerCase();

    if (tuKhoa === '') {
        render_bang_hop_dong(danhSachHopDongToanBo);
        return;
    }

    const ketQuaLoc = danhSachHopDongToanBo.filter(item => {
        const maHD = (item.ma_hop_dong || '').toLowerCase();
        const tenHD = (item.ten_hop_dong || '').toLowerCase();
        const congTy = (item.ten_cong_ty || '').toLowerCase();
        const trangThai = (item.trang_thai || '').toLowerCase();

        return maHD.includes(tuKhoa) ||
            tenHD.includes(tuKhoa) ||
            congTy.includes(tuKhoa) ||
            trangThai.includes(tuKhoa);
    });

    render_bang_hop_dong(ketQuaLoc);
}

// 4. HÀM MỚI 2: Hàm Lập hợp đồng độc lập từ Tab 3 (Gọi danh sách máy đã hoàn thành bảo trì)
async function mo_modal_them_hop_dong_doc_lap() {
    try {
        const res = await fetch('http://localhost:3000/api/baotri/danh-sach-ke-hoach-doi-tac');
        const data = await res.json();
        const dsLichXong = data.filter(item => item.trang_thai === 'Đã hoàn thành');

        if (dsLichXong.length === 0) {
            alert("Hệ thống không ghi nhận thiết bị bảo trì đối tác nào ở trạng thái 'Đã hoàn thành' cần quyết toán hợp đồng!");
            return;
        }

        let menuGoiY = "DANH SÁCH THIẾT BỊ BẢO TRÌ HOÀN THÀNH CẦN QUYẾT TOÁN.\n\nNhập số Thứ Tự (STT) để lập hợp đồng:\n\n";
        dsLichXong.forEach((item, index) => {
            menuGoiY += `${index + 1}. Máy: ${item.ten_thiet_bi} [Mã số: ${item.ma_thiet_bi}] \n   → Đối tác: ${item.ten_cong_ty || 'N/A'}\n\n`;
        });

        const luaChon = prompt(menuGoiY);
        if (luaChon === null) return;

        const indexChon = parseInt(luaChon) - 1;
        if (isNaN(indexChon) || indexChon < 0 || indexChon >= dsLichXong.length) {
            alert("Số thứ tự nhập vào không hợp lệ!");
            return;
        }

        const targetPlan = dsLichXong[indexChon];
        mo_modal_hop_dong(targetPlan.id, targetPlan.ma_doi_tac, targetPlan.ten_thiet_bi, targetPlan.chi_phi_du_kien);
    } catch (err) {
        alert("Không thể tải danh mục thiết bị bảo trì đối tác!");
    }
}


document.addEventListener("DOMContentLoaded", () => {
    const formHD = document.getElementById('form-hop-dong');
    if (!formHD) return;

    formHD.addEventListener('submit', async (e) => {
        e.preventDefault();

        const btnSubmit = e.target.querySelector('button[type="submit"]');
        const originalText = btnSubmit.innerHTML;
        btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang ghi nhận...';
        btnSubmit.disabled = true;

        const data = {
            ma_hop_dong: document.getElementById('hd-ma-hop-dong').value,
            ma_doi_tac: document.getElementById('hd-ma-doi-tac').value,
            ten_hop_dong: document.getElementById('hd-ten-hop-dong').value,
            ngay_bat_dau: document.getElementById('hd-ngay-bat-dau').value,
            ngay_ket_thuc: document.getElementById('hd-ngay-ket-thuc').value,
            gia_tri_hop_dong: document.getElementById('hd-gia-tri').value,
            trang_thai: document.getElementById('hd-trang-thai').value,
            id_ke_hoach: document.getElementById('hd-id-ke-hoach').value
        };

        try {
            const res = await fetch('http://localhost:3000/api/baotri/luu-hop-dong', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await res.json();
            if (res.ok) {
                alert("Ghi nhận thông tin quyết toán hợp đồng thành công!");
                dong_modal_hop_dong();
                dong_bo_tab_hop_dong(); // Tải lại bảng ngay lập tức
            } else {
                alert("Lỗi từ hệ thống dữ liệu: " + result.error);
            }
        } catch (err) {
            alert("Mất kết nối mạng tới máy chủ API!");
        } finally {
            btnSubmit.innerHTML = originalText;
            btnSubmit.disabled = false;
        }
    });
});

// CHÈN VÀO CUỐI FILE: frontend/js/baotri.js
let trang_hien_tai_tab_kiem_dinh = 1;
let debounce_timer_tab_kiem_dinh;

// TÌM ĐẾN HÀM NÀY TRONG FILE: baotri.js
// THAY THẾ CHÍNH XÁC HÀM NÀY TRONG FILE: frontend/js/baotri.js

async function tai_danh_sach_kiem_dinh_tab_co_phan_trang(pageNumber) {
    trang_hien_tai_tab_kiem_dinh = pageNumber;
    const search_keyword = document.getElementById('tim-kiem-kiem-dinh-tab')?.value || '';
    const tbody = document.getElementById('bang-kiem-dinh-tab-body');
    if (!tbody) return;

    try {
        // 🔥 ĐỒNG BỘ FRONTEND: Khóa chặt tham số limit=10 lên chuỗi URL Fetch dữ liệu
        const res = await fetch(`http://localhost:3000/api/baotri/danh-sach-kiem-dinh-phan-trang?search=${encodeURIComponent(search_keyword)}&page=${pageNumber}&limit=10`);
        if (!res.ok) throw new Error("Mất kết nối tới API kiểm định.");
        const packet = await res.json();

        // Xóa sạch dữ liệu cũ hoặc hiển thị thông báo trống 6 cột
        tbody.innerHTML = packet.data.length === 0
            ? `<tr><td colspan="6" class="py-6 text-center italic text-gray-400">Không tìm thấy thiết bị y tế nào thuộc diện quá hạn hoặc sắp kiểm định.</td></tr>`
            : '';

        // STRICT COLUMN POSITION LOCK — 6 <td> khớp <thead>:
        //   1 Mã TB | 2 Tên TB | 3 Model/SN | 4 Khoa | 5 Hạn hiệu lực | 6 Trạng thái
        // Trạng thái → CHẤM MÀU + TOOLTIP:
        //   'Quá kiểm định' → đỏ nhấp nháy (nguy cấp)
        //   'Sắp kiểm định' / khác → cam (cảnh báo)
        packet.data.forEach(t => {
            const trang_thai_txt = t.trang_thai ?? '';
            let dot_classes = 'bg-amber-500 shadow-sm shadow-amber-500/50';
            let tip_chi_tiet = `Trạng thái: Sắp đến hạn kiểm định`;
            if (trang_thai_txt === 'Quá kiểm định') {
                dot_classes = 'bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse';
                tip_chi_tiet = 'Trạng thái: Đã QUÁ HẠN kiểm định';
            } else if (trang_thai_txt) {
                tip_chi_tiet = `Trạng thái: ${trang_thai_txt}`;
            }

            tbody.innerHTML += `
                <tr class="text-xs">
                    <td class="py-3 px-6 font-mono font-bold text-slate-400 dark:text-slate-500">${t.ma_thiet_bi ?? ''}</td>
                    <td class="py-3 px-6 text-slate-900 dark:text-white font-bold">${t.ten_thiet_bi ?? ''}</td>
                    <td class="py-3 px-6 font-mono text-slate-600 dark:text-slate-300">Mod: ${t.model ?? '—'} / SN: ${t.serial_number ?? '—'}</td>
                    <td class="py-3 px-6 text-center uppercase font-bold text-blue-700 dark:text-blue-400">${t.ten_khoa ?? ''}</td>
                    <td class="py-3 px-6 text-center font-mono font-black text-slate-600 dark:text-slate-400">${t.han_kiem_dinh ?? '—'}</td>
                    <td class="py-3 px-6 text-center">
                        <div class="status-dot-wrap" tabindex="0" role="img" aria-label="${tip_chi_tiet}">
                            <span class="status-dot ${dot_classes}"></span>
                            <span class="status-tip" role="tooltip">${tip_chi_tiet}</span>
                        </div>
                    </td>
                </tr>`;
        });

        // Vẽ lại hệ thống nút bấm điều phối thanh trang
        ve_thanh_phan_trang_tab_kiem_dinh(packet.pagination);

    } catch (err) {
        console.error("❌ Lỗi luồng render bảng kiểm định Tab 3:", err);
    }
}

// Hàm vẽ các nút bấm trang 1, 2, 3...
function ve_thanh_phan_trang_tab_kiem_dinh(pagin) {
    const txtInfo = document.getElementById('txt-thong-tin-pages-kiem-dinh');
    const container = document.getElementById('container-nut-pages-kiem-dinh');
    if (!container || !txtInfo) return;

    if (pagin.totalRecords === 0) {
        txtInfo.innerText = "Hiển thị 0 thiết bị";
        container.innerHTML = '';
        return;
    }

    const start_row = (pagin.currentPage - 1) * pagin.limit + 1;
    const end_row = Math.min(pagin.currentPage * pagin.limit, pagin.totalRecords);
    txtInfo.innerText = `Hiển thị từ dòng ${start_row} đến ${end_row} trên tổng số ${pagin.totalRecords} máy cần kiểm định`;

    let html_btn = '';
    // Nút Trang trước
    html_btn += `<button onclick="if(${pagin.currentPage} > 1) tai_danh_sach_kiem_dinh_tab_co_phan_trang(${pagin.currentPage - 1})" class="p-2 border-r border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-400 cursor-pointer"><i class="fa-solid fa-chevron-left"></i></button>`;

    // Vòng lặp in các nút số trang
    for (let i = 1; i <= pagin.totalPages; i++) {
        const active_class = i === pagin.currentPage
            ? 'bg-red-600 text-white font-bold px-3 py-1.5'
            : 'hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-600 dark:text-slate-400 px-3 py-1.5 border-r border-gray-100 dark:border-slate-800 cursor-pointer';
        html_btn += `<button onclick="tai_danh_sach_kiem_dinh_tab_co_phan_trang(${i})" class="${active_class}">${i}</button>`;
    }

    // Nút Trang sau
    html_btn += `<button onclick="if(${pagin.currentPage} < ${pagin.totalPages}) tai_danh_sach_kiem_dinh_tab_co_phan_trang(${pagin.currentPage + 1})" class="p-2 hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-400 cursor-pointer"><i class="fa-solid fa-chevron-right"></i></button>`;
    container.innerHTML = html_btn;
}

// Kỹ thuật Debounce gác cổng thanh gõ tìm kiếm chống nghẽn server
function lang_nghe_tim_kiem_kiem_dinh() {
    clearTimeout(debounce_timer_tab_kiem_dinh);
    debounce_timer_tab_kiem_dinh = setTimeout(() => {
        tai_danh_sach_kiem_dinh_tab_co_phan_trang(1);
    }, 350);
}

// 🔥 LIÊN THÔNG LUỒNG CLICK: Hàm này sẽ thay thế cho hàm dong_bo_tab_hop_dong() cũ để kích hoạt tải trang
function dong_bo_tab_hop_dong() {
    tai_danh_sach_kiem_dinh_tab_co_phan_trang(1);
}

// CHÈN VÀO CUỐI FILE FRONTEND/JS/BAOTRI.JS

function mo_modal_import_batch_pdf() {
    document.getElementById('form-import-batch-pdf').reset();
    document.getElementById('modal-import-batch-pdf').classList.remove('hidden');
}

function dong_modal_import_batch_pdf() {
    document.getElementById('modal-import-batch-pdf').classList.add('hidden');
}

let currentPreviewItems = [];

async function xu_ly_gui_batch_pdf_kiem_dinh(event) {
    event.preventDefault();

    const fileInput = document.getElementById('kd-batch-pdf-file');
    if (!fileInput || fileInput.files.length === 0) return alert("Vui lòng chọn tệp kiểm định cần nạp!");

    const formData = new FormData();
    formData.append('file_pdf_batch', fileInput.files[0]);

    const searchInput = document.getElementById('tim-kiem-kiem-dinh-tab');
    if (searchInput && searchInput.value.trim()) {
        formData.append('search_keyword', searchInput.value.trim());
    }

    const dateInput = document.getElementById('kd-batch-pdf-date');
    if (dateInput && dateInput.value) {
        formData.append('custom_date', dateInput.value);
    }

    // Bật hiệu ứng Loading cho nút xử lý
    const btnSubmit = event.target.querySelector('button[type="submit"]');
    const originalText = btnSubmit.innerHTML;
    btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang bóc tách dữ liệu...`;
    btnSubmit.disabled = true;

    try {
        const res = await fetch('http://localhost:3000/api/baotri/import-batch-pdf', {
            method: 'POST',
            body: formData
        });

        const result = await res.json();

        if (res.ok && result.preview_items) {
            dong_modal_import_batch_pdf();
            mo_modal_preview_import_kd(result.filename, result.preview_items);
        } else {
            let errMsg = "Lỗi bóc tách tệp: " + (result.error || "Cấu trúc văn bản tệp không đúng mẫu.");
            if (result.extracted_text_preview) {
                errMsg += "\n\n📄 Văn bản đọc được từ tệp:\n" + result.extracted_text_preview;
            }
            alert(errMsg);
        }
    } catch (err) {
        alert("Không thể kết nối đường truyền dữ liệu đến máy chủ!");
        console.error(err);
    } finally {
        btnSubmit.innerHTML = originalText;
        btnSubmit.disabled = false;
    }
}

// 🟢 CÁC HÀM XỬ LÝ MODAL XEM TRƯỚC VÀ XÁC NHẬN (GIẢI PHÁP 1)
function mo_modal_preview_import_kd(filename, items) {
    currentPreviewItems = items || [];
    document.getElementById('txt-preview-filename').innerText = `Tệp: ${filename || 'Được tải lên'}`;
    document.getElementById('txt-preview-count').innerText = currentPreviewItems.length;

    const tbody = document.getElementById('bang-preview-kd-body');
    if (!tbody) return;

    if (currentPreviewItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-gray-400 italic">Không có dữ liệu thiết bị nào để xem trước.</td></tr>`;
    } else {
        tbody.innerHTML = '';
        currentPreviewItems.forEach((item, idx) => {
            tbody.innerHTML += `
                <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/40 transition border-b border-gray-100 dark:border-slate-800 text-xs font-semibold">
                    <td class="py-3.5 px-4 text-center">
                        <input type="checkbox" class="chk-preview-item rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer" data-index="${idx}" checked>
                    </td>
                    <td class="py-3.5 px-4 font-mono text-blue-600 dark:text-blue-400 font-bold">${item.serial_number || item.ma_thiet_bi}</td>
                    <td class="py-3.5 px-4 text-gray-900 dark:text-white font-bold">${item.ten_thiet_bi} (${item.model || '—'})</td>
                    <td class="py-3.5 px-4 text-center">
                        <span class="px-2.5 py-1 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 rounded-lg text-[11px] font-bold border border-emerald-200 dark:border-emerald-800"><i class="fa-solid fa-check mr-1"></i>${item.trang_thai_match}</span>
                    </td>
                    <td class="py-3.5 px-4 text-center">
                        <input type="date" id="input-preview-date-${idx}" value="${item.ngay_hieu_luc_moi}" class="p-2 bg-white dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-xs font-bold text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm text-center">
                    </td>
                </tr>
            `;
        });
    }

    document.getElementById('modal-preview-import-kd').classList.remove('hidden');
}

function dong_modal_preview_import_kd() {
    document.getElementById('modal-preview-import-kd').classList.add('hidden');
}

function chon_tat_ca_preview_kd(isChecked) {
    const checkboxes = document.querySelectorAll('.chk-preview-item');
    checkboxes.forEach(cb => cb.checked = isChecked);
}

async function thuc_thi_luu_batch_kd_tu_preview() {
    const checkboxes = document.querySelectorAll('.chk-preview-item:checked');
    if (checkboxes.length === 0) return alert("Vui lòng chọn ít nhất 1 thiết bị trong danh sách để xác nhận lưu!");

    const selectedItems = [];
    checkboxes.forEach(cb => {
        const idx = parseInt(cb.getAttribute('data-index'));
        const origItem = currentPreviewItems[idx];
        const updatedDate = document.getElementById(`input-preview-date-${idx}`).value;

        selectedItems.push({
            ma_thiet_bi: origItem.ma_thiet_bi,
            serial_number: origItem.serial_number,
            ngay_hieu_luc_moi: updatedDate
        });
    });

    if (!confirm(`Xác nhận cập nhật mốc hiệu lực mới vào CSDL cho ${selectedItems.length} thiết bị y tế đã chọn?`)) return;

    try {
        const res = await fetch('http://localhost:3000/api/baotri/xac-nhan-batch-kiem-dinh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ danh_sach_xac_nhan: selectedItems })
        });

        if (res.ok) {
            const msg = await res.text();
            alert("🎉 " + msg);
            dong_modal_preview_import_kd();
            tai_danh_sach_kiem_dinh_tab_co_phan_trang(trang_hien_tai_tab_kiem_dinh);
        } else {
            alert("Lỗi cập nhật CSDL: " + await res.text());
        }
    } catch (err) {
        alert("Mất kết nối máy chủ khi xác nhận lưu.");
    }
}

// 📊 CÁC HÀM XỬ LÝ NHẬP KIỂM ĐỊNH TỪ EXCEL / CSV (GIẢI PHÁP 2)
function mo_modal_import_excel_kd() {
    document.getElementById('form-import-excel-kd').reset();
    document.getElementById('modal-import-excel-kd').classList.remove('hidden');
}

function dong_modal_import_excel_kd() {
    document.getElementById('modal-import-excel-kd').classList.add('hidden');
}

function tai_file_mau_excel_kiem_dinh() {
    const csvContent = "Ma_Thiet_Bi,Hiieu_Luc_Den_Ngay,Ghi_Chu\nTB-001847,25/06/2027,Kiem dinh dinh ky dat tieu chuan\nAPWY02732,25/06/2027,Trung tam Kiem dinh Vinmec cap";
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'Mau_Nhap_Kiem_Dinh_Thiet_Bi.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

async function xu_ly_gui_excel_kiem_dinh(event) {
    event.preventDefault();
    const fileInput = document.getElementById('kd-excel-file');
    if (!fileInput || fileInput.files.length === 0) return alert("Vui lòng chọn tệp Excel / CSV!");

    const formData = new FormData();
    formData.append('file_excel_kd', fileInput.files[0]);

    const btnSubmit = event.target.querySelector('button[type="submit"]');
    const originalText = btnSubmit.innerHTML;
    btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang xử lý Excel...`;
    btnSubmit.disabled = true;

    try {
        const res = await fetch('http://localhost:3000/api/baotri/import-excel-kiem-dinh', {
            method: 'POST',
            body: formData
        });

        const result = await res.json();

        if (res.ok && result.preview_items) {
            dong_modal_import_excel_kd();
            mo_modal_preview_import_kd(result.filename, result.preview_items);
        } else {
            alert("Lỗi nhập Excel: " + (result.error || result.message || "Tệp Excel không đúng định dạng chuẩn."));
        }
    } catch (err) {
        alert("Không thể kết nối máy chủ!");
        console.error(err);
    } finally {
        btnSubmit.innerHTML = originalText;
        btnSubmit.disabled = false;
    }
}