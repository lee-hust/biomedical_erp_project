// =========================================================================
// PHÂN HỆ QUẢN LÝ VẬT TƯ Y TẾ - FRONTEND LOGIC
// =========================================================================
let trang_hien_tai_vattu = 1;
const so_dong_tren_trang_vattu = 10;

// Khởi chạy đồng bộ danh sách khi trang được tải hoàn tất
document.addEventListener("DOMContentLoaded", () => {
    console.log("🚀 Phân hệ Quản lý vật tư tiêu hao y tế khởi động!");
    tai_danh_sach_nhom_dong(); // 👉 Thêm mới: Nạp nhóm vật tư động
    tai_danh_sach_hang_dong(); // Nạp hãng sản xuất động
    dong_bo_danh_sach_vattu();
    tai_chi_so_kpi_vattu(); // Kích hoạt kéo số liệu cho 5 ô thẻ
    if (typeof tai_chi_so_kpi_vattu === "function") tai_chi_so_kpi_vattu();

    // Nạp bảng Quản lý Lô vật tư (Supply Batch Management)
    if (typeof loadSupplyBatchesGrid === "function") loadSupplyBatchesGrid();
});


// Hàm gọi API Backend để nạp số liệu lên 5 ô thẻ thống kê
async function tai_chi_so_kpi_vattu() {
    try {
        const response = await fetch('http://localhost:3000/api/vattu/thong-ke/kpi');
        if (!response.ok) throw new Error("Không lấy được dữ liệu thống kê KPI");

        const kpi = await response.json();
        const e = id => document.getElementById(id);

        // 1-3. Animate integer KPIs
        [
            ['kpi-tong-vattu',   parseInt(kpi.tong_vat_tu)],
            ['kpi-ton-kho-thap', parseInt(kpi.ton_kho_thap)],
            ['kpi-sap-het-han',  parseInt(kpi.sap_het_han)],
            ['kpi-da-het-han',   parseInt(kpi.het_han)],
        ].forEach(([id, v]) => {
            const el = e(id);
            if (el) animateCounter(el, v);
        });

        // 4. Money value with HTML suffix
        const elTien = e('kpi-gia-tri-kho');
        if (elTien) {
            const tong_tien = parseFloat(kpi.gia_tri_ton_kho) || 0;
            animateCounter(elTien, tong_tien, {
                format: v => {
                    if (v >= 1_000_000_000) {
                        return (v / 1_000_000_000).toFixed(2) +
                            ' tỷ <span class="text-xs text-gray-400 font-bold">VND</span>';
                    }
                    return Math.round(v).toLocaleString('vi-VN') +
                        ' <span class="text-xs text-gray-400 font-bold">đ</span>';
                }
            });
        }

    } catch (error) {
        console.error("❌ Gặp lỗi trong tiến trình nạp chỉ số thống kê kho:", error);
    }
}

// Hàm gọi API lấy danh sách vật tư từ Backend và đổ vào bảng HTML
async function dong_bo_danh_sach_vattu() {
    try {
        const nhom = document.getElementById('select-nhom-vattu')?.value || 'all';
        const hang = document.getElementById('select-hang-san-xuat')?.value || 'all';
        const search = document.getElementById('input-tim-kiem')?.value.trim() || '';
        const tuNgay = document.getElementById('loc-tu-ngay')?.value || '';
        const denNgay = document.getElementById('loc-den-ngay')?.value || '';

        // 🔥 ĐÃ SỬA: Bổ sung page và limit truyền lên API Endpoint
        const url = `http://localhost:3000/api/vattu/danh-sach?nhom=${nhom}&hang=${hang}&search=${encodeURIComponent(search)}&tuNgay=${tuNgay}&denNgay=${denNgay}&page=${trang_hien_tai_vattu}&limit=${so_dong_tren_trang_vattu}`;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`Server trả về lỗi: ${res.status}`);

        // Bóc tách dữ liệu theo Object phân trang mới
        const phan_hoi = await res.json();
        const danh_sach = phan_hoi.data;
        const pagination = phan_hoi.pagination;

        const tbody = document.getElementById('bang-vattu-body');
        if (!tbody) return;

        tbody.innerHTML = '';

        if (danh_sach.length === 0) {
            tbody.innerHTML = `<tr><td colspan="13" class="p-4 text-center text-gray-500">Không có dữ liệu vật tư phù hợp!</td></tr>`;
            if(document.getElementById('thong-tin-phan-trang-vattu')) document.getElementById('thong-tin-phan-trang-vattu').innerText = "Hiển thị 0 vật tư";
            if(document.getElementById('nut-phan-trang-vattu')) document.getElementById('nut-phan-trang-vattu').innerHTML = '';
            return;
        }

        danh_sach.forEach((vt, index) => {
            const ton_kho_lo = parseInt(vt.ton_kho_lo || 0);
            const tong_ton_kho = parseInt(vt.tong_ton_kho || 0);
            const toi_thieu = parseInt(vt.muc_toi_thieu || 100);

            let lop_mau_ton = tong_ton_kho <= toi_thieu ? 'text-red-500 font-black animate-pulse' : 'text-slate-900 dark:text-white font-bold';
            let hanDungHienThi = '—';
            let lopMauHanDung = 'text-slate-900 dark:text-white font-bold';
            let so_ngay_con_lai = null;

            if (vt.han_su_dung) {
                const d = new Date(vt.han_su_dung);
                if (!isNaN(d)) {
                    hanDungHienThi = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                    so_ngay_con_lai = Math.ceil((d - new Date().setHours(0,0,0,0)) / (1000 * 60 * 60 * 24));
                    if (so_ngay_con_lai < 0) lopMauHanDung = 'text-red-600 dark:text-red-500 font-black animate-pulse';
                    else if (so_ngay_con_lai <= 30) lopMauHanDung = 'text-amber-500 dark:text-amber-400 font-black';
                }
            }

            // ---- STATUS DOT (thay badge chữ) ----
            // dot_classes: màu theo trạng thái. tip_text: tooltip chi tiết.
            let dot_classes = 'bg-slate-400 shadow-sm shadow-slate-400/40';
            let tip_text = 'Trạng thái: Chưa xác định';
            let da_het_han = so_ngay_con_lai !== null && so_ngay_con_lai < 0;
            let sap_het_han = so_ngay_con_lai !== null && so_ngay_con_lai <= 30;
            let ton_kho_thap = tong_ton_kho <= toi_thieu;

            if (da_het_han) {
                dot_classes = 'bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse';
                tip_text = `Hết hạn: Đã quá hạn ${Math.abs(so_ngay_con_lai)} ngày — Yêu cầu kiểm kê tiêu hủy`;
            } else if (sap_het_han) {
                dot_classes = 'bg-amber-500 shadow-sm shadow-amber-500/50';
                tip_text = `Sắp hết hạn: Còn ${so_ngay_con_lai} ngày — Ưu tiên xuất trước hạn`;
            } else if (ton_kho_thap) {
                dot_classes = 'bg-amber-500 shadow-sm shadow-amber-500/50';
                tip_text = `Tồn kho thấp: Tồn ${tong_ton_kho}, tối thiểu ${toi_thieu} — Cần nhập thêm`;
            } else {
                dot_classes = 'bg-emerald-500 shadow-sm shadow-emerald-500/50';
                tip_text = 'An toàn: Còn hạn sử dụng — Tồn kho đủ';
            }

            // FOCAL POINT: row-level state underlay (shared classes from variations.css).
            // Hết hạn sử dụng → critical (đỏ). Sắp hết hạn / tồn kho thấp → warning (cam).
            let lop_trang_thai_dong = '';
            if (da_het_han) {
                lop_trang_thai_dong = 'status-row-critical';
            } else if (sap_het_han || ton_kho_thap) {
                lop_trang_thai_dong = 'status-row-warning';
            }

            // STRICT COLUMN POSITION LOCK — 13 explicit <td> cells matching the
            // <thead> order exactly (checkbox, Mã, Tên, Nhóm, Đơn vị, Giá nhập,
            // Hãng, LOT, Hạn sử dụng, Tồn kho, Min, Trạng thái, Thao tác).
            // Nullish fallbacks guarantee blank-but-present cells — no left shift.
            tbody.innerHTML += `
                <tr class="${lop_trang_thai_dong} hover:bg-gray-50/80 dark:hover:bg-slate-800/40 border-b border-gray-100 dark:border-slate-700/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors duration-300" style="position:relative;z-index:0">
                    <td class="p-3 text-center"><input type="checkbox" class="rounded border-gray-300"></td>
                    <td class="p-3 text-blue-600 dark:text-blue-400 font-mono font-bold">${vt.ma_vat_tu ?? ''}</td>
                    <td class="p-3 font-bold text-gray-900 dark:text-white">${vt.ten_vat_tu ?? ''}</td>
                    <td class="p-3 text-emerald-600 dark:text-emerald-400 font-semibold">${vt.nhom_vat_tu ?? '—'}</td>
                    <td class="p-3 text-center">${vt.don_vi_tinh ?? '—'}</td>
                    <td class="p-3 text-right font-bold">${Number(vt.gia_nhap || 0).toLocaleString('vi-VN')} đ</td>
                    <td class="p-3">${vt.hang_san_xuat ?? '—'}</td>
                    <td class="p-3 font-mono text-gray-600 dark:text-slate-400">${vt.so_lo_san_xuat ?? '—'}</td>
                    <td class="p-3 text-center ${lopMauHanDung}">${hanDungHienThi}</td>
                    <td class="p-3 text-center ${lop_mau_ton}">${ton_kho_lo}</td>
                    <td class="p-3 text-center">${toi_thieu}</td>
                    <td class="p-3 text-center">
                        <div class="status-dot-wrap" tabindex="0" role="img" aria-label="${tip_text}" onclick="xem_chi_tiet_vattu(${vt.id ?? 0})">
                            <span class="status-dot ${dot_classes}"></span>
                            <span class="status-tip" role="tooltip">${tip_text}</span>
                        </div>
                    </td>
                    <td class="p-3 text-right">
                        <div class="flex items-center justify-end space-x-3">
                            <button onclick="xem_chi_tiet_vattu(${vt.id ?? 0})" class="text-blue-500 hover:text-blue-700 cursor-pointer"><i class="fa-solid fa-eye"></i></button>
                            <button onclick="mo_modal_sua_vattu(${vt.id ?? 0})" class="text-amber-500 hover:text-amber-700 cursor-pointer"><i class="fa-solid fa-pen-to-square"></i></button>
                            <button onclick="xoa_vattu('${vt.id_lo ?? 0}', '${vt.ma_vat_tu ?? ''}', '${vt.so_lo_san_xuat || ''}')" class="text-red-500 hover:text-red-700 cursor-pointer"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </td>
                </tr>`;
        });

        // 🔥 KÍCH HOẠT VẼ THANH ĐIỀU HƯỚNG TRANG VẬT TƯ CHÍNH
        ve_thanh_dieu_huong_phan_trang_vattu(pagination);

    } catch (loi) {
        console.error('LỖI KHÔNG TẢI ĐƯỢC BẢNG:', loi);
    }
}

