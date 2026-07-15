// =========================================================================
// 🏥 PHÂN HỆ QUẢN LÝ CA PHẪU THUẬT & CHUẨN BỊ BỘ KIT (Frontend Logic)
// =========================================================================

let danhSachPhauThuat = [];
let caMoHienTai = null;
let currentSubTab = 'thiet-bi';
let nhatKyCaMoList = [];
let danhMucKhoTong = { thiet_bi: [], vat_tu: [] };

// 🟢 ENGINE PHÂN TRANG TOÀN CỤC LINH HOẠT
const PhanTrangEngine = {
    trangThai: {},
    khoiTao: function(idBang, toanBoDuLieu, hamRenderCallback, soDongMotTrang = 5) {
        this.trangThai[idBang] = {
            duLieu: toanBoDuLieu || [],
            trangHienTai: 1,
            soDong: soDongMotTrang,
            hamRender: hamRenderCallback
        };
        this.hienThi(idBang);
    },
    chuyenTrang: function(idBang, trangMoi) {
        if (!this.trangThai[idBang]) return;
        this.trangThai[idBang].trangHienTai = trangMoi;
        this.hienThi(idBang);
    },
    hienThi: function(idBang) {
        const state = this.trangThai[idBang];
        const tongSoDong = state.duLieu.length;
        const batDau = (state.trangHienTai - 1) * state.soDong;
        const ketThuc = Math.min(batDau + state.soDong, tongSoDong);
        const duLieuTrangNay = state.duLieu.slice(batDau, ketThuc);

        state.hamRender(duLieuTrangNay);
        this.veThanhPhanTrang(idBang, batDau, ketThuc, tongSoDong, state.trangHienTai, Math.ceil(tongSoDong / state.soDong) || 1);
    },
    veThanhPhanTrang: function(idBang, batDau, ketThuc, tong, trangHienTai, tongTrang) {
        const thongTinEl = document.getElementById(`thong-tin-phan-trang-${idBang}`);
        const nutEl = document.getElementById(`nut-phan-trang-${idBang}`);
        if (!thongTinEl || !nutEl) return;

        if (tong === 0) {
            thongTinEl.innerHTML = '';
            nutEl.innerHTML = '';
            return;
        }

        thongTinEl.innerHTML = `Hiển thị <span class="font-bold text-gray-700 dark:text-white">${batDau + 1}</span> đến <span class="font-bold text-gray-700 dark:text-white">${ketThuc}</span> trong tổng số <span class="font-bold text-blue-600 dark:text-blue-400">${tong}</span> mục`;

        let html = `<button onclick="PhanTrangEngine.chuyenTrang('${idBang}', ${trangHienTai - 1})" ${trangHienTai === 1 ? 'disabled' : ''} class="relative inline-flex items-center rounded-l-md px-2.5 py-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"><i class="fa-solid fa-chevron-left text-[10px]"></i></button>`;

        for (let i = 1; i <= tongTrang; i++) {
            if (i === trangHienTai) {
                html += `<button class="relative z-10 inline-flex items-center bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm">${i}</button>`;
            } else {
                html += `<button onclick="PhanTrangEngine.chuyenTrang('${idBang}', ${i})" class="relative inline-flex items-center px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 transition cursor-pointer">${i}</button>`;
            }
        }

        html += `<button onclick="PhanTrangEngine.chuyenTrang('${idBang}', ${trangHienTai + 1})" ${trangHienTai === tongTrang ? 'disabled' : ''} class="relative inline-flex items-center rounded-r-md px-2.5 py-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"><i class="fa-solid fa-chevron-right text-[10px]"></i></button>`;

        nutEl.innerHTML = html;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    khoi_tao_trang_phau_thuat();
});

let fpStart, fpEnd;
function initFlatpickr() {
    fpStart = flatpickr("#schedule-start-time", {
        enableTime: true,
        dateFormat: "Y-m-d H:i",
        time_24hr: true,
        locale: "vn",
        onChange: function(selectedDates, dateStr) {
            if (fpEnd) {
                fpEnd.set("minDate", dateStr);
            }
            xu_ly_doi_thoi_gian_ca_mo();
        }
    });
    
    fpEnd = flatpickr("#schedule-end-time", {
        enableTime: true,
        dateFormat: "Y-m-d H:i",
        time_24hr: true,
        locale: "vn",
        onChange: function(selectedDates, dateStr) {
            xu_ly_doi_thoi_gian_ca_mo();
        }
    });
}

async function khoi_tao_trang_phau_thuat() {
    await tai_danh_muc_kho_tong();
    await tai_danh_sach_phau_thuat();
    initFlatpickr();
    await tai_lich_trinh_phau_thuat();
}

function mo_modal_them_loai_phau_thuat() {
    document.getElementById('form-them-loai-phau-thuat').reset();
    document.getElementById('modal-them-loai-phau-thuat').classList.remove('hidden');
}

function dong_modal_them_loai_phau_thuat() {
    document.getElementById('modal-them-loai-phau-thuat').classList.add('hidden');
}

