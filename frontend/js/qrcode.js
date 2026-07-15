// FILE: js/qrcode.js

let html5QrcodeScanner = null;

// =========================================================
// 1. XỬ LÝ QUÉT BẰNG SÚNG QUÉT VẬT LÝ (Nhập phím)
// =========================================================
async function xu_ly_quet_ma(event) {
    if (event.key === 'Enter') {
        const code = document.getElementById('input-scan-code').value.trim();
        if (!code) return;
        await truy_xuat_du_lieu_tu_ma(code);
        document.getElementById('input-scan-code').select(); // Bôi đen lại để quét cái khác
    }
}

// =========================================================
// 2. XỬ LÝ QUÉT BẰNG FILE ẢNH (Bản nâng cấp Động cơ kép + Tiền xử lý Canvas)
// =========================================================
async function xu_ly_file_anh(event) {
    if (event.target.files.length === 0) return;

    const imageFile = event.target.files[0];
    const vungKetQua = document.getElementById('vung-hien-thi-ket-qua');

    // Đóng camera nếu đang mở
    if (html5QrcodeScanner) {
        try { await html5QrcodeScanner.clear(); } catch(e){}
        html5QrcodeScanner = null;
    }
    document.getElementById('khu-vuc-camera').classList.add('hidden');

    vungKetQua.innerHTML = `
        <div class="flex flex-col items-center justify-center p-8">
            <i class="fa-solid fa-spinner fa-spin text-4xl text-purple-500 mb-4"></i>
            <h3 class="text-lg font-bold text-gray-800 dark:text-white">AI đang phân tích ảnh...</h3>
            <p class="text-sm text-gray-500 mt-1">Hệ thống đang tối ưu độ nét và bóc tách mã vạch</p>
        </div>
    `;

    try {
        let decodedText = null;

        // --- BƯỚC 1: TIỀN XỬ LÝ ẢNH BẰNG CANVAS ---
        // Nén ảnh về chiều rộng tối đa 800px để AI không bị "quét lọt" nét mã vạch mảnh
        const canvas = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const cvs = document.createElement('canvas');
                const ctx = cvs.getContext('2d', { willReadFrequently: true });

                let w = img.width;
                let h = img.height;
                const MAX_WIDTH = 800; // Tỷ lệ vàng để đọc Barcode 1D
                if (w > MAX_WIDTH) {
                    h = Math.round(h * (MAX_WIDTH / w));
                    w = MAX_WIDTH;
                }
                cvs.width = w;
                cvs.height = h;

                // Ép nền màu trắng (Xử lý lỗi ảnh PNG nền trong suốt)
                ctx.fillStyle = "white";
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                resolve(cvs);
            };
            img.onerror = reject;
            img.src = URL.createObjectURL(imageFile);
        });

        // --- BƯỚC 2: QUÉT BẰNG TRÍ TUỆ NHÂN TẠO NATIVE TRÌNH DUYỆT ---
        if ('BarcodeDetector' in window) {
            try {
                const barcodeDetector = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'code_39'] });

                // Thử quét trên ảnh Canvas đã thu nhỏ trước (Tỷ lệ trúng cực cao)
                let barcodes = await barcodeDetector.detect(canvas);

                // Nếu thất bại, thử quét lại bằng ảnh gốc
                if (barcodes.length === 0) {
                    barcodes = await barcodeDetector.detect(await createImageBitmap(imageFile));
                }

                if (barcodes.length > 0) {
                    decodedText = barcodes[0].rawValue;
                }
            } catch (e) {
                console.warn("Trình duyệt không hỗ trợ BarcodeDetector Native:", e);
            }
        }

        // --- BƯỚC 3: QUÉT DỰ PHÒNG BẰNG THƯ VIỆN HTML5-QRCODE ---
        if (!decodedText) {
            // Đóng gói Canvas lại thành 1 file ảo để nạp vào html5-qrcode
            const processedFile = await new Promise(resolve => {
                canvas.toBlob(blob => {
                    resolve(new File([blob], "processed_barcode.jpg", { type: "image/jpeg" }));
                }, 'image/jpeg', 0.9);
            });

            let tempDiv = document.getElementById('temp-reader-file');
            if (!tempDiv) {
                tempDiv = document.createElement('div');
                tempDiv.id = 'temp-reader-file';
                tempDiv.style.display = 'none';
                document.body.appendChild(tempDiv);
            }

            const html5QrCodeForFile = new Html5Qrcode("temp-reader-file");
            try {
                // Thử quét bản đã xử lý
                decodedText = await html5QrCodeForFile.scanFile(processedFile, false);
            } catch (err2) {
                try {
                    // Cố gắng quét bản gốc lần cuối
                    decodedText = await html5QrCodeForFile.scanFile(imageFile, false);
                } catch (err3) {
                    console.warn("Html5-qrcode thất bại trên mọi mặt trận.");
                }
            }
            try { await html5QrCodeForFile.clear(); } catch(e){}
        }

        // --- KẾT LUẬN ---
        if (decodedText) {
            document.getElementById('input-scan-code').value = decodedText;
            await truy_xuat_du_lieu_tu_ma(decodedText);
        } else {
            throw new Error("Không giải mã được");
        }

    } catch (err) {
        console.error("Lỗi đọc ảnh:", err);
        vungKetQua.innerHTML = `
            <div class="text-center p-8">
                <i class="fa-solid fa-image-slash text-5xl text-amber-500 mb-4"></i>
                <h3 class="text-xl font-bold text-gray-900 dark:text-white">Không thể bóc tách mã vạch!</h3>
                <p class="text-sm text-gray-500 mt-2">Nguyên nhân: Ảnh mờ, nhòe, hoặc mã vạch bị nhiễu do viền đen/chữ quá lớn xung quanh.</p>
                <button onclick="document.getElementById('upload-scan-file').click()" class="mt-4 px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold rounded-xl transition cursor-pointer text-xs">
                    <i class="fa-solid fa-crop-simple mr-1"></i> Mẹo: Hãy cắt (crop) sát vào mã vạch rồi tải lại
                </button>
            </div>
        `;
    } finally {
        event.target.value = ''; // Reset thẻ input để có thể tải lại cùng 1 file nếu cần
    }
}