// 🔥 HÀM BỔ SUNG CHÍNH XÁC: Vẽ nút và kích hoạt sự kiện click nhảy trang
function ve_thanh_dieu_huong_phan_trang_vattu(pagination) {
    const { totalRecords, totalPages, currentPage, limit } = pagination;

    const tu_dong = (currentPage - 1) * limit + 1;
    const den_dong = Math.min(currentPage * limit, totalRecords);

    const txtInfo = document.getElementById('thong-tin-phan-trang-vattu');
    if (txtInfo) {
        txtInfo.innerText = `Hiển thị từ lô dòng thứ ${tu_dong} đến ${den_dong} trong tổng số ${totalRecords} bản ghi danh mục vật tư kho`;
    }

    const khung_chua_nut = document.getElementById('nut-phan-trang-vattu');
    if (!khung_chua_nut) return;
    khung_chua_nut.innerHTML = '';

    // Nút lùi trang
    const disabled_prev = currentPage === 1 ? 'pointer-events-none opacity-40' : 'cursor-pointer';
    let html_nut = `<button onclick="chuyen_trang_vattu(${currentPage - 1})" class="relative inline-flex items-center rounded-l-md px-2 py-2 text-gray-400 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 ${disabled_prev}"><i class="fa-solid fa-chevron-left text-[10px]"></i></button>`;

    // Vòng lặp in các nút số trang
    for (let i = 1; i <= totalPages; i++) {
        if (i === currentPage) {
            html_nut += `<button class="relative z-10 inline-flex items-center bg-[#0064e0] px-3 py-2 text-xs font-bold text-white focus:z-20">${i}</button>`;
        } else {
            html_nut += `<button onclick="chuyen_trang_vattu(${i})" class="relative inline-flex items-center px-3 py-2 text-xs font-semibold text-gray-900 dark:text-slate-300 border border-gray-300 dark:border-slate-700 cursor-pointer">${i}</button>`;
        }
    }

    // Nút tiến trang
    const disabled_next = currentPage === totalPages ? 'pointer-events-none opacity-40' : 'cursor-pointer';
    html_nut += `<button onclick="chuyen_trang_vattu(${currentPage + 1})" class="relative inline-flex items-center rounded-r-md px-2 py-2 text-gray-400 border border-gray-300 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 ${disabled_next}"><i class="fa-solid fa-chevron-right text-[10px]"></i></button>`;

    khung_chua_nut.innerHTML = html_nut;
}

// 🔥 HÀM ĐIỀU HƯỚNG TRANG KHI USER CLICK CHUỘT
function chuyen_trang_vattu(soTrangMoi) {
    trang_hien_tai_vattu = soTrangMoi;
    dong_bo_danh_sach_vattu(); // Gọi lại luồng tải dữ liệu theo trang mới
}
// Hàm kích hoạt tìm kiếm tức thì khi gõ phím
function xu_ly_tim_kiem_vattu() {
    dong_bo_danh_sach_vattu();
}

// Hàm đặt lại bộ lọc
function dat_lai_bo_loc_vattu() {
    trang_hien_tai_vattu = 1; // 🔥 Ép về trang đầu tiên
    if (document.getElementById('select-nhom-vattu')) document.getElementById('select-nhom-vattu').value = 'all';
    if (document.getElementById('select-hang-san-xuat')) document.getElementById('select-hang-san-xuat').value = 'all';
    dong_bo_danh_sach_vattu();
}

// Các hàm đóng mở Modal (Cần bổ sung HTML modal tương ứng)
function mo_modal_them_vattu() { document.getElementById('modal-them-vattu').classList.remove('hidden'); }
function dong_modal_vattu() { document.getElementById('modal-them-vattu').classList.add('hidden'); }