async function xu_ly_them_loai_phau_thuat(event) {
    event.preventDefault();
    const ma = document.getElementById('new-pt-ma').value.trim();
    const ten = document.getElementById('new-pt-ten').value.trim();
    const khoa = document.getElementById('new-pt-khoa').value.trim();
    const mota = document.getElementById('new-pt-mota').value.trim();

    if (!ma || !ten) return alert("Vui lòng điền mã và tên ca phẫu thuật!");

    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/them-loai-phau-thuat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_pt: ma,
                ten_pt: ten,
                chuyen_khoa: khoa,
                mo_ta: mota
            })
        });

        if (res.ok) {
            alert("🎉 Đã thêm thành công ca phẫu thuật mới vào CSDL!");
            dong_modal_them_loai_phau_thuat();
            await tai_danh_sach_phau_thuat();
            chon_loai_phau_thuat(ma);
        } else {
            alert("Lỗi thêm phẫu thuật: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối mạng.");
    }
}

// 1. Nạp toàn bộ danh mục thiết bị và vật tư kho tổng vào danh sách gợi ý thông minh
async function tai_danh_muc_kho_tong() {
    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/danh-muc-kho-tong');
        if (res.ok) {
            danhMucKhoTong = await res.json();
            
            const listTb = document.getElementById('list-thiet-bi-goi-y');
            const listVt = document.getElementById('list-vat-tu-goi-y');

            if (listTb) {
                listTb.innerHTML = '';
                danhMucKhoTong.thiet_bi.forEach(t => {
                    const seriStr = t.serial_number ? `[Seri: ${t.serial_number}]` : '';
                    listTb.innerHTML += `<option value="${seriStr} [Mã: ${t.ma_thiet_bi}] ${t.ten_thiet_bi} (${t.model || ''})"></option>`;
                });
            }

            if (listVt) {
                listVt.innerHTML = '';
                danhMucKhoTong.vat_tu.forEach(v => {
                    listVt.innerHTML += `<option value="[Mã: ${v.ma_vat_tu}] ${v.ten_vat_tu} (Tồn: ${v.so_luong_ton} ${v.don_vi_tinh})"></option>`;
                });
            }
        }
    } catch (e) {
        console.error("Lỗi nạp kho tổng:", e);
    }
}

// 2. Nạp danh mục các loại phẫu thuật vào dropdown/danh sách
async function tai_danh_sach_phau_thuat() {
    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/danh-sach');
        if (!res.ok) throw new Error("Không thể nạp danh mục phẫu thuật");
        danhSachPhauThuat = await res.json();

        const selectPt = document.getElementById('select-loai-phau-thuat');
        if (selectPt) {
            const currentVal = selectPt.value;
            selectPt.innerHTML = '';
            danhSachPhauThuat.forEach((pt) => {
                selectPt.innerHTML += `<option value="${pt.ma_pt}">[${pt.ma_pt}] - ${pt.ten_pt} (${pt.chuyen_khoa})</option>`;
            });

            if (currentVal && danhSachPhauThuat.some(p => p.ma_pt === currentVal)) {
                selectPt.value = currentVal;
            } else if (danhSachPhauThuat.length > 0) {
                chon_loai_phau_thuat(danhSachPhauThuat[0].ma_pt);
            }
        }
    } catch (err) {
        console.error("Lỗi tai_danh_sach_phau_thuat:", err);
    }
}

// 3. Tải chi tiết thiết bị & vật tư khi chọn một loại phẫu thuật cụ thể (Kích hoạt Phân trang tự động)
async function chon_loai_phau_thuat(ma_pt) {
    const containerTb = document.getElementById('bang-thiet-bi-pt-body');
    const txtTenPt = document.getElementById('txt-ten-phau-thuat');
    const txtChuyenKhoa = document.getElementById('txt-chuyen-khoa-pt');
    const txtMoTa = document.getElementById('txt-mo-ta-pt');
    const badgeSanSang = document.getElementById('badge-trang-thai-san-sang');

    if (containerTb) containerTb.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-gray-400 font-medium"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang đối chiếu thiết bị & vật tư từ CSDL...</td></tr>`;

    try {
        const res = await fetch(`http://localhost:3000/api/phauthuat/chi-tiet/${ma_pt}`);
        if (!res.ok) throw new Error("Không thể tải chi tiết ca mổ");
        caMoHienTai = await res.json();

        const pt = caMoHienTai.phau_thuat;
        if (txtTenPt) txtTenPt.innerText = pt.ten_pt;
        if (txtChuyenKhoa) txtChuyenKhoa.innerText = pt.chuyen_khoa;
        if (txtMoTa) txtMoTa.innerText = pt.mo_ta;

        // KÍCH HOẠT PHÂN TRANG CHO THIẾT BỊ VÀ VẬT TƯ
        PhanTrangEngine.khoiTao('thiet-bi-pt', caMoHienTai.danh_sach_thiet_bi, render_danh_sach_thiet_bi_pt, 5);
        PhanTrangEngine.khoiTao('vat-tu-pt', caMoHienTai.danh_sach_vat_tu, render_danh_sach_vat_tu_pt, 5);

        const isDevicesReady = caMoHienTai.danh_sach_thiet_bi.length > 0 && caMoHienTai.danh_sach_thiet_bi.every(t => t.trang_thai === 'Hoạt động' || t.trang_thai === 'Sắp kiểm định');
        const isSuppliesReady = caMoHienTai.danh_sach_vat_tu.length > 0 && caMoHienTai.danh_sach_vat_tu.every(v => v.trang_thai_kho === 'Đủ hàng');

        if (badgeSanSang) {
            if (isDevicesReady && isSuppliesReady) {
                badgeSanSang.className = "px-3 py-1.5 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-extrabold flex items-center space-x-1.5 border border-emerald-300 dark:border-emerald-700";
                badgeSanSang.innerHTML = `<i class="fa-solid fa-circle-check text-base"></i> <span>ĐỦ ĐIỀU KIỆN SẴN SÀNG THỰC HIỆN CA MỔ</span>`;
            } else {
                let reason = [];
                if (!isDevicesReady) reason.push("có thiết bị hỏng/quá kiểm định");
                if (!isSuppliesReady) reason.push("thiếu vật tư kho");
                
                badgeSanSang.className = "px-3 py-1.5 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 rounded-full text-xs font-extrabold flex items-center space-x-1.5 border border-red-300 dark:border-red-700";
                badgeSanSang.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-base"></i> <span>CHƯA ĐỦ ĐIỀU KIỆN CA MỔ (${reason.join(', ')})</span>`;
            }
        }
    } catch (err) {
        console.error("Lỗi chon_loai_phau_thuat:", err);
    }
}

