// =========================================================================
// GENERATE_TEST_DATA.JS
// Local dev utility — sinh 3 file CSV kiểm thử cho các luồng import ERP:
//   1. test_import_thietbi.csv      (Import thiết bị hàng loạt)
//   2. test_stock_in_vattu.csv      (Nhập kho vật tư qua Excel)
//   3. test_stock_out_vattu.csv     (Xuất kho vật tư qua Excel)
//
// Kịch bản: đọc trực tiếp master data (khoa_phong, vat_tu, thiet_bi)
// từ PostgreSQL cục bộ để mọi mã tham chiếu trong file đều thỏa FK,
// tránh crash import khi test.
//
// CHẠY:
//   cd backend
//   node scripts/generate_test_data.js
//
// KẾT QUẢ:
//   backend/scripts/output/*.csv
// =========================================================================

const fs   = require('fs');
const path = require('path');
const pool = require('../config/db'); // dùng lại connection config chuẩn

// ---------- Helpers ----------------------------------------------------------

// Escape 1 ô CSV theo RFC 4180: nếu chứa dấu phẩy / xuống dòng / ngoặc kép,
// bọc trong ngoặc kép và double-quote các ngoặc kép nội bộ.
const escapeCell = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toRow = (arr) => arr.map(escapeCell).join(',');

// Ghi CSV kèm BOM để Excel Việt hóa mở đúng dấu tiếng Việt
function writeCsv(filePath, headers, rows) {
    const bom = '﻿';
    const body = [toRow(headers), ...rows.map(toRow)].join('\r\n');
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, bom + body, 'utf8');
    console.log(`  ✔ ${path.relative(process.cwd(), filePath)}  (${rows.length} rows)`);
}

// Random helpers
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pickN = (arr, n) => {
    if (arr.length <= n) return [...arr];
    const copy = [...arr];
    const out = [];
    for (let i = 0; i < n; i++) out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
    return out;
};
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

// Format ngày ra chuỗi DD/MM/YYYY (giống định dạng thực tế trên các file bệnh viện)
function ddmmyyyy(d) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
}
function isoDate(d) {
    return d.toISOString().slice(0, 10);
}
function daysFromNow(delta) {
    const d = new Date();
    d.setDate(d.getDate() + delta);
    return d;
}

// ---------- Master data queries ---------------------------------------------

async function fetchMasterData() {
    console.log('▶ Đọc master data từ PostgreSQL...');

    const [khoaRes, vatTuRes, thietBiRes] = await Promise.all([
        pool.query(`SELECT ma_khoa FROM public.khoa_phong ORDER BY ma_khoa`),
        pool.query(`SELECT ma_vat_tu, ten_vat_tu FROM public.vat_tu ORDER BY ma_vat_tu`),
        pool.query(`
            SELECT ma_thiet_bi, serial_number, the_tai_san, ten_thiet_bi
              FROM public.thiet_bi
             WHERE ma_thiet_bi_cha IS NULL
               AND serial_number IS NOT NULL
               AND serial_number <> ''
             ORDER BY ma_thiet_bi
             LIMIT 50
        `)
    ]);

    const khoaList   = khoaRes.rows.map(r => r.ma_khoa);
    const vatTuList  = vatTuRes.rows.map(r => ({ ma: r.ma_vat_tu, ten: r.ten_vat_tu }));
    const thietBiList = thietBiRes.rows;

    console.log(`  • khoa_phong : ${khoaList.length} khoa`);
    console.log(`  • vat_tu     : ${vatTuList.length} mã vật tư`);
    console.log(`  • thiet_bi   : ${thietBiList.length} thiết bị mẫu`);

    if (khoaList.length === 0)  throw new Error('Bảng public.khoa_phong rỗng — hãy chạy migration/seed trước.');
    if (vatTuList.length === 0) throw new Error('Bảng public.vat_tu rỗng — hãy tạo ít nhất 1 mã vật tư trước.');

    return { khoaList, vatTuList, thietBiList };
}

// ---------- File 1: Import thiết bị -----------------------------------------
// Trộn (a) thiết bị mới hoàn toàn + (b) một số dòng dùng lại serial thiết bị
// đã tồn tại (test luồng điều chuyển khoa) + (c) 1 dòng "Bộ micro pipette"
// với Số Seri đa dòng ngăn cách bằng \n để test parser giữ nguyên chuỗi.