// Xử lý gửi Form thêm mới vật tư lên API
async function xu_ly_luu_vattu(event) {
    event.preventDefault();
    const data = {
        ma_vat_tu: document.getElementById('add-ma-vt').value,
        ten_vat_tu: document.getElementById('add-ten-vt').value,
        nhom_vat_tu: document.getElementById('add-nhom-vt').value,
        don_vi_tinh: document.getElementById('add-dvt').value,
        hang_san_xuat: document.getElementById('add-hang-sx').value,
        gia_nhap: document.getElementById('add-gia-nhap').value,
        so_luong_ton: document.getElementById('add-ton-kho').value,
        muc_toi_thieu: document.getElementById('add-muc-min').value,
        ma_rfid_chip: document.getElementById('add-rfid').value
    };

    try {
        const res = await fetch('http://localhost:3000/api/vattu/them', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (res.ok) {
            alert("Thêm vật tư thành công!");
            dong_modal_vattu();
            dong_bo_danh_sach_vattu();
        } else {
            alert("Lỗi: " + await res.text());
        }
    } catch (e) { alert("Kết nối API thất bại"); }
}

async function tai_danh_sach_hang_dong() {
    try {
        const res = await fetch('http://localhost:3000/api/vattu/danh-sach-hang');
        if (!res.ok) return;
        const danh_sach_hang = await res.json();

        const selectHang = document.getElementById('select-hang-san-xuat');
        if (!selectHang) return;

        // Giữ lại option đầu tiên, xóa các option cũ nếu có
        selectHang.innerHTML = '<option value="all">Tất cả hãng</option>';

        danh_sach_hang.forEach(h => {
            selectHang.innerHTML += `<option value="${h.hang_san_xuat}">${h.hang_san_xuat}</option>`;
        });
    } catch (err) {
        console.error("Lỗi nạp danh sách hãng tự động:", err);
    }
}

// Hàm gọi API lấy nhóm vật tư thực tế và render ra giao diện
async function tai_danh_sach_nhom_dong() {
    try {
        const res = await fetch('http://localhost:3000/api/vattu/danh-sach-nhom');
        if (!res.ok) return;
        const danh_sach_nhom = await res.json();

        const selectNhom = document.getElementById('select-nhom-vattu');
        if (!selectNhom) return;

        // Làm sạch dữ liệu cũ, giữ lại option mặc định
        selectNhom.innerHTML = '<option value="all">Tất cả nhóm vật tư</option>';

        // Đổ dữ liệu động từ PostgreSQL vào select box
        danh_sach_nhom.forEach(n => {
            selectNhom.innerHTML += `<option value="${n.nhom_vat_tu}">${n.nhom_vat_tu}</option>`;
        });
    } catch (err) {
        console.error("Lỗi nạp danh sách nhóm vật tư tự động:", err);
    }
}

// =========================================================================
// LUỒNG XỬ LÝ MỚI: TỰ ĐỘNG HÓA NGHIỆP VỤ NHẬP KHO VẬT TƯ (V2 ĐỘC LẬP)
// =========================================================================

// =========================================================================
// HÀM MỞ MODAL NHẬP / XUẤT KHO VẬT TƯ
// =========================================================================
async function mo_modal_kho(type) {
    const modal = document.getElementById(`modal-${type}-kho`);

    if (!modal) {
        console.warn(`[CẢNH BÁO]: Không tìm thấy modal với ID: modal-${type}-kho`);
        return;
    }

    // 1. Hiển thị modal ngay lập tức để giao diện phản hồi mượt mà
    modal.classList.remove('hidden');

    // 2. Xử lý nạp dữ liệu nền ngầm
    try {
        if (type === 'nhap') {
            // Nạp danh mục vật tư cho form nhập
            await he_thong_tai_danh_muc_vattu_form_nhap();

            // Nếu sau này bạn kích hoạt lại hàm gợi ý, chỉ cần bỏ comment:
            // await nap_goi_y_nhap_kho();
        }
        else if (type === 'xuat') {
            // Đã gỡ bỏ hàm nap_danh_sach_khoa_phong() bị lỗi.
            // Chỉ cần gọi hàm này vì logic lấy khoa phòng đã nằm gọn bên trong nó.
            await nap_goi_y_xuat_kho();
        }
    } catch (error) {
        // Bắt lỗi an toàn, modal vẫn mở để người dùng biết hệ thống đang hoạt động
        console.error(`[LỖI NẠP DỮ LIỆU MODAL ${type.toUpperCase()}]:`, error);
    }
}

function dong_modal_kho(type) {
    // Tìm modal dựa trên loại (xuat hoặc nhap)
    const modal = document.getElementById(`modal-${type}-kho`);

    if (modal) {
        // Thêm class 'hidden' để ẩn modal đi
        modal.classList.add('hidden');
    } else {
        console.error(`Không tìm thấy modal có ID: modal-${type}-kho`);
    }
}

document.getElementById('xuat-ma-vat-tu').addEventListener('blur', async (e) => {
    const maVt = e.target.value;
    if (!maVt) return;

    try {
        const res = await fetch(`http://localhost:3000/api/vattu/thong-tin/${maVt}`);
        const data = await res.json();
        if (data.ten_vat_tu) {
            document.getElementById('xuat-ten-vat-tu').value = data.ten_vat_tu;
        } else {
            alert("Không tìm thấy mã vật tư này!");
            document.getElementById('xuat-ten-vat-tu').value = "";
        }
    } catch (err) {
        console.error("Lỗi lấy thông tin vật tư:", err);
    }
});

// Hàm đóng Modal nhập kho
function dong_modal_nhap_kho() {
    const modalNhap = document.getElementById('modal-nhap-kho');
    if (modalNhap) modalNhap.classList.add('hidden');
}

// Hàm lấy tất cả vật tư hiện có đổ vào select box để người dùng chọn nhanh khi nhập kho
async function he_thong_tai_danh_muc_vattu_form_nhap() {
    const dataList = document.getElementById('goi-y-ma-vt'); // Trỏ vào datalist, KHÔNG phải input
    if (!dataList) return;

    try {
        const res = await fetch('http://localhost:3000/api/vattu/danh-sach');
        const danh_sach = await res.json();

        dataList.innerHTML = '';
        // Lưu danh sách vào bộ nhớ tạm để tự động điền giá cho hàm bên dưới
        window.danhSachVatTuNhapKho = danh_sach;

        danh_sach.forEach(vt => {
            // Đối với datalist, 'value' chính là giá trị sẽ tự động điền vào ô Input (Ta cần Mã vật tư)
            dataList.innerHTML += `<option value="${vt.ma_vat_tu}">${vt.ten_vat_tu}</option>`;
        });
    } catch (err) {
        console.error("❌ Lỗi nạp danh mục vật tư vào form nhập:", err);
    }
}

// Tự động bốc tên vật tư và giá nhập cũ hiển thị lên form khi thay đổi select box
function xu_ly_doi_ma_vat_tu_nhap() {
    const selectVattu = document.getElementById('nhap-ma-vat-tu');
    if (!selectVattu) return;

    const optionDaChon = selectVattu.options[selectVattu.selectedIndex];
    const tenVattu = optionDaChon.getAttribute('data-ten') || '';
    const giaCu = optionDaChon.getAttribute('data-gia') || '';

    if (document.getElementById('nhap-ten-vat-tu')) document.getElementById('nhap-ten-vat-tu').value = tenVattu;
    if (document.getElementById('nhap-gia-vattu')) document.getElementById('nhap-gia-vattu').value = giaCu;
}

// Xử lý đẩy dữ liệu phiếu nhập kho lên Backend Express
async function xu_ly_gui_phieu_nhap_kho(event) {
    event.preventDefault();

    // Thu thập dữ liệu từ các ô Input trên UI (Đã loại bỏ nhom_vat_tu và sửa lỗi cú pháp)
    const data = {
        ma_vat_tu: document.getElementById('nhap-ma-vat-tu').value.trim(),
        so_luong_nhap: document.getElementById('nhap-so-luong').value,
        gia_nhap: document.getElementById('nhap-gia-vattu').value,
        so_lo_san_xuat: document.getElementById('nhap-so-lo').value.trim(),
        han_su_dung: document.getElementById('nhap-han-dung').value,
        ma_kho: document.getElementById('nhap-ma-kho').value.trim(),
        nha_cung_cap: document.getElementById('nhap-ncc').value.trim(), // Thêm dấu phẩy bị thiếu ở đây
        ngay_nhap: document.getElementById('nhap-ngay-nhap').value
    };

    try {
        const res = await fetch('http://localhost:3000/api/vattu/nhap-kho', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const ket_qua = await res.json();
        if (!res.ok) return alert(ket_qua.error || "Gặp sự cố khi thực hiện nhập kho");

        alert(ket_qua.message);

        // Xóa sạch dữ liệu vừa nhập trên form để sẵn sàng cho lần nhập tiếp theo
        event.target.reset();

        // Đóng modal nhập kho
        dong_modal_nhap_kho();

        // Đồng bộ cập nhật lại lưới dữ liệu và các ô KPI thống kê ngoài trang chính
        if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
        if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();

    } catch (err) {
        console.error("❌ Lỗi luồng gửi phiếu nhập kho:", err);
        alert("Mất kết nối máy chủ dữ liệu!");
    }
}

async function xu_ly_nhap_kho(event) {
    event.preventDefault();

    // Thu thập đầy đủ các trường thông tin từ form
    const data = {
        ma_vat_tu: document.getElementById('nhap-ma-vat-tu').value,
        so_luong_nhap: document.getElementById('nhap-so-luong').value,
        gia_nhap: document.getElementById('nhap-gia-vattu').value, // Đã bổ sung trường giá
        so_lo_san_xuat: document.getElementById('nhap-so-lo').value,
        han_su_dung: document.getElementById('nhap-han-dung').value,
        ma_kho: document.getElementById('nhap-ma-kho').value,
        nha_cung_cap: document.getElementById('nhap-ncc').value
    };

    try {
        const res = await fetch('http://localhost:3000/api/vattu/nhap-kho', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const ket_qua = await res.json();

        if (res.ok) {
            alert("Nhập kho thành công!");
            dong_modal_nhap_kho();

            // Làm mới dữ liệu hiển thị
            if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
            if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();

            // Reset form sau khi nhập thành công
            event.target.reset();
        } else {
            // Hiển thị thông báo lỗi chi tiết từ Backend
            alert(ket_qua.error || "Gặp sự cố khi thực hiện nhập kho");
        }
    } catch (err) {
        console.error("❌ Lỗi luồng gửi phiếu nhập kho:", err);
        alert("Không thể kết nối đến máy chủ!");
    }
}

async function nap_danh_sach_nhom_vao_modal() {
    const dataList = document.getElementById('danh-sach-nhom');
    try {
        const res = await fetch('http://localhost:3000/api/vattu/danh-sach-nhom');
        const dsNhom = await res.json();

        dataList.innerHTML = ''; // Xóa cũ
        dsNhom.forEach(n => {
            if (n.nhom_vat_tu) {
                dataList.innerHTML += `<option value="${n.nhom_vat_tu}">`;
            }
        });
    } catch (err) {
        console.error("Lỗi nạp nhóm:", err);
    }
}

async function nap_goi_y_nhap_kho() {
    const fields = [
        { id: 'goi-y-ma-vt', api: '/api/vattu/goi-y/ma-vt' },
        { id: 'goi-y-nhom-vt', api: '/api/vattu/goi-y/nhom-vt' },
        { id: 'goi-y-ma-kho', api: '/api/kho/goi-y' },
        { id: 'goi-y-ncc-quan-ly', api: '/api/ncc/goi-y' }
    ];

    for (const field of fields) {
        try {
            const res = await fetch(`http://localhost:3000${field.api}`);
            const data = await res.json();
            const dataList = document.getElementById(field.id);
            dataList.innerHTML = data.map(item => `<option value="${item}">`).join('');
        } catch (err) {
            console.error(`Lỗi nạp gợi ý cho ${field.id}:`, err);
        }
    }
}

async function xu_ly_gui_phieu_xuat_kho(event) {
    // Ngăn chặn hành vi mặc định của form (tránh reload trang)
    event.preventDefault();

    // 1. Thu thập dữ liệu từ các input
    const data = {
        ma_vat_tu: document.getElementById('xuat-ma-vat-tu').value.trim(),
        so_luong_xuat: parseInt(document.getElementById('xuat-so-luong').value),
        ma_khoa_phong: document.getElementById('xuat-khoa-phong').value
    };

    // 2. Kiểm tra dữ liệu sơ bộ
    if (!data.ma_vat_tu || !data.so_luong_xuat || !data.ma_khoa_phong) {
        alert("Vui lòng điền đầy đủ thông tin xuất kho!");
        return;
    }

    // 3. Gửi dữ liệu tới API Backend
    try {
        const res = await fetch('http://localhost:3000/api/vattu/xuat-kho', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const result = await res.json();

        if (res.ok) {
            alert("Xuất kho thành công!");
            // Đóng modal hoặc reset form sau khi thành công
            document.getElementById('xuat-kho-form').reset();
            // Nếu bạn có hàm đóng modal riêng, hãy gọi ở đây
        } else {
            alert("Lỗi: " + (result.error || "Không thể xuất kho"));
        }
    } catch (err) {
        console.error("Lỗi khi gửi phiếu xuất:", err);
        alert("Không thể kết nối đến máy chủ.");
    }
}

// 1. Biến lưu trữ danh sách vật tư dùng chung cho modal xuất
// Đổi hẳn tên biến để tránh trùng lặp với bất kỳ code cũ nào trong file
let khoDuLieuGoiYXuatthongMinh = [];

async function nap_goi_y_xuat_kho() {
    try {
        const resVt = await fetch('http://localhost:3000/api/vattu/goi-y-xuat-vattu');
        khoDuLieuGoiYXuatthongMinh = await resVt.json();

        const dlMa = document.getElementById('goi-y-xuat-ma');
        const dlTen = document.getElementById('goi-y-xuat-ten');

        // Làm sạch dữ liệu cũ trước khi nạp mới
        dlMa.innerHTML = '';
        dlTen.innerHTML = '';

        // Dùng vòng lặp tường minh thay vì .map().join('')
        khoDuLieuGoiYXuatthongMinh.forEach(v => {
            const optMa = document.createElement('option');
            optMa.value = v.ma_vat_tu;
            dlMa.appendChild(optMa);

            const optTen = document.createElement('option');
            optTen.value = v.ten_vat_tu;
            dlTen.appendChild(optTen);
        });

        // Nạp khoa phòng
        const resKhoa = await fetch('http://localhost:3000/api/vattu/danh-sach-khoa');
        const danhSachKhoa = await resKhoa.json();
        const dlKhoa = document.getElementById('goi-y-xuat-khoa');
        dlKhoa.innerHTML = '';

        danhSachKhoa.forEach(k => {
            const optKhoa = document.createElement('option');
            optKhoa.value = k.ma_khoa;
            optKhoa.textContent = k.ten_khoa; // Hiện tên khoa bên cạnh để nhìn
            dlKhoa.appendChild(optKhoa);
        });

    } catch (err) {
        console.error("❌ Lỗi nạp gợi ý:", err);
    }
}

// Xử lý điền chéo thông minh bằng sự kiện 'input'
document.getElementById('xuat-ma-vat-tu').addEventListener('input', function(e) {
    const giaTriNhap = e.target.value.trim();
    // Chỉ tự động điền ô Tên khi giá trị nhập trùng khớp hoàn toàn với một Mã có trong hệ thống
    if (!giaTriNhap) return;

    const trungKhop = khoDuLieuGoiYXuatthongMinh.find(v => v.ma_vat_tu.toLowerCase() === giaTriNhap.toLowerCase());
    if (trungKhop) {
        document.getElementById('xuat-ten-vat-tu').value = trungKhop.ten_vat_tu;
    }
});

document.getElementById('xuat-ten-vat-tu').addEventListener('input', function(e) {
    const giaTriNhap = e.target.value.trim();
    // Chỉ tự động điền ô Mã khi giá trị nhập trùng khớp hoàn toàn với một Tên có trong hệ thống
    if (!giaTriNhap) return;

    const trungKhop = khoDuLieuGoiYXuatthongMinh.find(v => v.ten_vat_tu.toLowerCase() === giaTriNhap.toLowerCase());
    if (trungKhop) {
        document.getElementById('xuat-ma-vat-tu').value = trungKhop.ma_vat_tu;
    }
});

async function tai_du_lieu_dashboard() {
    // Helper function để render nội dung vào container
    const render = (id, data, mapFn, emptyMsg) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = data.length > 0
            ? data.map(mapFn).join('')
            : `<p class="text-gray-500 text-xs italic">${emptyMsg}</p>`;
    };

    try {
        // Gọi song song cả 2 API để tăng tốc độ tải
        const [resCanhBao, resTop] = await Promise.all([
            fetch('http://localhost:3000/api/vattu/dashboard/canh-bao'),
            fetch('http://localhost:3000/api/vattu/dashboard/top-xuat')
        ]);

        const canhBao = await resCanhBao.json();
        const topXuat = await resTop.json();

        // Render Cảnh báo (Đã cập nhật logic hiển thị nội dung thông minh từ Backend)
        render('danh-sach-canh-bao', canhBao, v => `
            <div class="p-3 mb-3 bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-500/20 rounded-xl text-red-700 dark:text-red-400 text-xs sm:text-sm font-semibold transition-colors duration-300">
                <span class="font-bold text-red-800 dark:text-red-300">● ${v.ten_vat_tu}</span> <br/>
                <span class="text-xs text-red-600 dark:text-red-400 block mt-1 ml-3">- ${v.noi_dung_canh_bao}</span>
            </div>
        `, 'Không có vật tư nào cần chú ý.');

        // Render Top tiêu thụ
        render('danh-sach-top', topXuat, (v, i) => `
            <div class="grid grid-cols-12 items-center px-4 py-3.5 bg-gray-50/50 dark:bg-slate-800/40 rounded-xl border border-gray-100 dark:border-slate-700/30 hover:border-blue-500/50 dark:hover:border-blue-500/50 transition duration-300 mb-2">
                <span class="col-span-1 text-xl font-black text-gray-400 dark:text-slate-500">0${i + 1}</span>
                
                <div class="col-span-5">
                    <p class="text-base font-bold text-gray-900 dark:text-white">${v.ten_vat_tu || 'Chưa cập nhật'}</p>
                    <p class="text-xs text-blue-600 dark:text-blue-400 font-mono mt-0.5">${v.ma_vat_tu}</p>
                </div>
        
                <div class="col-span-3">
                    <span class="px-3 py-1 text-xs rounded-full font-bold bg-gray-200 dark:bg-slate-900 text-gray-700 dark:text-blue-300 border border-gray-300 dark:border-slate-700">
                        ${v.ma_kho || 'CHƯA GÁN KHO'}
                    </span>
                </div>
        
                <div class="col-span-3 text-right">
                    <p class="text-base font-bold text-gray-900 dark:text-white">
                        ${Number(v.tong_xuat).toLocaleString()} <span class="text-[10px] text-gray-500 dark:text-gray-400 font-normal">đv xuất</span>
                    </p>
                    <p class="text-[10px] text-gray-400 dark:text-gray-500 italic mt-0.5">NCC: ${v.nha_cung_cap || 'Khác'}</p>
                </div>
            </div>
        `, 'Không có dữ liệu tiêu thụ.');

    } catch (err) {
        console.error("❌ Lỗi load dashboard:", err);
    }
}

// Gọi hàm ngay khi trang tải xong
document.addEventListener('DOMContentLoaded', () => {
    // 1. Cập nhật ngày tháng ngay khi load
    khoi_tao_badge_thoi_gian();

    // 2. Load dữ liệu từ Database
    tai_du_lieu_dashboard();

    // 3. Tùy chọn: Nếu muốn dữ liệu tự refresh mỗi 1 tiếng (thay vì 10 giây)
    // setInterval(tai_du_lieu_dashboard, 3600000);
});

/**
 * Hàm điều hướng trang đến khu vực Thông báo
 */
function dieu_huong_den_thong_bao() {
    // Đổi ID đích thành 'section-thong-bao' cho phù hợp với ngữ nghĩa
    const khu_vuc_dich = document.getElementById('section-thong-bao');

    if (khu_vuc_dich) {
        khu_vuc_dich.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });

        // Hiệu ứng làm nổi bật khu vực thông báo
        khu_vuc_dich.style.transition = "all 0.5s ease";
        khu_vuc_dich.style.boxShadow = "0 0 0 4px rgba(168, 85, 247, 0.5)";

        setTimeout(() => {
            khu_vuc_dich.style.boxShadow = "none";
        }, 2000);
    } else {
        console.error("Lỗi: Không tìm thấy ID 'section-thong-bao' trong trang HTML.");
    }
}

/**
 * Hàm khởi tạo Badge thời gian đẹp mắt
 * Gọi hàm này 1 lần khi trang tải xong
 */
function khoi_tao_badge_thoi_gian() {
    const el = document.getElementById('thoi-gian-he-thong');
    if (!el) return;

    const hom_nay = new Date();
    // Định dạng ngày
    const day = hom_nay.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });

    // Cập nhật lại HTML với kích thước lớn và cấu trúc đẹp mắt
    el.innerText = day;
}