function render_danh_sach_thiet_bi_pt(listTb) {
    const tbody = document.getElementById('bang-thiet-bi-pt-body');
    if (!tbody) return;

    if (!listTb || listTb.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-gray-400 italic">Không có thiết bị y tế nào trong trang này. Bấm "Thêm thiết bị" để bổ sung!</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    listTb.forEach((item) => {
        let statusBadge = '';
        if (item.trang_thai === 'Hoạt động') {
            statusBadge = `<span class="px-2.5 py-1 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 rounded-lg text-[11px] font-bold border border-emerald-200 dark:border-emerald-800"><i class="fa-solid fa-check mr-1"></i>Sẵn sàng</span>`;
        } else if (item.trang_thai === 'Sắp kiểm định') {
            statusBadge = `<span class="px-2.5 py-1 bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 rounded-lg text-[11px] font-bold border border-amber-200 dark:border-amber-800"><i class="fa-solid fa-clock mr-1"></i>Sắp kiểm định</span>`;
        } else {
            statusBadge = `<span class="px-2.5 py-1 bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400 rounded-lg text-[11px] font-bold border border-red-200 dark:border-red-800"><i class="fa-solid fa-wrench mr-1"></i>${item.trang_thai}</span>`;
        }

        tbody.innerHTML += `
            <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/40 transition border-b border-gray-100 dark:border-slate-800 text-xs font-semibold">
                <td class="py-3.5 px-6 font-mono text-blue-600 dark:text-blue-400 font-bold">${item.ma_thiet_bi}</td>
                <td class="py-3.5 px-6 text-gray-900 dark:text-white font-bold">${item.ten_thiet_bi}</td>
                <td class="py-3.5 px-6 text-gray-500 font-medium">${item.model || '—'} / <span class="font-mono text-emerald-600 dark:text-emerald-400 font-extrabold">${item.serial_number || '—'}</span></td>
                <td class="py-3.5 px-6 text-center text-gray-500">${item.ma_khoa || 'Phòng mổ Trung tâm'}</td>
                <td class="py-3.5 px-6 text-center">${statusBadge}</td>
                <td class="py-3.5 px-6 text-center space-x-2">
                    <button onclick="mo_xem_chi_tiet_thiet_bi('${item.ma_thiet_bi}')" class="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl font-bold transition text-[11px]" title="Xem hồ sơ thiết bị">
                        <i class="fa-solid fa-eye"></i>
                    </button>
                    <button onclick="xu_ly_xoa_thiet_bi_pt('${item.ma_thiet_bi}')" class="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl font-bold transition text-[11px]" title="Gỡ khỏi ca mổ">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            </tr>
        `;
    });
}