// =========================================================
// 3. XỬ LÝ QUÉT BẰNG CAMERA WEB/ĐIỆN THOẠI
// =========================================================
function bat_camera_quet_ma() {
    document.getElementById('khu-vuc-camera').classList.remove('hidden');

    if (!html5QrcodeScanner) {
        html5QrcodeScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: {width: 250, height: 250} }, false);
        html5QrcodeScanner.render(onScanSuccess, (err) => {});
    }
}

async function onScanSuccess(decodedText, decodedResult) {
    if (html5QrcodeScanner) { html5QrcodeScanner.clear(); html5QrcodeScanner = null; }
    document.getElementById('khu-vuc-camera').classList.add('hidden');
    document.getElementById('input-scan-code').value = decodedText;
    await truy_xuat_du_lieu_tu_ma(decodedText);
}

// =========================================================
// 4. HÀM CORE: TRUY XUẤT API VÀ VẼ GIAO DIỆN KẾT QUẢ
// =========================================================
async function truy_xuat_du_lieu_tu_ma(code) {
    const vungKetQua = document.getElementById('vung-hien-thi-ket-qua');

    // Chèn màn hình loading nhỏ
    vungKetQua.innerHTML = `<div class="flex justify-center p-8"><i class="fa-solid fa-spinner fa-spin text-3xl text-blue-500"></i></div>`;

    try {
        const res = await fetch(`http://localhost:3000/api/qrcode/scan/${encodeURIComponent(code)}`);
        const data = await res.json();

        if (res.ok) {
            let htmlChiTiet = ''; let icon = ''; let mauLoai = '';

            if (data.loai_tai_san === 'Thiết bị y tế') {
                icon = '<i class="fa-solid fa-microscope text-blue-500"></i>';
                mauLoai = 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400';
                htmlChiTiet = `
                    <div class="grid grid-cols-2 gap-5 mt-5">
                        <div class="bg-gray-50 dark:bg-slate-800/40 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                            <p class="text-gray-400 text-[10px] uppercase font-bold mb-1">Trạng thái thiết bị</p>
                            <p class="font-bold text-emerald-600">${data.trang_thai || 'Bình thường'}</p>
                        </div>
                        <div class="bg-gray-50 dark:bg-slate-800/40 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                            <p class="text-gray-400 text-[10px] uppercase font-bold mb-1">Vị trí (Khoa/Phòng)</p>
                            <p class="font-bold text-gray-800 dark:text-slate-200">${data.vi_tri || 'Chưa gán'}</p>
                        </div>
                        <div class="col-span-2 bg-gray-50 dark:bg-slate-800/40 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                            <p class="text-gray-400 text-[10px] uppercase font-bold mb-1">Định giá tài sản</p>
                            <p class="font-black text-gray-800 dark:text-white text-lg">${Number(data.gia_tri || 0).toLocaleString()} VND</p>
                        </div>
                    </div>
                `;
            } else {
                icon = '<i class="fa-solid fa-box-open text-emerald-500"></i>';
                mauLoai = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400';
                htmlChiTiet = `
                    <div class="grid grid-cols-2 gap-5 mt-5">
                        <div class="bg-gray-50 dark:bg-slate-800/40 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                            <p class="text-gray-400 text-[10px] uppercase font-bold mb-1">Nhóm vật tư</p>
                            <p class="font-bold text-gray-800 dark:text-slate-200">${data.nhom || '---'}</p>
                        </div>
                        <div class="bg-gray-50 dark:bg-slate-800/40 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                            <p class="text-gray-400 text-[10px] uppercase font-bold mb-1">Kho lưu trữ</p>
                            <p class="font-bold text-gray-800 dark:text-slate-200">${data.vi_tri || 'Chưa gán'}</p>
                        </div>
                        <div class="col-span-2 bg-gray-50 dark:bg-slate-800/40 p-3 rounded-xl border border-gray-100 dark:border-slate-700 flex justify-between items-center">
                            <p class="text-gray-400 text-[10px] uppercase font-bold">Tồn kho khả dụng</p>
                            <p class="font-black text-blue-600 dark:text-blue-400 text-xl">${data.so_luong_ton} <span class="text-xs text-gray-400 font-bold">${data.don_vi_tinh}</span></p>
                        </div>
                    </div>
                `;
            }

            vungKetQua.innerHTML = `
                <div class="flex items-center space-x-4 mb-6">
                    <div class="w-14 h-14 rounded-full bg-gray-50 dark:bg-slate-800 border border-gray-100 dark:border-slate-700 flex items-center justify-center text-2xl shadow-inner">${icon}</div>
                    <div>
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${mauLoai}">${data.loai_tai_san}</span>
                        <h2 class="text-xl font-black text-gray-900 dark:text-white mt-1">${data.ten_tai_san}</h2>
                    </div>
                </div>
                
                <div class="p-3.5 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-xl mb-3 flex justify-between items-center">
                    <span class="text-[10px] text-gray-500 font-bold uppercase">Mã Hệ Thống</span>
                    <span class="font-mono font-black text-blue-600 dark:text-blue-400 text-lg">${data.ma_tai_san}</span>
                </div>
                
                <div class="p-3.5 bg-gray-50 dark:bg-slate-800/50 border border-gray-100 dark:border-slate-700 rounded-xl flex justify-between items-center">
                    <span class="text-[10px] text-gray-500 font-bold uppercase">Mã RFID / Chip ID</span>
                    <span class="font-mono font-bold text-gray-800 dark:text-slate-300 text-sm">${data.ma_rfid_chip || 'Chưa gắn tag'}</span>
                </div>
                
                ${htmlChiTiet}
                
                <div class="mt-8 flex space-x-3">
                    <button class="flex-1 py-3 bg-[#0064e0] hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md transition flex justify-center items-center"><i class="fa-solid fa-folder-open mr-2"></i> Hồ Sơ Chi Tiết</button>
                    <button class="flex-1 py-3 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-white text-xs font-bold border dark:border-slate-700 rounded-xl transition flex justify-center items-center"><i class="fa-solid fa-clock-rotate-left mr-2"></i> Lịch Sử</button>
                </div>
            `;
        } else {
            vungKetQua.innerHTML = `
                <div class="text-center p-8 bg-amber-50/50 dark:bg-amber-900/10 rounded-2xl border border-amber-100 dark:border-amber-900/30">
                    <i class="fa-solid fa-triangle-exclamation text-4xl text-amber-500 mb-3"></i>
                    <h3 class="text-lg font-bold text-gray-900 dark:text-white">Không tìm thấy dữ liệu!</h3>
                    <p class="text-sm text-gray-500 mt-2">Mã quét: <span class="font-mono font-bold text-black dark:text-white bg-white dark:bg-slate-800 px-1 py-0.5 rounded">${code}</span> không tồn tại trong hệ thống.</p>
                </div>
            `;
        }
    } catch (err) {
        vungKetQua.innerHTML = `<div class="p-6 text-center bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30 rounded-2xl text-red-600 dark:text-red-400 font-bold"><i class="fa-solid fa-plug-circle-xmark text-3xl mb-3 block"></i> Lỗi kết nối đến máy chủ CSDL!</div>`;
    }
}