// =========================================================================
// LOGIC XỬ LÝ MÀN HÌNH XUẤT BÁO CÁO EXCEL (4 SHEETS)
// =========================================================================

function xu_ly_xuat_bao_cao() {
    const modal = document.getElementById('modal-xuat-bao-cao');
    if (modal) modal.classList.remove('hidden');
}

function dong_modal_bao_cao() {
    const modal = document.getElementById('modal-xuat-bao-cao');
    if (modal) modal.classList.add('hidden');
}

async function thuc_thi_xuat_excel(event) {
    event.preventDefault(); // Chặn việc tự động reload trang của Form

    const tuNgay = document.getElementById('bao-cao-tu-ngay').value;
    const denNgay = document.getElementById('bao-cao-den-ngay').value;

    if (new Date(tuNgay) > new Date(denNgay)) {
        alert("Ngày bắt đầu không được lớn hơn ngày kết thúc!");
        return;
    }

    const btnSubmit = document.getElementById('btn-xac-nhan-xuat');
    const textGoc = btnSubmit.innerHTML;

    try {
        // Kích hoạt hiệu ứng loading trên nút
        btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> Đang xử lý...`;
        btnSubmit.disabled = true;

        // Gọi API lên máy chủ
        const res = await fetch(`http://localhost:3000/api/vattu/bao-cao/tong-hop?tuNgay=${tuNgay}&denNgay=${denNgay}`);
        const data = await res.json();

        if (!res.ok) throw new Error(data.error || "Gặp lỗi kết nối");

        // Kiểm tra xem trình duyệt đã nạp thư viện XLSX chưa
        if (typeof XLSX === 'undefined') {
            throw new Error("Không tìm thấy thư viện xuất Excel. Kiểm tra lại thẻ <script>.");
        }

        // Tạo một Workbook (File Excel trắng)
        const wb = XLSX.utils.book_new();

        // 1. Chuẩn bị định dạng dữ liệu cho Bảng Nhập (Bổ sung Tên vật tư, Thành tiền, Kho, Nhà cung cấp)
        const formatDataNhap = data.nhap.map((item, index) => ({
            "STT": index + 1,
            "Mã vật tư": item.ma_vat_tu,
            "Tên vật tư": item.ten_vat_tu,
            "Nhà cung cấp": item.nha_cung_cap,
            "Kho lưu trữ": item.ma_kho,
            "Số lượng nhập": item.so_luong_nhap,
            "Đơn giá (VND)": item.gia_nhap || 0,
            "Thành tiền (VND)": (item.so_luong_nhap * (item.gia_nhap || 0)),
            "Số lô (LOT)": item.so_lo_san_xuat || '',
            "Hạn sử dụng": item.han_su_dung ? new Date(item.han_su_dung).toLocaleDateString('vi-VN') : '',
            "Ngày nhập thực tế": new Date(item.ngay_nhap).toLocaleString('vi-VN')
        }));

        // 2. Chuẩn bị định dạng dữ liệu cho Bảng Xuất (Bổ sung Tên vật tư, Kho xuất)
        const formatDataXuat = data.xuat.map((item, index) => ({
            "STT": index + 1,
            "Mã vật tư": item.ma_vat_tu,
            "Tên vật tư": item.ten_vat_tu,
            "Kho xuất": item.ma_kho,
            "Số lượng xuất": item.so_luong_xuat,
            "Khoa phòng nhận": item.ma_khoa_phong,
            "Ngày xuất thực tế": new Date(item.ngay_xuat).toLocaleString('vi-VN')
        }));

        // 3. Chuẩn bị định dạng cho Bảng Sắp hết hạn (Cảnh báo vàng)
        const formatDataSapHet = data.sapHetHan.map((item, index) => ({
            "STT": index + 1,
            "Mã vật tư": item.ma_vat_tu,
            "Tên vật tư": item.ten_vat_tu || "Chưa cập nhật",
            "Nhà cung cấp": item.nha_cung_cap || "Chưa cập nhật",
            "Kho lưu trữ": item.ma_kho || "Chưa phân kho",
            "Tồn kho hiện tại": item.so_luong_ton,
            "Hạn sử dụng": new Date(item.han_su_dung).toLocaleDateString('vi-VN')
        }));

        // 4. Chuẩn bị định dạng cho Bảng Đã hết hạn (Cảnh báo đỏ)
        const formatDataHetHan = data.hetHan.map((item, index) => ({
            "STT": index + 1,
            "Mã vật tư": item.ma_vat_tu,
            "Tên vật tư": item.ten_vat_tu || "Chưa cập nhật",
            "Nhà cung cấp": item.nha_cung_cap || "Chưa cập nhật",
            "Kho lưu trữ": item.ma_kho || "Chưa phân kho",
            "Tồn kho đóng băng": item.so_luong_ton,
            "Hạn sử dụng": new Date(item.han_su_dung).toLocaleDateString('vi-VN')
        }));

        // Tạo 4 Sheets riêng biệt
        const wsNhap = XLSX.utils.json_to_sheet(formatDataNhap.length ? formatDataNhap : [{"Thông báo": "Không có dữ liệu phát sinh"}]);
        const wsXuat = XLSX.utils.json_to_sheet(formatDataXuat.length ? formatDataXuat : [{"Thông báo": "Không có dữ liệu phát sinh"}]);
        const wsSapHet = XLSX.utils.json_to_sheet(formatDataSapHet.length ? formatDataSapHet : [{"Thông báo": "Không có dữ liệu"}]);
        const wsHetHan = XLSX.utils.json_to_sheet(formatDataHetHan.length ? formatDataHetHan : [{"Thông báo": "Không có dữ liệu"}]);

        // Định dạng độ rộng cột cho đẹp (Tùy chọn)
        const colWidths = [{ wch: 5 }, { wch: 15 }, { wch: 35 }, { wch: 25 }, { wch: 15 }];
        wsNhap['!cols'] = colWidths; wsXuat['!cols'] = colWidths; wsSapHet['!cols'] = colWidths; wsHetHan['!cols'] = colWidths;

        // Đính kèm các Sheets vào file Excel
        XLSX.utils.book_append_sheet(wb, wsNhap, "Dữ liệu Nhập Kho");
        XLSX.utils.book_append_sheet(wb, wsXuat, "Dữ liệu Xuất Kho");
        XLSX.utils.book_append_sheet(wb, wsSapHet, "Cảnh báo - Sắp hết hạn");
        XLSX.utils.book_append_sheet(wb, wsHetHan, "Báo động - Đã hết hạn");

        // Gọi lệnh tạo và tự động tải file xuống máy người dùng
        const fileName = `BaoCao_KhoVatTu_${tuNgay}_den_${denNgay}.xlsx`;
        XLSX.writeFile(wb, fileName);

        // Khôi phục lại giao diện Modal sau khi tải xong
        btnSubmit.innerHTML = textGoc;
        btnSubmit.disabled = false;

        // Kiểm tra xem hàm đóng modal có tồn tại không trước khi gọi
        if (typeof dong_modal_bao_cao === 'function') {
            dong_modal_bao_cao();
        }

    } catch (err) {
        console.error("Lỗi xuất Excel:", err);
        alert("Đã xảy ra sự cố: " + err.message);

        btnSubmit.innerHTML = textGoc;
        btnSubmit.disabled = false;
    }
}
// =========================================================================
// LOGIC ĐỘC LẬP: TẠO NHANH DANH MỤC VẬT TƯ TỪ HEADER
// =========================================================================

function mo_modal_tao_nhanh_vattu() {
    const modal = document.getElementById('modal-tao-nhanh-vattu');
    if(modal) {
        modal.classList.remove('hidden');
        nap_goi_y_nhom_tao_nhanh();
    }
}

function dong_modal_tao_nhanh_vattu() {
    const modal = document.getElementById('modal-tao-nhanh-vattu');
    if(modal) modal.classList.add('hidden');
}

// Nạp danh sách nhóm vào <datalist> của form tạo nhanh
async function nap_goi_y_nhom_tao_nhanh() {
    try {
        const res = await fetch('http://localhost:3000/api/vattu/danh-sach-nhom');
        const dsNhom = await res.json();
        const datalist = document.getElementById('goi-y-nhom-nhanh');
        if (datalist) {
            datalist.innerHTML = dsNhom.map(n => `<option value="${n.nhom_vat_tu}">`).join('');
        }
    } catch(err) { console.error("Lỗi nạp nhóm vật tư:", err); }
}