function render_danh_sach_vat_tu_pt(listVt) {
    const tbody = document.getElementById('bang-vat-tu-pt-body');
    if (!tbody) return;

    if (!listVt || listVt.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-gray-400 italic">Không có vật tư tiêu hao nào trong trang này. Bấm "Thêm vật tư" để bổ sung!</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    listVt.forEach((item) => {
        const isStockOk = item.trang_thai_kho === 'Đủ hàng';
        const stockBadge = isStockOk
            ? `<span class="px-2.5 py-1 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 rounded-lg text-[11px] font-bold border border-emerald-200 dark:border-emerald-800"><i class="fa-solid fa-boxes-stacked mr-1"></i>Đủ hàng kho</span>`
            : `<span class="px-2.5 py-1 bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400 rounded-lg text-[11px] font-bold border border-red-200 dark:border-red-800"><i class="fa-solid fa-circle-exclamation mr-1"></i>Thiếu hàng kho</span>`;

        tbody.innerHTML += `
            <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/40 transition border-b border-gray-100 dark:border-slate-800 text-xs font-semibold">
                <td class="py-3.5 px-6 font-mono text-purple-600 dark:text-purple-400 font-bold">${item.ma_vat_tu}</td>
                <td class="py-3.5 px-6 text-gray-900 dark:text-white font-bold">${item.ten_vat_tu}</td>
                <td class="py-3.5 px-6 text-center text-blue-600 font-extrabold text-sm">${item.so_luong_yeu_cau} <span class="text-[10px] text-gray-400 font-normal">${item.don_vi_tinh}</span></td>
                <td class="py-3.5 px-6 text-center text-gray-500 font-bold">${item.so_luong_ton} ${item.don_vi_tinh}</td>
                <td class="py-3.5 px-6 text-center font-mono font-semibold text-amber-600">${item.han_su_dung_lo || '—'}</td>
                <td class="py-3.5 px-6 text-center">${stockBadge}</td>
                <td class="py-3.5 px-6 text-center">
                    <button onclick="xu_ly_xoa_vat_tu_pt('${item.ma_vat_tu}')" class="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl font-bold transition text-[11px]" title="Gỡ khỏi ca mổ">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            </tr>
        `;
    });
}

// 4. THÊM THIẾT BỊ VÀO CA MỔ (KHỚP THEO SỐ SERI HOẶC MÃ THIẾT BỊ ĐỘC NHẤT)
async function xu_ly_them_thiet_bi_pt() {
    if (!caMoHienTai) return alert("Vui lòng chọn một loại phẫu thuật!");
    const rawVal = document.getElementById('input-them-thiet-bi-pt').value.trim();
    if (!rawVal) return alert("Vui lòng nhập hoặc chọn một thiết bị y tế (mã hoặc số Seri)!");

    const matchSeri = rawVal.match(/\[Seri:\s*([^\]]+)\]/);
    const matchMa = rawVal.match(/\[Mã:\s*([^\]]+)\]/);
    const targetKey = matchSeri ? matchSeri[1] : (matchMa ? matchMa[1] : rawVal);

    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/them-thiet-bi', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_pt: caMoHienTai.phau_thuat.ma_pt,
                ma_thiet_bi: targetKey,
                serial_number: targetKey
            })
        });

        if (res.ok) {
            alert("Đã bổ sung thiết bị vào cấu hình ca mổ thành công!");
            document.getElementById('input-them-thiet-bi-pt').value = '';
            chon_loai_phau_thuat(caMoHienTai.phau_thuat.ma_pt);
        } else {
            alert("Lỗi: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối máy chủ khi thêm thiết bị.");
    }
}

// 5. GỠ THIẾT BỊ KHỎI CA MỔ (GỌI API BACKEND ĐỒNG BỘ CSDL)
async function xu_ly_xoa_thiet_bi_pt(ma_tb) {
    if (!caMoHienTai) return;
    if (!confirm(`Xác nhận gỡ thiết bị [${ma_tb}] khỏi cấu hình ca mổ này?`)) return;

    try {
        const res = await fetch(`http://localhost:3000/api/phauthuat/xoa-thiet-bi/${caMoHienTai.phau_thuat.ma_pt}/${ma_tb}`, {
            method: 'DELETE'
        });

        if (res.ok) {
            chon_loai_phau_thuat(caMoHienTai.phau_thuat.ma_pt);
        } else {
            alert("Lỗi không thể gỡ thiết bị: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối mạng.");
    }
}

// 6. THÊM VẬT TƯ VÀO CA MỔ (HỖ TRỢ GỢI Ý NHẬP VÀ ĐỒNG BỘ CSDL)
async function xu_ly_them_vat_tu_pt() {
    if (!caMoHienTai) return alert("Vui lòng chọn một loại phẫu thuật!");
    const rawVal = document.getElementById('input-them-vat-tu-pt').value.trim();
    const qty = document.getElementById('input-sl-them-vat-tu-pt').value;
    if (!rawVal) return alert("Vui lòng nhập hoặc chọn một loại vật tư tiêu hao!");

    const matchMa = rawVal.match(/\[Mã:\s*([^\]]+)\]/);
    const ma_vt = matchMa ? matchMa[1] : rawVal;

    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/them-vat-tu', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_pt: caMoHienTai.phau_thuat.ma_pt,
                ma_vat_tu: ma_vt,
                so_luong_yeu_cau: qty
            })
        });

        if (res.ok) {
            alert("Đã bổ sung vật tư tiêu hao vào cấu hình ca mổ thành công!");
            document.getElementById('input-them-vat-tu-pt').value = '';
            document.getElementById('input-sl-them-vat-tu-pt').value = 1;
            chon_loai_phau_thuat(caMoHienTai.phau_thuat.ma_pt);
        } else {
            alert("Lỗi: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối máy chủ khi thêm vật tư.");
    }
}