function generateEquipmentImport({ khoaList, thietBiList }) {
    const headers = [
        "STT", "Thẻ tài sản", "Tên (*)", "Mã Vạch", "SL", "Đơn vị tính",
        "Số Seri", "Thiết bị", "Vị Trí KK dán tem 2025",
        "Ngày Sử Dụng", "Ngày Tính Khấu Hao", "Ghi chú 2025"
    ];

    const rows = [];
    let stt = 1;

    // a) 8 thiết bị mới
    const seedTen = [
        ['Máy siêu âm chẩn đoán 4D',     'Máy siêu âm',     'chiếc'],
        ['Máy đo huyết áp điện tử',       'Máy đo HA',       'chiếc'],
        ['Máy thở BiPAP',                 'Máy thở',         'chiếc'],
        ['Bơm tiêm điện đôi kênh',        'Bơm tiêm điện',   'chiếc'],
        ['Máy hút dịch chạy pin',         'Máy hút dịch',    'chiếc'],
        ['Máy điện tim 12 cần',           'ECG',             'chiếc'],
        ['Đèn khám 3 chế độ LED',         'Đèn khám',        'cái'],
        ['Cân điện tử người lớn 200kg',   'Cân sức khỏe',    'chiếc']
    ];
    for (const [ten, thietBi, dvt] of seedTen) {
        const tag = `TS-${new Date().getFullYear()}-${String(stt).padStart(4, '0')}`;
        rows.push([
            stt++,
            tag,
            ten,
            `89345${randInt(10000, 99999)}${randInt(100, 999)}`,
            1,
            dvt,
            `SN-${tag}-${randInt(1000, 9999)}`,
            thietBi,
            pick(khoaList),
            ddmmyyyy(daysFromNow(-randInt(30, 720))),
            ddmmyyyy(daysFromNow(-randInt(30, 720))),
            'Nhập mới lô test tự sinh'
        ]);
    }

    // b) 3 dòng điều chuyển: dùng lại serial của thiết bị đã có, gán khoa khác
    for (const tb of pickN(thietBiList, 3)) {
        rows.push([
            stt++,
            tb.the_tai_san || `TS-EXIST-${randInt(1000, 9999)}`,
            tb.ten_thiet_bi || 'Thiết bị đã tồn tại (điều chuyển)',
            '',
            1,
            'chiếc',
            tb.serial_number,     // ⇐ khớp DB → backend sẽ UPDATE ma_khoa + ngay_su_dung
            '',
            pick(khoaList),       // khoa đích mới
            ddmmyyyy(new Date()),
            '',
            'Điều chuyển từ khoa cũ — test upsert'
        ]);
    }

    // c) 1 dòng "Bộ micro pipette" với Số Seri ĐA DÒNG (\n) để test parser
    rows.push([
        stt++,
        `TS-KIT-${randInt(1000, 9999)}`,
        'Bộ micro pipette (test đa dòng seri)',
        `89345${randInt(10000, 99999)}${randInt(100, 999)}`,
        1,
        'bộ',
        // Chuỗi đa dòng — parser CSV/XLSX phải giữ nguyên là 1 field
        `+ 20-200ul: N${randInt(100000, 999999)}I\n+ 10-100ul: H${randInt(10000, 99999)}J\n+ 2-20ul: J${randInt(10000, 99999)}J`,
        'Micro pipette',
        pick(khoaList),
        ddmmyyyy(daysFromNow(-randInt(90, 400))),
        ddmmyyyy(daysFromNow(-randInt(90, 400))),
        'Bộ combo — backend sẽ tách thành nhiều linh kiện con'
    ]);

    return { headers, rows };
}

// ---------- File 2: Nhập kho vật tư -----------------------------------------

function generateStockIn({ vatTuList, khoaList }) {
    const headers = ['Mã vật tư', 'Số lượng nhập', 'Số lô sản xuất',
                     'Hạn sử dụng', 'Giá nhập', 'Mã kho', 'Nhà cung cấp', 'Ngày nhập'];

    const suppliers = ['Công ty TNHH Dược Bình Định', 'Công ty CP Y tế Hà Nội',
                       'Công ty CP Thiết bị Y tế Vinamed', 'DKSH Việt Nam',
                       'Công ty TNHH Y tế Sài Gòn'];

    const rows = pickN(vatTuList, Math.min(12, vatTuList.length)).map((vt) => {
        const sl = randInt(50, 500);
        const gia = randInt(5, 500) * 1000; // ngàn đồng chẵn
        const lotSuffix = String.fromCharCode(65 + randInt(0, 25));
        return [
            vt.ma,
            sl,
            `LOT-${new Date().getFullYear()}-${randInt(100, 999)}${lotSuffix}`,
            isoDate(daysFromNow(randInt(180, 900))),
            gia,
            pick(khoaList),                    // Mã kho tái dùng ma_khoa cho khớp master
            pick(suppliers),
            isoDate(daysFromNow(-randInt(0, 60)))
        ];
    });

    return { headers, rows };
}

// ---------- File 3: Xuất kho vật tư -----------------------------------------

function generateStockOut({ vatTuList, khoaList }) {
    const headers = ['Mã vật tư (*)', 'Số lượng xuất (*)', 'Mã khoa phòng'];

    const rows = [];
    const sample = pickN(vatTuList, Math.min(15, vatTuList.length));
    for (const vt of sample) {
        rows.push([vt.ma, randInt(1, 30), pick(khoaList)]);
    }
    return { headers, rows };
}

// ---------- Main -------------------------------------------------------------

(async () => {
    const outDir = path.join(__dirname, 'output');
    try {
        const master = await fetchMasterData();

        console.log('\n▶ Sinh file CSV...');
        const eq = generateEquipmentImport(master);
        writeCsv(path.join(outDir, 'test_import_thietbi.csv'), eq.headers, eq.rows);

        const si = generateStockIn(master);
        writeCsv(path.join(outDir, 'test_stock_in_vattu.csv'), si.headers, si.rows);

        const so = generateStockOut(master);
        writeCsv(path.join(outDir, 'test_stock_out_vattu.csv'), so.headers, so.rows);

        console.log(`\n✅ Hoàn tất. Mở thư mục ${path.relative(process.cwd(), outDir)} để lấy 3 file test.`);
    } catch (err) {
        console.error('❌ Lỗi sinh dữ liệu test:', err.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
})();