async function xu_ly_luu_vattu_nhanh(event) {
    event.preventDefault();

    const btn = document.getElementById('btn-submit-vattu-nhanh');
    const txtGoc = btn.innerHTML;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i>ĐANG LƯU...`;
    btn.disabled = true;

    // Trỏ vào các ID mới (nhanh-...)
    const data = {
        ma_vat_tu: document.getElementById('nhanh-ma-vt').value.trim(),
        ten_vat_tu: document.getElementById('nhanh-ten-vt').value.trim(),
        nhom_vat_tu: document.getElementById('nhanh-nhom-vt').value.trim() || null,
        don_vi_tinh: document.getElementById('nhanh-dvt').value.trim() || null
    };

    try {
        // GỌI API MỚI (/tao-nhanh)
        const res = await fetch('http://localhost:3000/api/vattu/tao-nhanh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            alert("Tạo mã vật tư mới thành công!");
            dong_modal_tao_nhanh_vattu();
            event.target.reset();

            // Cập nhật lại giao diện
            if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
            if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();
        } else {
            const loi = await res.text();
            alert("KHÔNG THỂ LƯU: " + loi);
        }
    } catch (e) {
        alert("Lỗi kết nối máy chủ API!");
    } finally {
        btn.innerHTML = txtGoc;
        btn.disabled = false;
    }
}

// =================== XEM CHI TIẾT LÔ VẬT TƯ (click từ status dot) ===================
function xem_chi_tiet_lo_vattu(id_lo, event) {
    if (event) { event.stopPropagation(); }
    const record = (_cache_lo_vat_tu || []).find(r => String(r.id_lo) === String(id_lo));
    if (!record) { alert('Không tìm thấy thông tin lô!'); return; }

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtNum  = (n) => (n === null || n === undefined) ? '—' : Number(n).toLocaleString('vi-VN');
    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (isNaN(dt.getTime())) return d;
        return dt.toLocaleDateString('vi-VN');
    };

    // Bảng ánh xạ trạng thái hạn dùng
    const trangThaiMap = {
        het_han:   { label: 'Đã hết hạn',  cls: 'text-rose-600 dark:text-rose-400 font-black' },
        sap_het:   { label: 'Sắp hết hạn', cls: 'text-amber-600 dark:text-amber-400 font-black' },
        con_han:   { label: 'Còn hạn',       cls: 'text-emerald-600 dark:text-emerald-400 font-black' },
        khong_han: { label: 'Không rõ',      cls: 'text-slate-400' }
    };
    const tt = trangThaiMap[record.trang_thai_han] || trangThaiMap.khong_han;
    const soNgayText = record.so_ngay_con !== null && record.so_ngay_con !== undefined
        ? (record.so_ngay_con < 0
            ? `Quá hạn ${Math.abs(record.so_ngay_con)} ngày`
            : `Còn ${record.so_ngay_con} ngày`)
        : '—';

    document.getElementById('vung-xem-chi-tiet').innerHTML = `
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Mã vật tư</p><p class="font-mono font-bold text-blue-500">${esc(record.ma_vat_tu ?? '')}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Tên vật tư</p><p class="font-bold">${esc(record.ten_vat_tu ?? '')}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Số lô sản xuất</p><p class="font-mono">${esc(record.so_lo_san_xuat ?? '—')}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Hạn sử dụng</p><p class="font-bold">${fmtDate(record.han_su_dung)}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Trạng thái</p><p class="${tt.cls} font-bold">${tt.label}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Thời gian</p><p class="font-semibold">${soNgayText}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Số lượng nhập</p><p class="font-bold">${fmtNum(record.so_luong_nhap)}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Số lượng còn</p><p class="font-bold">${fmtNum(record.so_luong_con)}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Giá nhập</p><p class="font-bold text-emerald-600">${fmtNum(record.gia_nhap)} đ</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Mã kho</p><p class="font-mono">${esc(record.ma_kho ?? '—')}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Nhà cung cấp</p><p>${esc(record.nha_cung_cap ?? '—')}</p></div>
        <div><p class="text-[10px] text-gray-400 font-bold uppercase">Ngày nhập kho</p><p>${fmtDate(record.ngay_nhap_kho)}</p></div>
    `;
    document.getElementById('modal-xem-vattu').classList.remove('hidden');
}
window.xem_chi_tiet_lo_vattu = xem_chi_tiet_lo_vattu;

// =================== XEM CHI TIẾT VẬT TƯ ===================
async function xem_chi_tiet_vattu(id) {
    try {
        const res = await fetch(`http://localhost:3000/api/vattu/chi-tiet/${id}`);
        const vt = await res.json();

        // Định dạng ngày HSD nếu có
        let hsd = '—';
        if(vt.han_su_dung) {
            const d = new Date(vt.han_su_dung);
            hsd = `${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`;
        }

        const html = `
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Mã vật tư</p><p class="font-mono font-bold text-blue-500">${vt.ma_vat_tu}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Tên vật tư</p><p class="font-bold">${vt.ten_vat_tu}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Nhóm</p><p>${vt.nhom_vat_tu || '—'}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Hãng sản xuất</p><p>${vt.hang_san_xuat || '—'}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Giá nhập</p><p class="font-bold text-emerald-500">${Number(vt.gia_nhap || 0).toLocaleString()} đ / ${vt.don_vi_tinh || '—'}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Tồn kho / Tối thiểu</p><p>${vt.so_luong_ton} / ${vt.muc_toi_thieu}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Số LOT</p><p class="font-mono">${vt.so_lo_san_xuat || '—'}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Hạn sử dụng</p><p>${hsd}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Kho lưu trữ</p><p>${vt.ma_kho || '—'}</p></div>
            <div><p class="text-[10px] text-gray-400 font-bold uppercase">Nhà cung cấp</p><p>${vt.nha_cung_cap || '—'}</p></div>
            <div class="col-span-2"><p class="text-[10px] text-gray-400 font-bold uppercase">Mã RFID</p><p class="font-mono text-xs">${vt.ma_rfid_chip || '—'}</p></div>
        `;
        document.getElementById('vung-xem-chi-tiet').innerHTML = html;
        document.getElementById('modal-xem-vattu').classList.remove('hidden');
    } catch(err) { alert("Lỗi tải chi tiết!"); }
}

// =================== MỞ FORM SỬA ===================
async function mo_modal_sua_vattu(id) {
    try {
        const res = await fetch(`http://localhost:3000/api/vattu/chi-tiet/${id}`);
        const vt = await res.json();

        document.getElementById('edit-id').value = vt.id;
        document.getElementById('edit-ma').value = vt.ma_vat_tu;
        document.getElementById('edit-ten').value = vt.ten_vat_tu;
        document.getElementById('edit-nhom').value = vt.nhom_vat_tu || '';
        document.getElementById('edit-dvt').value = vt.don_vi_tinh || '';
        document.getElementById('edit-hang').value = vt.hang_san_xuat || '';
        document.getElementById('edit-gia').value = vt.gia_nhap || 0;
        document.getElementById('edit-ton').value = vt.so_luong_ton || 0;
        document.getElementById('edit-min').value = vt.muc_toi_thieu || 0;
        document.getElementById('edit-kho').value = vt.ma_kho || '';
        document.getElementById('edit-lot').value = vt.so_lo_san_xuat || '';
        document.getElementById('edit-ncc').value = vt.nha_cung_cap || '';
        document.getElementById('edit-rfid').value = vt.ma_rfid_chip || '';

        // Format ngày cho input type="date" (YYYY-MM-DD)
        if(vt.han_su_dung) {
            const d = new Date(vt.han_su_dung);
            document.getElementById('edit-hsd').value = d.toISOString().split('T')[0];
        } else {
            document.getElementById('edit-hsd').value = '';
        }

        document.getElementById('modal-sua-vattu').classList.remove('hidden');
    } catch(err) { alert("Lỗi tải thông tin sửa!"); }
}


// =================== XỬ LÝ LƯU SỬA ===================
async function xu_ly_luu_sua_vattu(event) {
    // Ngăn chặn load lại trang an toàn (tránh lỗi nếu không có event truyền vào)
    if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
    }

    const idInput = document.getElementById('edit-id');
    if (!idInput || !idInput.value) {
        alert("Không xác định được vật tư cần sửa!");
        return;
    }
    const id = idInput.value;

    // Thu thập dữ liệu
    const data = {
        ten_vat_tu: document.getElementById('edit-ten').value,
        nhom_vat_tu: document.getElementById('edit-nhom').value,
        don_vi_tinh: document.getElementById('edit-dvt').value,
        hang_san_xuat: document.getElementById('edit-hang').value,
        gia_nhap: document.getElementById('edit-gia').value || 0,
        so_luong_ton: document.getElementById('edit-ton').value || 0,
        muc_toi_thieu: document.getElementById('edit-min').value || 0,
        ma_kho: document.getElementById('edit-kho').value,
        so_lot: document.getElementById('edit-lot').value,
        han_su_dung: document.getElementById('edit-hsd').value || null,
        nha_cung_cap: document.getElementById('edit-ncc').value,
        ma_rfid_chip: document.getElementById('edit-rfid').value
    };

    try {
        const res = await fetch(`http://localhost:3000/api/vattu/sua/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            alert("Cập nhật thành công!");

            // Đóng Modal an toàn
            const modal = document.getElementById('modal-sua-vattu');
            if (modal) modal.classList.add('hidden');

            // Đồng bộ lại dữ liệu không gây xung đột nhờ kiểm tra typeof
            if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
            if (typeof dong_bo_danh_sach_tieu_hao === 'function') dong_bo_danh_sach_tieu_hao();
            if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();
        } else {
            const loi = await res.text();
            alert("Lỗi server: " + loi);
        }
    } catch(e) {
        alert("Không thể kết nối đến máy chủ API!");
        console.error(e);
    }
}

// =================== HỦY SỐ LƯỢNG LÔ VẬT TƯ ===================
async function xoa_vattu(id_lo, ma_vat_tu, so_lot) {
    // Nếu dòng này là hàng hiển thị không có lô, chặn không cho hủy
    if (!id_lo || id_lo === 'null' || id_lo === 'undefined') {
        alert(`Mã [${ma_vat_tu}] hiện không có lô hàng nào khả dụng để hủy!`);
        return;
    }

    const xacNhan = confirm(`CẢNH BÁO: Bạn có chắc chắn muốn xuất hủy toàn bộ số lượng đang còn của Lô [${so_lot}] thuộc mã [${ma_vat_tu}] về 0 không?`);

    if (xacNhan) {
        try {
            // Gọi API bằng phương thức PUT tới endpoint /huy-lo mới
            const res = await fetch(`http://localhost:3000/api/vattu/huy-lo/${id_lo}`, {
                method: 'PUT'
            });

            if (res.ok) {
                // Hủy xong thì tự động load lại giao diện
                if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
                if (typeof dong_bo_danh_sach_tieu_hao === 'function') dong_bo_danh_sach_tieu_hao();
                if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();
            } else {
                const err = await res.json();
                alert("Lỗi: " + (err.error || "Hệ thống từ chối hủy lô!"));
            }
        } catch(e) {
            alert("Mất kết nối với máy chủ cơ sở dữ liệu!");
            console.error(e);
        }
    }
}

document.getElementById('nhap-ma-vat-tu')?.addEventListener('input', function(e) {
    const maNhap = e.target.value.trim();
    if (!window.danhSachVatTuNhapKho) return;

    // Tìm vật tư khớp với mã vừa chọn
    const vtTrungKhop = window.danhSachVatTuNhapKho.find(v => v.ma_vat_tu === maNhap);

    if (vtTrungKhop) {
        // Tự động điền luôn Giá nhập cũ để thủ kho không phải gõ lại
        if (document.getElementById('nhap-gia-vattu')) {
            document.getElementById('nhap-gia-vattu').value = vtTrungKhop.gia_nhap || 0;
        }
    }
});

document.addEventListener("DOMContentLoaded", () => {
    // Tự động gọt khoảng trắng cho ô nhập mã vật tư khi người dùng nhập xong (click ra ngoài)
    const inputMaVatTu = document.getElementById('nhap-ma-vat-tu');
    if (inputMaVatTu) {
        inputMaVatTu.addEventListener('blur', function(e) {
            e.target.value = e.target.value.trim();
        });
    }

    // Làm tương tự cho ô Số Lô để tránh lỗi tương lai
    const inputSoLo = document.getElementById('nhap-so-lo');
    if (inputSoLo) {
        inputSoLo.addEventListener('blur', function(e) {
            e.target.value = e.target.value.trim();
        });
    }
});