// 7. GỠ VẬT TƯ KHỎI CA MỔ (GỌI API BACKEND ĐỒNG BỘ CSDL)
async function xu_ly_xoa_vat_tu_pt(ma_vt) {
    if (!caMoHienTai) return;
    if (!confirm(`Xác nhận gỡ mã vật tư [${ma_vt}] khỏi cấu hình ca mổ này?`)) return;

    try {
        const res = await fetch(`http://localhost:3000/api/phauthuat/xoa-vat-tu/${caMoHienTai.phau_thuat.ma_pt}/${ma_vt}`, {
            method: 'DELETE'
        });

        if (res.ok) {
            chon_loai_phau_thuat(caMoHienTai.phau_thuat.ma_pt);
        } else {
            alert("Lỗi không thể gỡ vật tư: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối mạng.");
    }
}

function chuyen_subtab_phau_thuat(tabName) {
    currentSubTab = tabName;
    const tabTb = document.getElementById('tab-btn-thiet-bi');
    const tabVt = document.getElementById('tab-btn-vat-tu');
    const tabNk = document.getElementById('tab-btn-nhat-ky');
    const tabLt = document.getElementById('tab-btn-lich-trinh');

    const viewTb = document.getElementById('view-subtab-thiet-bi');
    const viewVt = document.getElementById('view-subtab-vat-tu');
    const viewNk = document.getElementById('view-subtab-nhat-ky');
    const viewLt = document.getElementById('view-subtab-lich-trinh');

    const activeClass = "border-b-2 border-blue-600 text-blue-600 dark:text-blue-400 font-bold";
    const inactiveClass = "text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 font-semibold";

    if (tabTb) tabTb.className = "py-3 px-4 transition cursor-pointer text-xs " + (tabName === 'thiet-bi' ? activeClass : inactiveClass);
    if (tabVt) tabVt.className = "py-3 px-4 transition cursor-pointer text-xs " + (tabName === 'vat-tu' ? activeClass : inactiveClass);
    if (tabNk) tabNk.className = "py-3 px-4 transition cursor-pointer text-xs " + (tabName === 'nhat-ky' ? activeClass : inactiveClass);
    if (tabLt) tabLt.className = "py-3 px-4 transition cursor-pointer text-xs " + (tabName === 'lich-trinh' ? activeClass : inactiveClass);

    if (viewTb) viewTb.classList.toggle('hidden', tabName !== 'thiet-bi');
    if (viewVt) viewVt.classList.toggle('hidden', tabName !== 'vat-tu');
    if (viewNk) viewNk.classList.toggle('hidden', tabName !== 'nhat-ky');
    if (viewLt) viewLt.classList.toggle('hidden', tabName !== 'lich-trinh');

    if (tabName === 'nhat-ky') render_nhat_ky_ca_mo();
    if (tabName === 'lich-trinh') tai_lich_trinh_phau_thuat();
}

// 8. THỰC THI CHUẨN BỊ CA MỔ VÀ XUẤT KHO
async function xu_ly_xuat_kho_chuan_bi_ca_mo() {
    if (!caMoHienTai) return alert("Vui lòng chọn một loại phẫu thuật.");

    const unreadyTb = caMoHienTai.danh_sach_thiet_bi.find(t => t.trang_thai !== 'Hoạt động' && t.trang_thai !== 'Sắp kiểm định');
    if (unreadyTb) {
        return alert(`⛔ KHÔNG THỂ CHUẨN BỊ CA MỔ!\nThiết bị [${unreadyTb.ma_thiet_bi}] - ${unreadyTb.ten_thiet_bi} đang ở trạng thái "${unreadyTb.trang_thai}". Yêu cầu tất cả thiết bị phải ở trạng thái "Hoạt động" hoặc "Sắp kiểm định"!`);
    }

    const shortVt = caMoHienTai.danh_sach_vat_tu.find(v => v.trang_thai_kho !== 'Đủ hàng');
    if (shortVt) {
        return alert(`⛔ KHÔNG THỂ CHUẨN BỊ CA MỔ!\nVật tư [${shortVt.ma_vat_tu}] - ${shortVt.ten_vat_tu} không đủ tồn kho (Còn tồn: ${shortVt.so_luong_ton}, yêu cầu: ${shortVt.so_luong_yeu_cau}). Yêu cầu bổ sung tồn kho trước khi thực hiện!`);
    }

    if (!confirm(`Xác nhận chuẩn bị Bộ Kit ca mổ cho [${caMoHienTai.phau_thuat.ten_pt}] và tự động xuất kho vật tư tiêu hao tương ứng?`)) return;

    const itemsToExport = caMoHienTai.danh_sach_vat_tu.map(v => ({
        ma_vat_tu: v.ma_vat_tu,
        so_luong_xuat: v.so_luong_yeu_cau
    }));

    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/xuat-kho-ca-mo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ma_pt: caMoHienTai.phau_thuat.ma_pt,
                danh_sach_vat_tu_xuat: itemsToExport
            })
        });

        if (res.ok) {
            const msg = await res.text();
            alert("🎉 " + msg);
            
            nhatKyCaMoList.unshift({
                thoi_gian: new Date().toLocaleString('vi-VN'),
                ten_pt: caMoHienTai.phau_thuat.ten_pt,
                so_luong_vt: itemsToExport.length,
                nguoi_thuc_hien: 'Nguyễn Văn An (Quản trị viên)'
            });

            chon_loai_phau_thuat(caMoHienTai.phau_thuat.ma_pt);
        } else {
            alert("Lỗi xuất kho ca mổ: " + await res.text());
        }
    } catch (err) {
        alert("Mất kết nối máy chủ khi xuất kho.");
    }
}

