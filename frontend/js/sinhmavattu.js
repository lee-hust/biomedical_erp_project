// ==========================================
// 1. ENGINE PHÂN TRANG (PHẢI ĐẶT Ở ĐẦU FILE)
// ==========================================
if (typeof PhanTrangEngine === 'undefined') {
    window.PhanTrangEngine = {
        trangThai: {},
        khoiTao: function(idBang, toanBoDuLieu, hamRenderCallback, soDongMotTrang = 8) {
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

            thongTinEl.innerHTML = `Hiển thị <span class="font-bold text-gray-700 dark:text-white">${batDau + 1}</span> đến <span class="font-bold text-gray-700 dark:text-white">${ketThuc}</span> trong tổng số <span class="font-bold text-blue-600 dark:text-blue-400">${tong}</span> tài sản`;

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
}

let danhSachChoSinhMa = [];
let danhSachInTemGoc = [];
let temHienTai = null;

document.addEventListener("DOMContentLoaded", () => {
    tai_danh_sach_cho_sinh_ma();
    tai_danh_sach_in_tem();
});

// ==========================================
// MÔ-ĐUN 1: HỆ TẠO MÃ SẢN PHẨM TỰ ĐỘNG (TAB 1)
// ==========================================
async function tai_danh_sach_cho_sinh_ma() {
    const tbody = document.getElementById('bang-cho-sinh-ma-body');
    if (!tbody) return;

    try {
        const res = await fetch(window.API_BASE_URL + '/api/sinhma/cho-sinh-ma');
        danhSachChoSinhMa = await res.json();

        PhanTrangEngine.khoiTao('cho-sinh-ma', danhSachChoSinhMa, render_html_bang_cho_sinh_ma,8);
    } catch (err) {
        console.error("Lỗi:", err);
        tbody.innerHTML = `<tr><td colspan="3" class="p-4 text-center text-red-500">Lỗi kết nối máy chủ</td></tr>`;
    }
}

function render_html_bang_cho_sinh_ma(listItems) {
    const tbody = document.getElementById('bang-cho-sinh-ma-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!listItems || listItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="p-8 text-center text-gray-400 dark:text-gray-500 italic">Mọi tài sản trong trang này đều đã được cấp mã định danh.</td></tr>`;
        return;
    }

    listItems.forEach(item => {
        const maMoiValue = item.ma_moi || '---';
        tbody.innerHTML += `
            <tr class="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition">
                <td class="p-3 font-bold truncate max-w-[150px]" title="${item.ten_tai_san}">${item.ten_tai_san}</td>
                <td class="p-3 text-[10px] text-gray-500 font-mono">${item.ma_goc}</td>
                <td class="p-3 font-mono font-black text-blue-600 dark:text-blue-400" id="ma-moi-${item.id}-${item.loai_bang}">${maMoiValue}</td>
            </tr>
        `;
    });
}

async function chay_thu_sinh_ma() {
    if (danhSachChoSinhMa.length === 0) return alert("Không có tài sản nào cần sinh mã.");

    let prefix = document.getElementById('config-prefix').value.trim().toUpperCase() || 'BVHB';

    try {
        const res = await fetch(window.API_BASE_URL + `/api/sinhma/preview?prefix=${prefix}`);
        const previewMap = await res.json();

        danhSachChoSinhMa.forEach(item => {
            const key = `${item.loai_bang}_${item.id}`;
            if (previewMap[key]) {
                item.ma_moi = previewMap[key];
            }
        });

        PhanTrangEngine.hienThi('cho-sinh-ma');
        alert("🎉 Đã chạy thử nghiệm sinh mã tự động chuẩn TB-xxxxxx và VT-xxxx thành công!");
    } catch (err) {
        alert("Lỗi khi chạy thử sinh mã: " + err.message);
    }
}

async function luu_ma_hang_loat_vao_db() {
    const listToSave = danhSachChoSinhMa.filter(i => i.ma_moi);
    if (listToSave.length === 0) return alert("Vui lòng bấm 'Chạy thử sinh mã' trước khi lưu!");

    if (!confirm(`Xác nhận phê duyệt và cập nhật mã mới cho ${listToSave.length} tài sản vào CSDL?`)) return;

    try {
        const res = await fetch(window.API_BASE_URL + '/api/sinhma/luu-ma-hang-loat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: listToSave })
        });

        if (res.ok) {
            const data = await res.json();
            alert("🎉 " + (data.message || "Đã lưu thành công!"));
            await tai_danh_sach_cho_sinh_ma();
            await tai_danh_sach_in_tem();
        } else {
            alert("Lỗi lưu CSDL: " + await res.text());
        }
    } catch (err) {
        alert("Lỗi kết nối máy chủ.");
    }
}

// ==========================================
// MÔ-ĐUN 2: DANH SÁCH TÀI SẢN THIẾT BỊ & VẬT TƯ IN TEM (TAB 3)
// ==========================================
async function tai_danh_sach_in_tem() {
    const tbody = document.getElementById('bang-in-tem-body');
    if (!tbody) return;

    try {
        const res = await fetch(window.API_BASE_URL + '/api/sinhma/danh-sach-in-tem');
        if (!res.ok) throw new Error("Không thể nạp danh sách tài sản");
        danhSachInTemGoc = await res.json();

        loc_danh_sach_in_tem();
    } catch (err) {
        console.error("Lỗi tai_danh_sach_in_tem:", err);
        tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-red-500 dark:text-red-400 font-bold">Không thể kết nối máy chủ dữ liệu in tem</td></tr>`;
    }
}

function loc_danh_sach_in_tem() {
    const keywordElement = document.getElementById('tim-kiem-in-tem');
    const keyword = keywordElement ? keywordElement.value.trim().toLowerCase() : '';

    const listFiltered = danhSachInTemGoc.filter(item => {
        const ma = (item.ma_tai_san || '').toLowerCase();
        const ten = (item.ten_tai_san || '').toLowerCase();
        const loai = (item.phan_loai || '').toLowerCase();
        const rfid = (item.ma_rfid || '').toLowerCase();
        const viTri = (item.vi_tri || '').toLowerCase();
        return ma.includes(keyword) || ten.includes(keyword) || loai.includes(keyword) || rfid.includes(keyword) || viTri.includes(keyword);
    });

    PhanTrangEngine.khoiTao('in-tem', listFiltered, render_html_bang_in_tem, 8);
}

function render_html_bang_in_tem(listItems) {
    const tbody = document.getElementById('bang-in-tem-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!listItems || listItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-gray-400 dark:text-gray-500 italic">Không tìm thấy tài sản thiết bị & vật tư nào.</td></tr>`;
        return;
    }

    listItems.forEach(item => {
        const badgeLoai = item.phan_loai === 'Thiết bị y tế'
            ? `<span class="px-2.5 py-1 bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400 rounded-lg text-[11px] font-bold border border-blue-200 dark:border-blue-800"><i class="fa-solid fa-microscope mr-1"></i>Thiết bị y tế</span>`
            : `<span class="px-2.5 py-1 bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400 rounded-lg text-[11px] font-bold border border-purple-200 dark:border-purple-800"><i class="fa-solid fa-box-open mr-1"></i>Vật tư y tế</span>`;

        const rfidDisplay = item.ma_rfid
            ? `<span class="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 rounded border border-emerald-200 dark:border-emerald-800/60">${item.ma_rfid}</span>`
            : `<span class="text-gray-400 italic">Chưa gán RFID</span>`;

        tbody.innerHTML += `
            <tr class="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition border-b border-gray-100 dark:border-slate-800 text-xs font-semibold">
                <td class="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">${item.ma_tai_san}</td>
                <td class="p-3 text-gray-900 dark:text-white font-bold">${item.ten_tai_san}</td>
                <td class="p-3">${badgeLoai}</td>
                <td class="p-3">${rfidDisplay}</td>
                <td class="p-3 text-right">
                    <button onclick="mo_modal_in_tem('${item.ma_tai_san}', '${item.ten_tai_san.replace(/'/g, "\\'")}', '${item.ma_rfid}')" class="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-sm transition text-xs inline-flex items-center space-x-1 cursor-pointer">
                        <i class="fa-solid fa-print"></i> <span>In tem</span>
                    </button>
                </td>
            </tr>
        `;
    });
}

// ==========================================
// MÔ-ĐUN 3: XỬ LÝ MÔ PHỎNG IN TEM NHÃN / BARCODE / RFID
// ==========================================
function mo_modal_in_tem(ma, ten, rfid) {
    temHienTai = { ma, ten, rfid: rfid || ma };
    document.getElementById('tem-ten-tb').innerText = ten;
    document.getElementById('tem-ma-tb').innerText = ma;
    document.getElementById('tem-rfid-hex').innerText = temHienTai.rfid;

    document.getElementById('tem-ten-tb-bc').innerText = `${ten} (${ma})`;

    // Render QR Code
    const qrContainer = document.getElementById('qrcode-container');
    qrContainer.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
        new QRCode(qrContainer, {
            text: ma,
            width: 75,
            height: 75
        });
    }

    // Render Barcode
    if (typeof JsBarcode !== 'undefined') {
        JsBarcode("#barcode-svg", ma, {
            format: "CODE128",
            width: 1.8,
            height: 45,
            displayValue: true
        });
    }

    document.getElementById('modal-in-tem').classList.remove('hidden');
}

function dong_modal_in_tem() {
    document.getElementById('modal-in-tem').classList.add('hidden');
}

function doi_loai_ma() {
    const loai = document.getElementById('chon-loai-ma').value;
    const layoutQr = document.getElementById('layout-qr');
    const layoutBc = document.getElementById('layout-barcode');

    if (loai === 'qr') {
        layoutQr.classList.remove('hidden');
        layoutQr.classList.add('block');
        layoutBc.classList.add('hidden');
        layoutBc.classList.remove('flex');
    } else {
        layoutQr.classList.add('hidden');
        layoutQr.classList.remove('block');
        layoutBc.classList.remove('hidden');
        layoutBc.classList.add('flex');
    }
}

function tai_anh_tem() {
    const khungTem = document.getElementById('khung-tem-nhan-in');
    if (typeof html2canvas !== 'undefined') {
        html2canvas(khungTem).then(canvas => {
            const link = document.createElement('a');
            link.download = `Tem_${temHienTai ? temHienTai.ma : 'Barcode'}.png`;
            link.href = canvas.toDataURL();
            link.click();
        });
    } else {
        alert("Thư viện html2canvas chưa nạp.");
    }
}

function thuc_thi_in_tem() {
    window.print();
}