// =========================================================================
// TẠO PHIẾU HÀNG LOẠT - Dropdown + Excel Import/Export
// =========================================================================
// Header tiếng Việt hiển thị trong file Excel ↔ key snake_case gửi lên API
const CAU_TRUC_MAU_NHAP_KHO = [
    { key: 'ma_vat_tu',      viLabel: 'Mã vật tư',       required: true,  example: 'VT-0001' },
    { key: 'so_luong_nhap',  viLabel: 'Số lượng nhập',   required: true,  example: 100 },
    { key: 'so_lo_san_xuat', viLabel: 'Số lô sản xuất',  required: false, example: 'LOT-2026-A' },
    { key: 'han_su_dung',    viLabel: 'Hạn sử dụng',     required: false, example: '2027-12-31' },
    { key: 'gia_nhap',       viLabel: 'Giá nhập',        required: false, example: 15000 },
    { key: 'ma_kho',         viLabel: 'Mã kho',          required: false, example: 'KHO-TT' },
    { key: 'nha_cung_cap',   viLabel: 'Nhà cung cấp',    required: false, example: 'Công ty XYZ' },
    { key: 'ngay_nhap',      viLabel: 'Ngày nhập',       required: false, example: '2026-07-03' }
];

const CAU_TRUC_MAU_XUAT_KHO = [
    { key: 'ma_vat_tu',     viLabel: 'Mã vật tư',      required: true,  example: 'VT-0001' },
    { key: 'so_luong_xuat', viLabel: 'Số lượng xuất',  required: true,  example: 50 },
    { key: 'ma_khoa_phong', viLabel: 'Mã khoa phòng',  required: false, example: 'KP-NOI' }
];

// Sanitize header Excel về dạng tiếng Việt SẠCH, giữ nguyên dấu.
// Chức năng: trim + strip mọi biến thể chú thích/đánh dấu bắt buộc:
//   • "(*)", "( * )", "(＊)", "( )"
//   • "*", "＊" đứng riêng
//   • "[BẮT BUỘC]", "[Tùy chọn]", "[…]" — mọi chỉ dẫn trong ngoặc vuông
//   • Khoảng trắng thừa
// Ví dụ:
//   "Mã vật tư (*)"          →  "Mã vật tư"
//   "Mã vật tư*"             →  "Mã vật tư"
//   "Số Seri [BẮT BUỘC]"     →  "Số Seri"
//   "Ngày Sử Dụng [Tùy chọn]" →  "Ngày Sử Dụng"
// Kết quả CHƯA phải key snake_case — để có key, gọi tiếp _chuan_hoa_ten_cot.
function _lam_sach_header_excel(rawHeader) {
    if (rawHeader === null || rawHeader === undefined) return '';
    return String(rawHeader)
        .replace(/\[[^\]]*\]/g, ' ')          // "[BẮT BUỘC]", "[Tùy chọn]", bất cứ "[…]"
        .replace(/\(\s*[\*＊]?\s*\)/g, ' ')   // "(*)", "( * )", "( )"
        .replace(/[\*＊]/g, ' ')              // bare "*", "＊" ở bất kỳ vị trí
        .replace(/\s+/g, ' ')                 // gộp khoảng trắng liên tiếp
        .trim();
}

// Sanitize GIÁ TRỊ Ô (không phải header) — xử lý mọi chỉ dẫn dạng "[BẮT BUỘC]",
// "[Tùy chọn]" mà người dùng vô tình để lại trong file mẫu.
//   "VT-0001 [BẮT BUỘC]"  →  "VT-0001"
//   "[Tùy chọn]"          →  null
//   50                    →  50 (số nguyên vẹn)
//   Date object           →  Date object (nguyên vẹn cho parser ngày)
function _lam_sach_gia_tri_o(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (value instanceof Date) return value;
    const cleaned = String(value)
        .replace(/\[[^\]]*\]/g, '')           // strip "[…]" annotations
        .replace(/\s+/g, ' ')
        .trim();
    return cleaned === '' ? null : cleaned;
}

// Chuẩn hóa 1 chuỗi tên cột về dạng có thể so khớp linh hoạt:
//  - Bỏ mọi đánh dấu bắt buộc: "(*)", "( * )", "*", "＊", có thể kèm khoảng trắng bao quanh
//  - Bỏ dấu tiếng Việt qua NFD + lược bỏ dấu tổ hợp U+0300..U+036F
//  - Chuyển đ/Đ → d
//  - Lower-case, gộp ký tự lạ thành "_"
// Nhờ đó "Mã vật tư", "Mã vật tư (*)", "Mã vật tư*", "MÃ VẬT TƯ  " đều ánh xạ về "ma_vat_tu".
function _chuan_hoa_ten_cot(s) {
    if (s === null || s === undefined) return '';
    return String(s)
        // 1. Cắt trắng đầu/cuối trước để regex đánh dấu bắt được ký tự "*" ở cuối
        .trim()
        // 2. Loại bỏ mọi biến thể đánh dấu bắt buộc: "(*)", "( * )", "*", "＊", "[BẮT BUỘC]", "[…]"
        .replace(/\[[^\]]*\]/g, ' ')                  // "[BẮT BUỘC]", "[Tùy chọn]"
        .replace(/[\s]*\(\s*[\*＊]\s*\)[\s]*/g, ' ')  // "(*)", "( * )"
        .replace(/[\s]*[\*＊][\s]*/g, ' ')            // "*", "＊" đứng riêng
        // 3. Bỏ dấu tiếng Việt qua chuẩn Unicode NFD (U+0300..U+036F là dải combining marks)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        // 4. Xử lý ký tự đ/Đ (không phân rã bằng NFD)
        .replace(/[đĐ]/g, 'd')
        // 5. Lower-case + gộp ký tự lạ thành gạch dưới
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

// Dựng row-object trả về từ SheetJS thành object theo key snake_case backend
function _map_row_theo_cau_truc(rawRow, cauTruc) {
    // Chuẩn bị lookup: normalized column → cấu hình
    const lookup = new Map();
    cauTruc.forEach(c => {
        lookup.set(_chuan_hoa_ten_cot(c.viLabel), c);
        lookup.set(_chuan_hoa_ten_cot(c.key), c);      // chấp nhận cả header snake_case (tương thích ngược)
    });

    const mapped = {};
    Object.keys(rawRow).forEach(colName => {
        const cfg = lookup.get(_chuan_hoa_ten_cot(colName));
        // Sanitize giá trị ô để loại "[BẮT BUỘC]" / "[Tùy chọn]" người dùng vô tình để lại
        if (cfg) mapped[cfg.key] = _lam_sach_gia_tri_o(rawRow[colName]);
    });
    return mapped;
}

// Kiểm tra bắt buộc: throw Error nếu thiếu, thông báo rõ dòng nào thiếu cột nào (theo tên tiếng Việt)
function _validate_bat_buoc(mapped, cauTruc, soDong) {
    const thieu = cauTruc
        .filter(c => c.required)
        .filter(c => {
            const v = mapped[c.key];
            return v === null || v === undefined || String(v).trim() === '';
        })
        .map(c => c.viLabel);
    if (thieu.length > 0) {
        throw new Error(`Dòng ${soDong}: thiếu cột bắt buộc [${thieu.join(', ')}]`);
    }
    // Số lượng phải > 0 nếu có
    if (mapped.so_luong_nhap !== undefined && Number(mapped.so_luong_nhap) <= 0) {
        throw new Error(`Dòng ${soDong}: [Số lượng nhập] phải lớn hơn 0`);
    }
    if (mapped.so_luong_xuat !== undefined && Number(mapped.so_luong_xuat) <= 0) {
        throw new Error(`Dòng ${soDong}: [Số lượng xuất] phải lớn hơn 0`);
    }
}

function toggle_dropdown_tao_phieu(event) {
    if (event) event.stopPropagation();
    const dd = document.getElementById('dropdown-tao-phieu');
    if (dd) dd.classList.toggle('hidden');
}

// Đóng dropdown khi click ra ngoài
document.addEventListener('click', (e) => {
    const wrap = document.getElementById('wrap-tao-phieu');
    const dd = document.getElementById('dropdown-tao-phieu');
    if (wrap && dd && !wrap.contains(e.target)) {
        dd.classList.add('hidden');
    }
});

function _dong_dropdown_tao_phieu() {
    const dd = document.getElementById('dropdown-tao-phieu');
    if (dd) dd.classList.add('hidden');
}

function _kiem_tra_xlsx() {
    if (typeof XLSX === 'undefined') {
        alert("Thư viện XLSX chưa tải xong. Vui lòng thử lại sau vài giây.");
        return false;
    }
    return true;
}

function _sinh_file_mau(cauTruc, tenSheet, tenFile) {
    const headerViWithMark = cauTruc.map(c => c.viLabel + (c.required ? ' (*)' : ''));
    const exampleRow = {};
    cauTruc.forEach((c, i) => { exampleRow[headerViWithMark[i]] = c.example; });

    const ws = XLSX.utils.json_to_sheet([exampleRow], { header: headerViWithMark });
    ws['!cols'] = cauTruc.map(() => ({ wch: 22 }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tenSheet);
    XLSX.writeFile(wb, tenFile);
}

// 1. Mẫu Excel Nhập kho
function tai_mau_excel_nhap_kho() {
    _dong_dropdown_tao_phieu();
    if (!_kiem_tra_xlsx()) return;
    _sinh_file_mau(CAU_TRUC_MAU_NHAP_KHO, "Mau_Nhap_Kho", "Mau_Excel_Nhap_Kho_VatTu.xlsx");
}

// 2. Mẫu Excel Xuất kho
function tai_mau_excel_xuat_kho() {
    _dong_dropdown_tao_phieu();
    if (!_kiem_tra_xlsx()) return;
    _sinh_file_mau(CAU_TRUC_MAU_XUAT_KHO, "Mau_Xuat_Kho", "Mau_Excel_Xuat_Kho_VatTu.xlsx");
}

// 3 & 4. Trigger file input
function chon_file_nhap_kho() {
    _dong_dropdown_tao_phieu();
    const inp = document.getElementById('input-file-nhap-kho');
    if (inp) { inp.value = ''; inp.click(); }
}
function chon_file_xuat_kho() {
    _dong_dropdown_tao_phieu();
    const inp = document.getElementById('input-file-xuat-kho');
    if (inp) { inp.value = ''; inp.click(); }
}

// Parse workbook → array of row objects (first sheet)
async function _doc_file_excel(file) {
    if (!_kiem_tra_xlsx()) return null;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { defval: null, raw: false });
}

// Chuẩn hóa ngày về YYYY-MM-DD nếu là Date/chuỗi
function _chuan_hoa_ngay(v) {
    if (!v) return null;
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return s;
}

// 3. Upload Nhập kho
async function xu_ly_upload_nhap_kho(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
        const rows = await _doc_file_excel(file);
        if (!rows || rows.length === 0) {
            alert("File Excel rỗng hoặc sai định dạng!");
            return;
        }

        let ok = 0, fail = 0;
        const errors = [];
        for (let i = 0; i < rows.length; i++) {
            const soDong = i + 2; // dòng 1 là header
            const mapped = _map_row_theo_cau_truc(rows[i], CAU_TRUC_MAU_NHAP_KHO);
            try {
                _validate_bat_buoc(mapped, CAU_TRUC_MAU_NHAP_KHO, soDong);
            } catch (ve) {
                fail++; errors.push(ve.message); continue;
            }

            const payload = {
                ma_vat_tu:      String(mapped.ma_vat_tu).trim(),
                so_luong_nhap:  Number(mapped.so_luong_nhap),
                so_lo_san_xuat: mapped.so_lo_san_xuat ? String(mapped.so_lo_san_xuat).trim() : null,
                han_su_dung:    _chuan_hoa_ngay(mapped.han_su_dung),
                gia_nhap:       mapped.gia_nhap !== null && mapped.gia_nhap !== undefined && String(mapped.gia_nhap).trim() !== '' ? Number(mapped.gia_nhap) : null,
                ma_kho:         mapped.ma_kho ? String(mapped.ma_kho).trim() : null,
                nha_cung_cap:   mapped.nha_cung_cap ? String(mapped.nha_cung_cap).trim() : null,
                ngay_nhap:      _chuan_hoa_ngay(mapped.ngay_nhap)
            };

            try {
                const res = await fetch(`${window.API_BASE_URL}/api/vattu/nhap-kho`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (res.ok) ok++;
                else {
                    fail++;
                    const err = await res.json().catch(() => ({}));
                    errors.push(`Dòng ${soDong}: ${err.error || res.statusText}`);
                }
            } catch (e) {
                fail++; errors.push(`Dòng ${soDong}: ${e.message}`);
            }
        }

        alert(`Nhập kho hàng loạt xong.\n✔ Thành công: ${ok}\n✖ Thất bại: ${fail}` +
              (errors.length ? `\n\nChi tiết lỗi (5 đầu):\n- ${errors.slice(0, 5).join('\n- ')}` : ''));
        if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
        if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();
    } catch (err) {
        console.error(err);
        alert("Lỗi đọc file Excel: " + err.message);
    }
}