function render_nhat_ky_ca_mo() {
    PhanTrangEngine.khoiTao('nhat-ky-pt', nhatKyCaMoList, render_html_bang_nhat_ky, 5);
}

function render_html_bang_nhat_ky(listItems) {
    const tbody = document.getElementById('bang-nhat-ky-pt-body');
    if (!tbody) return;

    if (!listItems || listItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-gray-400 italic">Chưa có chứng từ xuất kho ca mổ nào được ghi nhận trong phiên làm việc.</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    listItems.forEach(item => {
        tbody.innerHTML += `
            <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/40 transition border-b border-gray-100 dark:border-slate-800 text-xs font-semibold">
                <td class="py-3.5 px-6 font-mono text-gray-500">${item.thoi_gian}</td>
                <td class="py-3.5 px-6 text-gray-900 dark:text-white font-bold">${item.ten_pt}</td>
                <td class="py-3.5 px-6 text-center text-emerald-600 font-extrabold">${item.so_luong_vt} mã vật tư đã xuất</td>
                <td class="py-3.5 px-6 text-center text-gray-400">${item.nguoi_thuc_hien}</td>
            </tr>
        `;
    });
}

function mo_xem_chi_tiet_thiet_bi(ma_tb) {
    window.location.href = `thietbi.html?search=${encodeURIComponent(ma_tb)}`;
}

function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

let lichTrinhList = [];

// Tải lịch trình từ API
async function tai_lich_trinh_phau_thuat() {
    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/lich-trinh');
        if (res.ok) {
            lichTrinhList = await res.json();
            render_lich_trinh_phau_thuat();
        }
    } catch (e) {
        console.error("Lỗi tải lịch trình:", e);
    }
}

// Render lịch trình kèm phân trang
function render_lich_trinh_phau_thuat() {
    PhanTrangEngine.khoiTao('lich-trinh-pt', lichTrinhList, render_html_bang_lich_trinh, 5);
}

// Render HTML bảng lịch trình
function render_html_bang_lich_trinh(listItems) {
    const tbody = document.getElementById('bang-lich-trinh-body');
    if (!tbody) return;

    if (!listItems || listItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-gray-400 italic">Chưa có lịch trình ca phẫu thuật thực tế nào được đăng ký.</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    listItems.forEach(item => {
        let statusBadge = '';
        if (item.trang_thai === 'Chờ thực hiện') {
            statusBadge = `<span class="px-2 py-0.5 bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400 rounded text-[10px] font-bold border border-blue-200 dark:border-blue-800">Chờ thực hiện</span>`;
        } else if (item.trang_thai === 'Đang phẫu thuật') {
            statusBadge = `<span class="px-2 py-0.5 bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400 rounded text-[10px] font-bold border border-amber-200 dark:border-amber-800 animate-pulse">Đang phẫu thuật</span>`;
        } else if (item.trang_thai === 'Đã hoàn thành') {
            statusBadge = `<span class="px-2 py-0.5 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 rounded text-[10px] font-bold border border-emerald-200 dark:border-emerald-800">Đã hoàn thành</span>`;
        } else {
            statusBadge = `<span class="px-2 py-0.5 bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 rounded text-[10px] font-bold border border-red-200 dark:border-red-800">${item.trang_thai}</span>`;
        }

        // Tạo chuỗi hiển thị thiết bị phân bổ
        let tbStr = '';
        if (item.thiet_bi_su_dung && item.thiet_bi_su_dung.length > 0) {
            tbStr = item.thiet_bi_su_dung.map(tb => `
                <div class="mb-1 text-[11px]">
                    <span class="font-bold text-gray-800 dark:text-gray-200">${escapeHTML(tb.ten_thiet_bi)}</span> 
                    <span class="font-mono text-blue-500 font-bold ml-1">(Seri: ${escapeHTML(tb.serial_number) || '—'})</span>
                </div>
            `).join('');
        } else {
            tbStr = '<span class="text-gray-400 italic">Không dùng thiết bị</span>';
        }

        // Tạo các nút hành động đổi trạng thái
        let actionButtons = '';
        if (item.trang_thai === 'Chờ thực hiện') {
            actionButtons += `
                <button onclick="xu_ly_doi_trang_thai_lich(${item.id}, 'Đang phẫu thuật')" class="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded text-[10px] font-bold transition mr-1">Bắt đầu</button>
            `;
        }
        if (item.trang_thai === 'Đang phẫu thuật') {
            actionButtons += `
                <button onclick="xu_ly_doi_trang_thai_lich(${item.id}, 'Đã hoàn thành')" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold transition mr-1">Hoàn thành</button>
            `;
        }
        if (item.trang_thai === 'Chờ thực hiện' || item.trang_thai === 'Đang phẫu thuật') {
            actionButtons += `
                <button onclick="xu_ly_doi_trang_thai_lich(${item.id}, 'Đã hủy')" class="px-2 py-1 bg-gray-500 hover:bg-gray-600 text-white rounded text-[10px] font-bold transition mr-1">Hủy</button>
            `;
        }
        actionButtons += `
            <button onclick="xu_ly_xoa_lich_trinh(${item.id})" class="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold transition"><i class="fa-solid fa-trash-can"></i></button>
        `;

        tbody.innerHTML += `
            <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/40 transition border-b border-gray-100 dark:border-slate-800 text-xs font-semibold">
                <td class="py-3.5 px-6 font-mono text-gray-400 font-bold">#${item.id}</td>
                <td class="py-3.5 px-6 text-gray-900 dark:text-white font-bold">${escapeHTML(item.ten_ca_mo)}</td>
                <td class="py-3.5 px-6 text-gray-500">${escapeHTML(item.ten_pt)} <span class="text-[10px] text-gray-400 block">${escapeHTML(item.ma_pt)}</span></td>
                <td class="py-3.5 px-6 text-center font-mono">
                    <span class="text-blue-600 dark:text-blue-400">${item.thoi_gian_bat_dau}</span>
                    <span class="text-gray-400 block text-[10px]">đến</span>
                    <span class="text-amber-600">${item.thoi_gian_ket_thuc}</span>
                </td>
                <td class="py-3.5 px-6">${tbStr}</td>
                <td class="py-3.5 px-6 text-center">${statusBadge}</td>
                <td class="py-3.5 px-6 text-center">${actionButtons}</td>
            </tr>
        `;
    });
}

// Mở modal đăng ký lịch
function mo_modal_dang_ky_lich_trinh() {
    document.getElementById('form-dang-ky-lich-trinh').reset();
    
    // Nạp danh sách ca phẫu thuật vào dropdown select trong modal
    const selectPt = document.getElementById('schedule-pt-type');
    if (selectPt) {
        selectPt.innerHTML = '<option value="">-- Chọn loại phẫu thuật --</option>';
        danhSachPhauThuat.forEach(pt => {
            selectPt.innerHTML += `<option value="${pt.ma_pt}">[${pt.ma_pt}] - ${pt.ten_pt}</option>`;
        });
    }
    
    document.getElementById('container-thiet-bi-phan-bo').innerHTML = `
        <p class="text-gray-400 italic text-[11px]">Vui lòng chọn loại phẫu thuật và thời gian để tải danh sách thiết bị cần thiết.</p>
    `;
    
    document.getElementById('modal-dang-ky-lich-trinh').classList.remove('hidden');
}

// Đóng modal đăng ký lịch
function dong_modal_dang_ky_lich_trinh() {
    document.getElementById('modal-dang-ky-lich-trinh').classList.add('hidden');
}

// Khi người dùng thay đổi loại phẫu thuật trong modal
async function xu_ly_doi_loai_pt_lich_trinh(ma_pt) {
    if (!ma_pt) {
        document.getElementById('container-thiet-bi-phan-bo').innerHTML = `
            <p class="text-gray-400 italic text-[11px]">Vui lòng chọn loại phẫu thuật và thời gian để tải danh sách thiết bị cần thiết.</p>
        `;
        return;
    }
    await xu_ly_doi_thoi_gian_ca_mo();
}