// 4. Upload Xuất kho
async function xu_ly_upload_xuat_kho(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
        const rows = await _doc_file_excel(file);
        if (!rows || rows.length === 0) {
            alert("File Excel rỗng hoặc sai định dạng!");
            return;
        }

        let ok = 0, fail = 0;
        const errors = [];
        for (let i = 0; i < rows.length; i++) {
            const soDong = i + 2;
            const mapped = _map_row_theo_cau_truc(rows[i], CAU_TRUC_MAU_XUAT_KHO);
            try {
                _validate_bat_buoc(mapped, CAU_TRUC_MAU_XUAT_KHO, soDong);
            } catch (ve) {
                fail++; errors.push(ve.message); continue;
            }

            const payload = {
                ma_vat_tu:     String(mapped.ma_vat_tu).trim(),
                so_luong_xuat: Number(mapped.so_luong_xuat),
                ma_khoa_phong: mapped.ma_khoa_phong ? String(mapped.ma_khoa_phong).trim() : null
            };

            try {
                const res = await fetch(`${window.API_BASE_URL}/api/vattu/xuat-kho`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (res.ok) ok++;
                else {
                    fail++;
                    const err = await res.json().catch(() => ({}));
                    errors.push(`Dòng ${soDong}: ${err.error || res.statusText}`);
                }
            } catch (e) {
                fail++; errors.push(`Dòng ${soDong}: ${e.message}`);
            }
        }

        alert(`Xuất kho hàng loạt xong.\n✔ Thành công: ${ok}\n✖ Thất bại: ${fail}` +
              (errors.length ? `\n\nChi tiết lỗi (5 đầu):\n- ${errors.slice(0, 5).join('\n- ')}` : ''));
        if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
        if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();
    } catch (err) {
        console.error(err);
        alert("Lỗi đọc file Excel: " + err.message);
    }
}

// =========================================================================
// QUẢN LÝ LÔ VẬT TƯ (Supply Batch Management) — client-side pagination
// Nạp toàn bộ danh sách lô từ API /api/vattu/danh_sach_lo (đã có ORDER BY
// hạn sử dụng), phân trang tại chỗ 10 dòng/trang, hỗ trợ lọc realtime qua
// input #loc-lo-vt. Filter reset trang về 1.
// =========================================================================
const LO_VT_ROWS_PER_PAGE = 10;
let _cache_lo_vat_tu   = [];   // Toàn bộ dữ liệu tải từ backend
let _view_lo_vat_tu    = [];   // Dữ liệu đang hiển thị (đã lọc theo #loc-lo-vt)
let _lo_vt_current_page = 1;

async function loadSupplyBatchesGrid() {
    const tbody = document.getElementById('bang-lo-vattu-body');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center text-gray-400 dark:text-slate-500 italic">
        <i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang tải danh sách lô...
    </td></tr>`;

    try {
        const res = await fetch(`${window.API_BASE_URL}/api/vattu/danh_sach_lo`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        _cache_lo_vat_tu = await res.json();
        _view_lo_vat_tu  = _cache_lo_vat_tu;
        _lo_vt_current_page = 1;
        _render_bang_lo_vat_tu();
    } catch (err) {
        console.error("Lỗi tải danh sách lô:", err);
        tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center text-red-500 font-bold">
            <i class="fa-solid fa-circle-exclamation mr-1"></i>Không tải được danh sách lô: ${err.message}
        </td></tr>`;
    }
}

function loc_bang_lo_vat_tu() {
    const q = (document.getElementById('loc-lo-vt')?.value || '').trim().toLowerCase();
    _view_lo_vat_tu = !q
        ? _cache_lo_vat_tu
        : _cache_lo_vat_tu.filter(r =>
            (r.ma_vat_tu       || '').toLowerCase().includes(q) ||
            (r.ten_vat_tu      || '').toLowerCase().includes(q) ||
            (r.so_lo_san_xuat  || '').toLowerCase().includes(q)
        );
    _lo_vt_current_page = 1;   // Lọc thì luôn trở về trang đầu
    _render_bang_lo_vat_tu();
}

/**
 * Chuyển trang khi user click nút Prev / Next / số trang.
 * Clamp trong khoảng [1, totalPages] để tránh crash khi filter co dữ liệu.
 */
function chuyen_trang_lo_vat_tu(soTrangMoi) {
    const total = Math.max(1, Math.ceil(_view_lo_vat_tu.length / LO_VT_ROWS_PER_PAGE));
    _lo_vt_current_page = Math.min(Math.max(1, soTrangMoi), total);
    _render_bang_lo_vat_tu();
}
window.chuyen_trang_lo_vat_tu = chuyen_trang_lo_vat_tu;

function _render_bang_lo_vat_tu() {
    const tbody   = document.getElementById('bang-lo-vattu-body');
    const counter = document.getElementById('tong-so-lo-hien-thi');
    if (!tbody) return;

    const rows = _view_lo_vat_tu;

    if (!rows || rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center text-gray-400 dark:text-slate-500 italic">
            Không có lô vật tư nào để hiển thị
        </td></tr>`;
        if (counter) counter.textContent = 'Hiển thị 0 lô';
        ve_thanh_dieu_huong_lo_vat_tu({ totalRecords: 0, totalPages: 0, currentPage: 1 });
        return;
    }

    // Cắt page hiện tại
    const totalPages = Math.max(1, Math.ceil(rows.length / LO_VT_ROWS_PER_PAGE));
    if (_lo_vt_current_page > totalPages) _lo_vt_current_page = totalPages;
    const startIdx = (_lo_vt_current_page - 1) * LO_VT_ROWS_PER_PAGE;
    const pageRows = rows.slice(startIdx, startIdx + LO_VT_ROWS_PER_PAGE);

    const fmtNum  = (n) => (n === null || n === undefined) ? '—' : Number(n).toLocaleString('vi-VN');
    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (isNaN(dt.getTime())) return d;
        return dt.toLocaleDateString('vi-VN');
    };

    // Escape để chống XSS khi ten_vat_tu / nha_cung_cap có ký tự đặc biệt
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    // STRICT COLUMN POSITION LOCK — 10 explicit <td> cells matching the <thead>
    // order: Mã | Tên | Số lô | Hạn dùng | Trạng thái | SL nhập | Giá nhập | Kho | NCC | Ngày nhập.
    // Every field passes through esc() (which already applies ??) so NULL/undefined
    // renders as empty — adjacent cells can never shift left.
    //
    // FOCAL POINT: lot đã hết hạn → .status-row-critical; sắp hết hạn → .status-row-warning.
    // Cả 2 class dùng background + animation trên <tr>, và ::before trên <td:first-child>
    // (KHÔNG dùng ::before trên <tr> vì sẽ đẻ ra anonymous table cell làm lệch cột).
    const html = pageRows.map(r => {
        let lop_trang_thai_dong = '';
        if (r.trang_thai_han === 'het_han')      lop_trang_thai_dong = 'status-row-critical';
        else if (r.trang_thai_han === 'sap_het') lop_trang_thai_dong = 'status-row-warning';

        let subHan = '';
        if (r.so_ngay_con !== null && r.so_ngay_con !== undefined) {
            const n = Number(r.so_ngay_con);
            subHan = n < 0
                ? `<span class="block text-[9px] text-red-500 font-semibold mt-0.5">Quá hạn ${Math.abs(n)} ngày</span>`
                : n <= 30
                    ? `<span class="block text-[9px] text-orange-500 font-semibold mt-0.5">Còn ${n} ngày</span>`
                    : `<span class="block text-[9px] text-gray-400 font-medium mt-0.5">Còn ${n} ngày</span>`;
        }

        // ---- STATUS DOT (thay badge chữ) ----
        let dot_classes = 'bg-slate-400 shadow-sm shadow-slate-400/40';
        let tip_text = 'Chưa xác định hạn dùng';
        if (r.trang_thai_han === 'het_han') {
            dot_classes = 'bg-rose-500 shadow-sm shadow-rose-500/50 animate-pulse';
            tip_text = `Hết hạn: Đã quá hạn ${Math.abs(r.so_ngay_con || 0)} ngày — Yêu cầu kiểm kê tiêu hủy`;
        } else if (r.trang_thai_han === 'sap_het') {
            dot_classes = 'bg-amber-500 shadow-sm shadow-amber-500/50';
            tip_text = `Sắp hết hạn: Còn ${r.so_ngay_con || 0} ngày — Lưu ý xuất trước hạn`;
        } else if (r.trang_thai_han === 'con_han') {
            dot_classes = 'bg-emerald-500 shadow-sm shadow-emerald-500/50';
            tip_text = `Còn hạn — Còn ${r.so_ngay_con || 0} ngày`;
        }

        // STRICT COLUMN POSITION LOCK — 10 explicit <td> cells matching the
        // <thead> order: Mã | Tên | Số lô | Hạn dùng | Trạng thái | SL nhập
        // | Giá nhập | Kho | NCC | Ngày nhập.
        return `
            <tr class="${lop_trang_thai_dong} hover:bg-blue-50/30 dark:hover:bg-slate-800/40 transition-colors duration-300" style="position:relative;z-index:0">
                <td class="p-3 pl-6 font-mono text-[11px] font-bold text-slate-900 dark:text-white">${esc(r.ma_vat_tu ?? '')}</td>
                <td class="p-3 text-slate-800 dark:text-slate-200">${esc(r.ten_vat_tu ?? '')}</td>
                <td class="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">${esc(r.so_lo_san_xuat ?? '')}</td>
                <td class="p-3">${fmtDate(r.han_su_dung)}${subHan}</td>
                <td class="p-3 text-center">
                    <div class="status-dot-wrap" tabindex="0" role="img" aria-label="${tip_text}" onclick="xem_chi_tiet_lo_vattu('${r.id_lo}', event)">
                        <span class="status-dot ${dot_classes}"></span>
                        <span class="status-tip" role="tooltip">${tip_text}</span>
                    </div>
                </td>
                <td class="p-3 text-right font-bold text-slate-900 dark:text-white">${fmtNum(r.so_luong_nhap)}
                    ${r.so_luong_con !== null && r.so_luong_con !== undefined
                        ? `<span class="block text-[9px] text-slate-400 font-medium mt-0.5">Còn: ${fmtNum(r.so_luong_con)}</span>`
                        : ''}
                </td>
                <td class="p-3 text-right text-slate-700 dark:text-slate-300">${fmtNum(r.gia_nhap)}</td>
                <td class="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">${esc(r.ma_kho ?? '—')}</td>
                <td class="p-3 text-slate-600 dark:text-slate-400">${esc(r.nha_cung_cap ?? '—')}</td>
                <td class="p-3 pr-6 text-slate-500 dark:text-slate-500 text-[11px]">${fmtDate(r.ngay_nhap_kho)}</td>
            </tr>
        `;
    }).join('');

    tbody.innerHTML = html;

    if (counter) {
        counter.textContent = rows.length !== _cache_lo_vat_tu.length
            ? `Hiển thị ${rows.length} lô / ${_cache_lo_vat_tu.length}`
            : `Tổng cộng ${rows.length} lô`;
    }

    ve_thanh_dieu_huong_lo_vat_tu({
        totalRecords: rows.length,
        totalPages,
        currentPage:  _lo_vt_current_page
    });
}

/**
 * Vẽ thanh phân trang cho Lô vật tư — prev / số trang / next.
 * Trang hiện tại nổi xanh, các nút disabled mờ đi để tránh double-click.
 */
function ve_thanh_dieu_huong_lo_vat_tu({ totalRecords, totalPages, currentPage }) {
    const info = document.getElementById('thong-tin-phan-trang-lo-vt');
    const nav  = document.getElementById('nut-phan-trang-lo-vt');
    if (!info || !nav) return;

    if (!totalRecords) {
        info.textContent = 'Hiển thị 0 lô';
        nav.innerHTML = '';
        return;
    }

    const tu  = (currentPage - 1) * LO_VT_ROWS_PER_PAGE + 1;
    const den = Math.min(currentPage * LO_VT_ROWS_PER_PAGE, totalRecords);
    info.textContent = `Hiển thị từ lô dòng thứ ${tu} đến ${den} trong tổng số ${totalRecords} lô vật tư`;

    const btnBase = 'relative inline-flex items-center px-3 py-2 text-xs font-semibold border-r border-gray-200 dark:border-slate-700 transition-colors duration-200';
    const btnIdle = 'text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-700 cursor-pointer';
    const btnDone = 'z-10 bg-[#0064e0] text-white font-bold';
    const btnMute = 'text-slate-300 dark:text-slate-600 pointer-events-none';

    let html = '';

    // Prev
    html += `<button type="button"
        onclick="chuyen_trang_lo_vat_tu(${currentPage - 1})"
        class="${btnBase} rounded-l-xl ${currentPage === 1 ? btnMute : btnIdle}"
        aria-label="Trang trước">
        <i class="fa-solid fa-chevron-left text-[10px]"></i>
    </button>`;

    // Compact page number strip — always show first/last, ellipsis for middle
    const pages = _tinh_danh_sach_trang(currentPage, totalPages);
    pages.forEach(p => {
        if (p === '…') {
            html += `<span class="${btnBase} text-slate-400 dark:text-slate-500 pointer-events-none">…</span>`;
        } else {
            html += `<button type="button"
                onclick="chuyen_trang_lo_vat_tu(${p})"
                class="${btnBase} ${p === currentPage ? btnDone : btnIdle}"
                aria-current="${p === currentPage ? 'page' : 'false'}">${p}</button>`;
        }
    });

    // Next
    html += `<button type="button"
        onclick="chuyen_trang_lo_vat_tu(${currentPage + 1})"
        class="${btnBase} rounded-r-xl border-r-0 ${currentPage === totalPages ? btnMute : btnIdle}"
        aria-label="Trang sau">
        <i class="fa-solid fa-chevron-right text-[10px]"></i>
    </button>`;

    nav.innerHTML = html;
}

/**
 * Sinh dãy số trang nén — hiển thị đầu/cuối + lân cận trang hiện tại,
 * chèn '…' vào khoảng cách xa. Ví dụ 1..20 khi ở trang 10 → [1, '…', 8, 9, 10, 11, 12, '…', 20].
 */
function _tinh_danh_sach_trang(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const out = new Set([1, 2, total - 1, total, current - 1, current, current + 1]);
    const sorted = [...out].filter(n => n >= 1 && n <= total).sort((a, b) => a - b);
    const withGaps = [];
    let prev = 0;
    for (const n of sorted) {
        if (n - prev > 1) withGaps.push('…');
        withGaps.push(n);
        prev = n;
    }
    return withGaps;
}

// =========================================================================
// NHẬP DANH MỤC VẬT TƯ HÀNG LOẠT TỪ EXCEL (Master catalog UPSERT)
// Ghi thẳng vào public.vat_tu — không đụng public.lo_vat_tu.
// Cấu trúc cột khớp DDL thực tế.
// =========================================================================
// Cấu trúc mẫu — sample values chứa chú thích "[BẮT BUỘC]" / "[Tùy chọn]" để
// người dùng biết cột nào bắt buộc; parser sẽ tự strip chú thích khi import.
const CAU_TRUC_DANH_MUC_VT = [
    { key: 'ma_vat_tu',     viLabel: 'Mã vật tư',            required: true,  example: 'VT-0001 [BẮT BUỘC]' },
    { key: 'ten_vat_tu',    viLabel: 'Tên vật tư',           required: true,  example: 'Găng tay y tế [BẮT BUỘC]' },
    { key: 'nhom_vat_tu',   viLabel: 'Nhóm vật tư',          required: false, example: 'Vật tư tiêu hao' },
    { key: 'don_vi_tinh',   viLabel: 'Đơn vị tính',          required: false, example: 'Hộp' },
    { key: 'hang_san_xuat', viLabel: 'Hãng sản xuất',        required: false, example: 'Ansell' },
    { key: 'gia_nhap',      viLabel: 'Giá nhập đầu kỳ',      required: false, example: 125000 },
    { key: 'so_luong_ton',  viLabel: 'Số lượng tồn đầu kỳ',  required: false, example: 50 },
    { key: 'muc_toi_thieu', viLabel: 'Mức tối thiểu',        required: false, example: 100 },
    { key: 'ma_rfid_chip',  viLabel: 'Mã chip RFID',         required: false, example: '[Tùy chọn]' },
    { key: 'ma_kho',        viLabel: 'Mã kho',               required: false, example: 'KHO-TT' },
    { key: 'nha_cung_cap',  viLabel: 'Nhà cung cấp',         required: false, example: 'Công ty CP Y Tế' }
];

// Bảng ánh xạ chính thức: Tiêu đề Excel tiếng Việt → key snake_case gửi backend.
// Được `_map_row_theo_cau_truc` dùng để nhận diện cột sau khi header đã qua
// `_chuan_hoa_ten_cot` (đã strip trim + (*) + * + dấu tiếng Việt).
// Cả 3 dạng sau đều khớp cùng 1 key nhờ pipeline sanitize:
//   "Mã vật tư"   |   "Mã vật tư (*)"   |   "Mã vật tư*"   →   ma_vat_tu
const MAP_HEADER_VN_TO_KEY = Object.freeze({
    'Mã vật tư':             'ma_vat_tu',
    'Tên vật tư':            'ten_vat_tu',
    'Nhóm vật tư':           'nhom_vat_tu',
    'Đơn vị tính':           'don_vi_tinh',
    'Hãng sản xuất':         'hang_san_xuat',
    'Giá nhập đầu kỳ':       'gia_nhap',
    'Số lượng tồn đầu kỳ':   'so_luong_ton',
    'Mức tối thiểu':         'muc_toi_thieu',
    'Mã chip RFID':          'ma_rfid_chip',
    'Mã kho':                'ma_kho',
    'Nhà cung cấp':          'nha_cung_cap'
});

// Sinh CSV mẫu — headers có đánh dấu "(*)" cho 2 cột bắt buộc; sample row
// chứa chú thích "[BẮT BUỘC]" / "[Tùy chọn]" đúng theo spec. Cả hai loại chú
// thích đều được sanitize tự động khi import (xem _lam_sach_header_excel + _lam_sach_gia_tri_o).
function tai_file_excel_mau_vattu() {
    const headers   = CAU_TRUC_DANH_MUC_VT.map(c => c.viLabel + (c.required ? ' (*)' : ''));
    const sampleRow = CAU_TRUC_DANH_MUC_VT.map(c => c.example);

    const escapeCell = (v) => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const toRow = (arr) => arr.map(escapeCell).join(',');

    const csv = '﻿' + [toRow(headers), toRow(sampleRow)].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Mau_Danh_Muc_VatTu.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

async function xu_ly_upload_danh_muc_vattu(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const statusEl = document.getElementById('trang-thai-import-danh-muc');
    const setStatus = (html, cls) => {
        if (!statusEl) return;
        statusEl.className = `text-[11px] font-semibold mt-2 text-center ${cls || ''}`;
        statusEl.innerHTML = html;
        statusEl.classList.remove('hidden');
    };

    try {
        setStatus(`<i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang đọc file...`, 'text-blue-600');

        const rows = await _doc_file_excel(file);
        if (!rows || rows.length === 0) {
            setStatus('File Excel rỗng hoặc sai định dạng!', 'text-red-500');
            return;
        }

        // Chuẩn hóa row: chấp nhận header tiếng Việt (Mã vật tư/Tên vật tư/...) hoặc snake_case
        const payload = rows.map(r => _map_row_theo_cau_truc(r, CAU_TRUC_DANH_MUC_VT));

        setStatus(`<i class="fa-solid fa-cloud-arrow-up mr-1"></i>Đang ghi ${payload.length} vật tư vào danh mục...`, 'text-blue-600');

        const res = await fetch(`${window.API_BASE_URL}/api/vattu/import-catalog-quick`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: payload })
        });

        const ket_qua = await res.json();
        if (!res.ok) {
            setStatus(`❌ ${ket_qua.error || 'Lỗi máy chủ'}`, 'text-red-500');
            return;
        }

        // Thông báo kết quả trong modal + refresh dữ liệu bảng chính
        const summary =
            `✅ Thêm mới: ${ket_qua.so_luong_them_moi || 0} · ` +
            `Cập nhật: ${ket_qua.so_luong_cap_nhat || 0}` +
            (ket_qua.so_luong_loi > 0 ? ` · Bỏ qua: ${ket_qua.so_luong_loi}` : '');
        setStatus(summary, ket_qua.so_luong_loi > 0 ? 'text-orange-600' : 'text-emerald-600');

        // Bung dialog chi tiết nếu có lỗi để admin biết dòng nào cần sửa
        if (Array.isArray(ket_qua.chi_tiet_loi) && ket_qua.chi_tiet_loi.length > 0) {
            alert(
                `Nhập danh mục xong.\n` +
                `✔ Thêm mới: ${ket_qua.so_luong_them_moi}\n` +
                `↻ Cập nhật: ${ket_qua.so_luong_cap_nhat}\n` +
                `✖ Bỏ qua: ${ket_qua.so_luong_loi}\n\n` +
                `Chi tiết lỗi (${ket_qua.chi_tiet_loi.length} dòng):\n- ${ket_qua.chi_tiet_loi.join('\n- ')}`
            );
        }

        // Refresh bảng danh sách vật tư + KPI + gợi ý nhóm
        if (typeof dong_bo_danh_sach_vattu === 'function') dong_bo_danh_sach_vattu();
        if (typeof tai_chi_so_kpi_vattu === 'function') tai_chi_so_kpi_vattu();
        if (typeof tai_danh_sach_nhom_dong === 'function') tai_danh_sach_nhom_dong();

    } catch (err) {
        console.error(err);
        setStatus(`❌ Lỗi đọc file: ${err.message}`, 'text-red-500');
    } finally {
        // Reset input để lần sau có thể chọn lại chính file đó
        event.target.value = '';
    }
}