// Tự động kiểm tra thiết bị theo thời gian thực (Overlap & Status Check)
async function xu_ly_doi_thoi_gian_ca_mo() {
    const ma_pt = document.getElementById('schedule-pt-type').value;
    const start = document.getElementById('schedule-start-time').value;
    const end = document.getElementById('schedule-end-time').value;
    const container = document.getElementById('container-thiet-bi-phan-bo');

    if (!ma_pt || !start || !end) {
        container.innerHTML = `
            <p class="text-gray-400 italic text-[11px]">Vui lòng chọn đầy đủ thời gian bắt đầu, kết thúc và loại phẫu thuật để phân bổ thiết bị.</p>
        `;
        return;
    }

    container.innerHTML = `<div class="text-gray-400 italic text-[11px]"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang kiểm tra tính sẵn sàng của các thiết bị trong kho...</div>`;

    try {
        // 1. Tải thông số thiết bị được quy định trong cấu hình mẫu ca mổ này
        const resDetail = await fetch(`http://localhost:3000/api/phauthuat/chi-tiet/${ma_pt}`);
        if (!resDetail.ok) throw new Error("Không thể tải chi tiết ca phẫu thuật");
        const details = await resDetail.json();
        
        const templateDevices = details.danh_sach_thiet_bi || [];
        if (templateDevices.length === 0) {
            container.innerHTML = `<p class="text-emerald-500 font-bold text-[11px]"><i class="fa-solid fa-circle-check mr-1"></i>Ca phẫu thuật này không có thiết bị y tế y khoa nào quy định!</p>`;
            return;
        }

        container.innerHTML = '';
        
        // 2. Với mỗi thiết bị yêu cầu, gọi API để kiểm định toàn bộ máy có cùng tên
        for (const reqTb of templateDevices) {
            const resChecked = await fetch('http://localhost:3000/api/phauthuat/kiem-tra-thiet-bi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    thoi_gian_bat_dau: start,
                    thoi_gian_ket_thuc: end,
                    ten_thiet_bi: reqTb.ten_thiet_bi
                })
            });

            if (!resChecked.ok) throw new Error("Lỗi gọi API kiểm định thiết bị");
            const candidateDevices = await resChecked.json();

            // Tạo dropdown chọn máy cụ thể
            let optionsHtml = '<option value="">-- Chọn thiết bị cụ thể (Theo số Seri) --</option>';
            candidateDevices.forEach(cand => {
                const badge = cand.san_sang ? '[SẴN SÀNG]' : `[K.SẴN SÀNG: ${cand.ly_do}]`;
                const disabledAttr = cand.san_sang ? '' : 'disabled';
                const styleClass = cand.san_sang ? 'text-gray-900 font-semibold' : 'text-red-500 font-medium italic';
                optionsHtml += `<option value="${cand.ma_thiet_bi}" ${disabledAttr} class="${styleClass}">${badge} - ${cand.serial_number || 'Không Seri'} (${cand.trang_thai})</option>`;
            });

            container.innerHTML += `
                <div class="p-3 bg-gray-50/50 dark:bg-slate-800/50 border dark:border-slate-700 rounded-xl space-y-2">
                    <div class="flex justify-between items-center">
                        <span class="font-bold text-gray-800 dark:text-gray-200 block text-[11px]">${reqTb.ten_thiet_bi}</span>
                        <span class="text-[10px] text-gray-400">Model: ${reqTb.model || '—'}</span>
                    </div>
                    <select required name="device-allocation-select" data-device-name="${reqTb.ten_thiet_bi}" class="w-full p-2 bg-white dark:bg-slate-800 border dark:border-slate-700 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold text-gray-800 dark:text-white">
                        ${optionsHtml}
                    </select>
                </div>
            `;
        }
    } catch (err) {
        container.innerHTML = `<p class="text-red-500 font-bold text-[11px]">Lỗi trong quá trình kiểm định thiết bị: ${err.message}</p>`;
    }
}

// Lưu lịch trình mổ mới
async function xu_ly_luu_lich_trinh(event) {
    event.preventDefault();
    
    const caseName = document.getElementById('schedule-case-name').value.trim();
    const start = document.getElementById('schedule-start-time').value;
    const end = document.getElementById('schedule-end-time').value;
    const ma_pt = document.getElementById('schedule-pt-type').value;

    // Lấy các thiết bị đã được chọn từ các select
    const selects = document.querySelectorAll('select[name="device-allocation-select"]');
    const selectedDevices = [];
    let isAllSelected = true;

    selects.forEach(select => {
        const val = select.value;
        const deviceName = select.getAttribute('data-device-name');
        if (!val) {
            alert(`Vui lòng chọn thiết bị cụ thể cho loại: ${deviceName}!`);
            isAllSelected = false;
        } else {
            selectedDevices.push(val);
        }
    });

    if (!isAllSelected) return;

    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/lich-trinh/them', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ten_ca_mo: caseName,
                ma_pt: ma_pt,
                thoi_gian_bat_dau: start,
                thoi_gian_ket_thuc: end,
                danh_sach_ma_thiet_bi: selectedDevices
            })
        });

        if (res.ok) {
            alert("🎉 Đăng ký lịch ca phẫu thuật thực tế thành công!");
            dong_modal_dang_ky_lich_trinh();
            await tai_lich_trinh_phau_thuat();
        } else {
            alert("Lỗi máy chủ: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối máy chủ khi đăng ký ca mổ.");
    }
}

// Cập nhật trạng thái lịch trình
async function xu_ly_doi_trang_thai_lich(id, trang_thai) {
    if (!confirm(`Xác nhận chuyển trạng thái ca mổ sang "${trang_thai}"?`)) return;

    try {
        const res = await fetch('http://localhost:3000/api/phauthuat/lich-trinh/cap-nhat-trang-thai', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, trang_thai })
        });

        if (res.ok) {
            await tai_lich_trinh_phau_thuat();
        } else {
            alert("Lỗi không thể cập nhật: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi mạng.");
    }
}

// Xóa lịch trình
async function xu_ly_xoa_lich_trinh(id) {
    if (!confirm(`CẢNH BÁO: Xác nhận xóa vĩnh viễn lịch trình ca mổ #${id}?\nHành động này không thể hoàn tác.`)) return;

    try {
        const res = await fetch(`http://localhost:3000/api/phauthuat/lich-trinh/xoa/${id}`, {
            method: 'DELETE'
        });

        if (res.ok) {
            await tai_lich_trinh_phau_thuat();
        } else {
            alert("Lỗi không thể xóa lịch trình: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi mạng.");
    }
}
