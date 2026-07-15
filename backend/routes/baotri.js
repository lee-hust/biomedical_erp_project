const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// =========================================================================
// 🗂️ CẤU HÌNH THƯ VIỆN & HẠ TẦNG LƯU TRỮ TRÊN MÁY LOCAL
// =========================================================================
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const pdfParse = require('pdf-parse');
const { createWorker, createScheduler } = require('tesseract.js');

// Hàm trích xuất các luồng ảnh JPEG từ file PDF stream (bao gồm cả các stream nén FlateDecode)
function extractJpegsFromPdf(buffer) {
    const images = [];
    const buffersToSearch = [buffer];
    
    // Giải nén các stream bị nén zlib / FlateDecode trong PDF
    let pos = 0;
    const streamHeader = Buffer.from('stream');
    const endHeader = Buffer.from('endstream');
    while ((pos = buffer.indexOf(streamHeader, pos)) !== -1) {
        let start = pos + streamHeader.length;
        if (buffer[start] === 0x0D && buffer[start+1] === 0x0A) start += 2;
        else if (buffer[start] === 0x0A) start += 1;
        
        let end = buffer.indexOf(endHeader, start);
        if (end !== -1) {
            const streamData = buffer.subarray(start, end);
            try {
                const decompressed = zlib.inflateSync(streamData);
                buffersToSearch.push(decompressed);
            } catch(e) {
                try {
                    const decompressed = zlib.unzipSync(streamData);
                    buffersToSearch.push(decompressed);
                } catch(e2){}
            }
            pos = end + endHeader.length;
        } else {
            break;
        }
    }

    // Quét tìm ảnh JPEG (\xFF\xD8\xFF ... \xFF\xD9) trong tất cả các luồng dữ liệu
    for (const buf of buffersToSearch) {
        let bPos = 0;
        while ((bPos = buf.indexOf(Buffer.from([0xFF, 0xD8, 0xFF]), bPos)) !== -1) {
            let bEnd = buf.indexOf(Buffer.from([0xFF, 0xD9]), bPos + 3);
            if (bEnd !== -1) {
                const imgBuf = buf.subarray(bPos, bEnd + 2);
                if (imgBuf.length > 5000) { // Lấy các ảnh chứng nhận có dung lượng đủ lớn
                    images.push(imgBuf);
                }
                bPos = bEnd + 2;
            } else {
                break;
            }
        }
    }

    return images;
}

const dir = './uploads/kiem_dinh/';
if (!fs.existsSync(dir)){
    fs.mkdirSync(dir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) { cb(null, dir); },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'CERT-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// =========================================================================
// 1. PHÂN HỆ QUẢN LÝ ĐỐI TÁC BẢO TRÌ
// =========================================================================

router.get('/nha-cung-cap', async (req, res) => {
    try {
        const { search, diem } = req.query;
        let query = `SELECT d.*, (SELECT ty_le_sla FROM public.lich_su_danh_gia WHERE ma_doi_tac = d.ma_doi_tac ORDER BY ngay_danh_gia DESC LIMIT 1) as ty_le_sla FROM public.doi_tac_bao_tri d WHERE 1=1`;
        const params = [];
        if (search) { params.push(`%${search}%`); query += ` AND (d.ten_cong_ty ILIKE $${params.length} OR d.mst ILIKE $${params.length})`; }
        if (diem) {
            const dVal = parseInt(diem);
            if (dVal === 5) query += ` AND d.diem_danh_gia >= 4.0 AND d.diem_danh_gia <= 5.0`;
            else if (dVal === 4) query += ` AND d.diem_danh_gia >= 3.0 AND d.diem_danh_gia < 4.0`;
            else if (dVal === 3) query += ` AND d.diem_danh_gia >= 2.0 AND d.diem_danh_gia < 3.0`;
            else if (dVal === 2) query += ` AND d.diem_danh_gia < 2.0`;
        }
        query += ` ORDER BY d.diem_danh_gia DESC`;
        const result = await pool.query(query, params);
        res.status(200).json(result.rows);
    } catch (err) { res.status(500).json({ error: "Lỗi máy chủ." }); }
});

router.post('/them-doi-tac', async (req, res) => {
    try {
        const { ma_doi_tac, ten_cong_ty, mst, so_dien_thoai, email, nhom_thiet_bi_phu_trach } = req.body;
        await pool.query(`INSERT INTO public.doi_tac_bao_tri (ma_doi_tac, ten_cong_ty, mst, so_dien_thoai, email, nhom_thiet_bi_phu_trach) VALUES ($1, $2, $3, $4, $5, $6)`, [ma_doi_tac, ten_cong_ty, mst, so_dien_thoai, email, nhom_thiet_bi_phu_trach]);
        res.status(201).json({ message: "Thêm thành công!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/doi-tac/:ma_doi_tac', async (req, res) => {
    try { await pool.query(`DELETE FROM public.doi_tac_bao_tri WHERE ma_doi_tac = $1`, [req.params.ma_doi_tac]); res.status(200).json({ message: "Xóa thành công" }); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/doi-tac/:ma_doi_tac', async (req, res) => {
    try {
        const { ten_cong_ty, mst, so_dien_thoai, email, nhom_thiet_bi_phu_trach } = req.body;
        await pool.query(`UPDATE public.doi_tac_bao_tri SET ten_cong_ty=$1, mst=$2, so_dien_thoai=$3, email=$4, nhom_thiet_bi_phu_trach=$5 WHERE ma_doi_tac=$6`, [ten_cong_ty, mst, so_dien_thoai, email, nhom_thiet_bi_phu_trach, req.params.ma_doi_tac]);
        res.status(200).json({ message: "Cập nhật thành công" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/danh-gia', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ma_doi_tac, diem_so, nhan_xet, ty_le_sla } = req.body;
        await client.query('BEGIN');
        await client.query(`INSERT INTO public.lich_su_danh_gia (ma_doi_tac, diem_so, nhan_xet, ty_le_sla, nguoi_danh_gia) VALUES ($1, $2, $3, $4, $5)`, [ma_doi_tac, diem_so, nhan_xet, ty_le_sla, 'Quản trị viên']);
        await client.query(`UPDATE public.doi_tac_bao_tri SET diem_danh_gia = (SELECT ROUND(AVG(diem_so), 1) FROM public.lich_su_danh_gia WHERE ma_doi_tac = $1), trang_thai_hop_tac = CASE WHEN (SELECT ROUND(AVG(diem_so), 1) FROM public.lich_su_danh_gia WHERE ma_doi_tac = $1) < 3.0 OR $2 < 3.0 THEN 'Cần xem xét hợp đồng' WHEN (SELECT ROUND(AVG(diem_so), 1) FROM public.lich_su_danh_gia WHERE ma_doi_tac = $1) < 4.0 OR $2 < 4.0 THEN 'Đang giám sát lỗi' ELSE 'Đang liên kết' END WHERE ma_doi_tac = $1`, [ma_doi_tac, parseFloat(ty_le_sla)]);
        await client.query('COMMIT'); res.status(200).json({ message: "Thành công" });
    } catch (err) { await client.query('ROLLBACK'); res.status(500).json({ error: err.message }); } finally { client.release(); }
});

router.get('/danh-sach-chon', async (req, res) => {
    try { const result = await pool.query('SELECT ma_doi_tac, ten_cong_ty FROM public.doi_tac_bao_tri ORDER BY ten_cong_ty ASC'); res.status(200).json(result.rows); } catch (err) { res.status(500).json({ error: "Lỗi" }); }
});

router.get('/bao-cao-excel/:ma_doi_tac', async (req, res) => {
    try {
        const detail = await pool.query(`SELECT ngay_danh_gia, diem_so, ty_le_sla, nhan_xet, nguoi_danh_gia FROM public.lich_su_danh_gia WHERE ma_doi_tac = $1 AND ngay_danh_gia >= CURRENT_DATE - INTERVAL '1 month' ORDER BY ngay_danh_gia DESC`, [req.params.ma_doi_tac]);
        const stats = await pool.query(`SELECT SUM(CASE WHEN diem_so >= 4.0 THEN 1 ELSE 0 END) as star_4_5, SUM(CASE WHEN diem_so >= 3.0 AND diem_so < 4.0 THEN 1 ELSE 0 END) as star_3_4, SUM(CASE WHEN diem_so >= 2.0 AND diem_so < 3.0 THEN 1 ELSE 0 END) as star_2_3, SUM(CASE WHEN diem_so < 2.0 THEN 1 ELSE 0 END) as star_duoi_2, SUM(CASE WHEN ty_le_sla >= 4.0 THEN 1 ELSE 0 END) as sla_4_5, SUM(CASE WHEN ty_le_sla >= 3.0 AND ty_le_sla < 4.0 THEN 1 ELSE 0 END) as sla_3_4, SUM(CASE WHEN ty_le_sla >= 2.0 AND ty_le_sla < 3.0 THEN 1 ELSE 0 END) as sla_2_3, SUM(CASE WHEN ty_le_sla < 2.0 THEN 1 ELSE 0 END) as sla_duoi_2, COUNT(*) as tong_so_danh_gia FROM public.lich_su_danh_gia WHERE ma_doi_tac = $1`, [req.params.ma_doi_tac]);
        const company = await pool.query('SELECT ten_cong_ty FROM public.doi_tac_bao_tri WHERE ma_doi_tac = $1', [req.params.ma_doi_tac]);
        res.status(200).json({ ten_cong_ty: company.rows.length > 0 ? company.rows[0].ten_cong_ty : req.params.ma_doi_tac, chi_tiet: detail.rows, thong_ke: stats.rows[0] });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// =========================================================================
// 2. PHÂN HỆ LẬP LỊCH TRÌNH VÀ KẾ HOẠCH BẢO TRÌ
// =========================================================================

router.get('/thiet-bi-sua-doi-tac', async (req, res) => {
    try { const result = await pool.query(`SELECT ma_thiet_bi, ten_thiet_bi, TRIM(trang_thai) as trang_thai, ma_khoa FROM public.thiet_bi WHERE LOWER(TRIM(trang_thai)) IN ('lỗi', 'hỏng', 'đang hỏng', 'sắp bảo trì') ORDER BY ma_thiet_bi ASC`); res.json(result.rows); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/cap-nhat-trang-thai-ke-hoach/:id', async (req, res) => {
    let client;
    try {
        client = await pool.connect(); const { trang_thai } = req.body; await client.query('BEGIN');
        const planRes = await client.query(`UPDATE public.lich_bao_tri_sua_chua_doi_tac SET trang_thai = $1 WHERE id = $2 RETURNING ma_thiet_bi, noi_dung_bao_tri, ma_doi_tac`, [trang_thai, req.params.id]);
        if (planRes.rows.length === 0) throw new Error("Không thấy kế hoạch");
        const kh = planRes.rows[0];
        if (trang_thai === 'Đã hoàn thành') {
            const maPSC = 'PSC-' + Date.now();
            await client.query(`INSERT INTO public.phieu_sua_chua (ma_phieu_sua, ma_thiet_bi, noi_dung_sua, trang_thai_phieu, ma_doi_tac, loai_xu_ly) VALUES ($1, $2, $3, 'Đã hoàn thành', $4, 'Đối tác')`, [maPSC, kh.ma_thiet_bi, `[Thuê ngoài] ` + kh.noi_dung_bao_tri, kh.ma_doi_tac]);
            await client.query(`UPDATE public.lich_bao_tri_sua_chua_doi_tac SET ma_phieu_sua = $1 WHERE id = $2`, [maPSC, req.params.id]);
            await client.query("UPDATE public.thiet_bi SET trang_thai = 'Hoạt động' WHERE ma_thiet_bi = $1", [kh.ma_thiet_bi]);
        }
        await client.query('COMMIT'); res.status(200).json({ message: "Thành công!" });
    } catch (err) { if(client) await client.query('ROLLBACK'); res.status(500).json({ error: err.message }); } finally { if(client) client.release(); }
});

router.get('/danh-sach-ke-hoach-doi-tac', async (req, res) => {
    try { const result = await pool.query(`SELECT l.id, l.ma_thiet_bi, l.ma_doi_tac, l.noi_dung_bao_tri, l.trang_thai, l.chi_phi_du_kien, l.ma_phieu_sua, t.ten_thiet_bi, d.ten_cong_ty FROM public.lich_bao_tri_sua_chua_doi_tac l LEFT JOIN public.thiet_bi t ON l.ma_thiet_bi = t.ma_thiet_bi LEFT JOIN public.doi_tac_bao_tri d ON l.ma_doi_tac = d.ma_doi_tac ORDER BY l.id DESC`); res.json(result.rows); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/them-ke-hoach-doi-tac', async (req, res) => {
    try {
        const { ma_thiet_bi, ma_doi_tac, ngay_bao_tri, chi_phi_du_kien, noi_dung_bao_tri } = req.body;
        await pool.query(`INSERT INTO public.lich_bao_tri_sua_chua_doi_tac (ma_thiet_bi, ma_doi_tac, ngay_bao_tri, chi_phi_du_kien, noi_dung_bao_tri, ky_thuat_vien, trang_thai) VALUES ($1, $2, $3, $4, $5, 'Đội ngũ đối tác', 'Chờ duyệt')`, [ma_thiet_bi, ma_doi_tac, ngay_bao_tri, chi_phi_du_kien, noi_dung_bao_tri]);
        res.status(201).json({ message: "Thành công" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/ke-hoach-doi-tac/:id', async (req, res) => {
    try { const result = await pool.query(`SELECT id, ma_thiet_bi, ma_doi_tac, TO_CHAR(ngay_bao_tri, 'YYYY-MM-DD') as ngay_bao_tri, chi_phi_du_kien, noi_dung_bao_tri FROM public.lich_bao_tri_sua_chua_doi_tac WHERE id = $1`, [req.params.id]); res.json(result.rows[0]); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/sua-ke-hoach-doi-tac/:id', async (req, res) => {
    try {
        const { ma_thiet_bi, ma_doi_tac, ngay_bao_tri, chi_phi_du_kien, noi_dung_bao_tri } = req.body;
        await pool.query(`UPDATE public.lich_bao_tri_sua_chua_doi_tac SET ma_thiet_bi=$1, ma_doi_tac=$2, ngay_bao_tri=$3, chi_phi_du_kien=$4, noi_dung_bao_tri=$5 WHERE id = $6`, [ma_thiet_bi, ma_doi_tac, ngay_bao_tri, chi_phi_du_kien, noi_dung_bao_tri, req.params.id]);
        res.json({ message: "Thành công!" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/xoa-ke-hoach-doi-tac/:id', async (req, res) => {
    try { await pool.query('DELETE FROM public.lich_bao_tri_sua_chua_doi_tac WHERE id = $1', [req.params.id]); res.json({ message: "Đã xóa" }); } catch (err) { res.status(500).json({ error: err.message }); }
});

// =========================================================================
// 3. PHÂN HỆ QUẢN LÝ HỢP ĐỒNG BẢO TRÌ
// =========================================================================

router.post('/luu-hop-dong', async (req, res) => {
    let client;
    try {
        client = await pool.connect();
        const { ma_hop_dong, ma_doi_tac, ten_hop_dong, ngay_bat_dau, ngay_ket_thuc, gia_tri_hop_dong, trang_thai, id_ke_hoach } = req.body;
        await client.query('BEGIN');
        const check = await client.query('SELECT id FROM public.hop_dong_bao_tri WHERE ma_hop_dong = $1', [ma_hop_dong]);
        if (check.rows.length > 0) {
            await client.query(`UPDATE public.hop_dong_bao_tri SET ten_hop_dong=$1, ngay_bat_dau=$2, ngay_ket_thuc=$3, gia_tri_hop_dong=$4, trang_thai=$5 WHERE ma_hop_dong=$6`, [ten_hop_dong, ngay_bat_dau, ngay_ket_thuc, gia_tri_hop_dong, trang_thai, ma_hop_dong]);
        } else {
            await client.query(`INSERT INTO public.hop_dong_bao_tri (ma_hop_dong, ma_doi_tac, ten_hop_dong, ngay_bat_dau, ngay_ket_thuc, gia_tri_hop_dong, trang_thai) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [ma_hop_dong, ma_doi_tac, ten_hop_dong, ngay_bat_dau, ngay_ket_thuc, gia_tri_hop_dong, trang_thai]);
        }
        if (id_ke_hoach) await client.query(`UPDATE public.lich_bao_tri_sua_chua_doi_tac SET chi_phi_du_kien = $1 WHERE id = $2`, [gia_tri_hop_dong, id_ke_hoach]);
        await client.query('COMMIT'); res.status(200).json({ message: "Thành công!" });
    } catch (err) { if(client) await client.query('ROLLBACK'); res.status(500).json({ error: err.message }); } finally { client.release(); }
});

router.get('/danh-sach-hop-dong', async (req, res) => {
    try { const result = await pool.query(`SELECT h.*, d.ten_cong_ty FROM public.hop_dong_bao_tri h LEFT JOIN public.doi_tac_bao_tri d ON h.ma_doi_tac = d.ma_doi_tac ORDER BY h.ngay_bat_dau DESC`); res.json(result.rows); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/chi-tiet-hop-dong/:ma_hop_dong', async (req, res) => {
    try { const result = await pool.query(`SELECT ma_hop_dong, ma_doi_tac, ten_hop_dong, TO_CHAR(ngay_bat_dau, 'YYYY-MM-DD') as ngay_bat_dau, TO_CHAR(ngay_ket_thuc, 'YYYY-MM-DD') as ngay_ket_thuc, gia_tri_hop_dong, trang_thai FROM public.hop_dong_bao_tri WHERE ma_hop_dong = $1`, [req.params.ma_hop_dong]); res.json(result.rows[0] || null); } catch (err) { res.status(500).json({ error: err.message }); }
});

// =========================================================================
// 4. 🔥 PHÂN HỆ GIÁM SÁT KIỂM ĐỊNH TÀI SẢN (PHÂN TRANG & BATCH PDF LOCAL)
// =========================================================================

router.get('/danh-sach-kiem-dinh-phan-trang', async (req, res) => {
    try {
        const { search, page = 1, limit = 10 } = req.query;
        const page_num = parseInt(page);
        const limit_num = parseInt(limit);
        const offset = (page_num - 1) * limit_num;

        const cte_base = `
            WITH computed_status AS (
                SELECT t.*, k.ten_khoa,
                       CASE 
                           WHEN t.trang_thai = 'Lỗi' THEN 'Lỗi'
                           WHEN t.ngay_tinh_khau_hao IS NULL THEN 'Hoạt động'
                           WHEN t.ngay_tinh_khau_hao < CURRENT_DATE THEN 'Quá kiểm định'
                           WHEN t.ngay_tinh_khau_hao BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days' THEN 'Sắp kiểm định'
                           ELSE 'Hoạt động'
                       END as m_trang_thai
                FROM public.thiet_bi t
                LEFT JOIN public.khoa_phong k ON lower(trim(t.ma_khoa)) = lower(trim(k.ma_khoa))
                WHERE t.ma_thiet_bi_cha IS NULL
            )
        `;

        let query_text = cte_base + `
            SELECT ma_thiet_bi, ten_thiet_bi, model, serial_number, COALESCE(ten_khoa, ma_khoa) as ten_khoa,
                   TO_CHAR(ngay_tinh_khau_hao, 'DD/MM/YYYY') as han_kiem_dinh, 
                   m_trang_thai as trang_thai
            FROM computed_status
            WHERE m_trang_thai IN ('Sắp kiểm định', 'Quá kiểm định')
        `;

        let count_text = cte_base + `
            SELECT COUNT(*) as total FROM computed_status
            WHERE m_trang_thai IN ('Sắp kiểm định', 'Quá kiểm định')
        `;

        const query_params = [];
        if (search) {
            query_params.push(`%${search.toLowerCase()}%`);
            const search_where = ` AND (lower(ma_thiet_bi) LIKE $1 OR lower(ten_thiet_bi) LIKE $1 OR lower(serial_number) LIKE $1 OR lower(model) LIKE $1)`;
            query_text += search_where;
            count_text += search_where;
        }

        const count_res = await pool.query(count_text, query_params);
        const total_records = parseInt(count_res.rows[0].total || 0);
        const total_pages = Math.ceil(total_records / limit_num);

        const result = await pool.query(query_text, query_params);
        res.json({ data: result.rows, pagination: { totalRecords: total_records, totalPages: total_pages, currentPage: page_num, limit: limit_num } });
    } catch (err) { res.status(500).send("Lỗi tải lưới: " + err.message); }
});

// Hàm chuyển đổi RGB raw thành định dạng file BMP để Tesseract OCR đọc cực nhanh và chính xác
function createBmpBufferFromRgb(rgbData, width, height) {
    const rowSize = Math.floor((24 * width + 31) / 32) * 4;
    const pixelArraySize = rowSize * height;
    const fileSize = 54 + pixelArraySize;
    const buf = Buffer.alloc(fileSize);
    buf.write('BM', 0);
    buf.writeUInt32LE(fileSize, 2);
    buf.writeUInt32LE(54, 10);
    buf.writeUInt32LE(40, 14);
    buf.writeInt32LE(width, 18);
    buf.writeInt32LE(-height, 22); // Top-down
    buf.writeUInt16LE(1, 26);
    buf.writeUInt16LE(24, 28);
    buf.writeUInt32LE(0, 30);
    buf.writeUInt32LE(pixelArraySize, 34);
    let srcIdx = 0;
    for (let y = 0; y < height; y++) {
        let dstIdx = 54 + y * rowSize;
        for (let x = 0; x < width; x++) {
            buf[dstIdx] = rgbData[srcIdx+2];
            buf[dstIdx+1] = rgbData[srcIdx+1];
            buf[dstIdx+2] = rgbData[srcIdx];
            srcIdx += 3;
            dstIdx += 3;
        }
    }
    return buf;
}

// Hàm OCR siêu việt bóc tách trực tiếp đối tượng ảnh từ các trang PDF (Sử dụng Parallel Scheduler và Multi-workers)
async function extractTextWithOcrFromPdf(fileBuffer) {
    let ocrCombinedText = '';
    const scheduler = createScheduler();
    const workers = [];
    try {
        delete require.cache[require.resolve('pdf-parse')];
        const localPdfParse = require('pdf-parse');
        const parser = new localPdfParse.PDFParse({ data: fileBuffer });
        const doc = await parser.load();

        // Khởi tạo Worker Pool (2 workers chạy song song giúp tối ưu hóa đa nhân CPU)
        const numWorkers = 2;
        for (let w = 0; w < numWorkers; w++) {
            const worker = await createWorker('vie+eng');
            scheduler.addWorker(worker);
            workers.push(worker);
        }

        const imageBuffers = [];

        for (let p = 1; p <= doc.numPages; p++) {
            const page = await doc.getPage(p);
            const ops = await page.getOperatorList();
            for (let i = 0; i < ops.fnArray.length; i++) {
                if (ops.fnArray[i] === 85 || ops.fnArray[i] === 86) { // paintImageXObject or paintInlineImageXObject
                    const imgName = ops.argsArray[i][0];
                    await new Promise(resolve => {
                        const imgObjMap = (page.objs && page.objs.has(imgName)) ? page.objs : page.commonObjs;
                        if (imgObjMap && imgObjMap.has(imgName)) {
                            imgObjMap.get(imgName, (imgObj) => {
                                if (imgObj && imgObj.data && imgObj.width > 400) {
                                    try {
                                        const bmpBuf = createBmpBufferFromRgb(imgObj.data, imgObj.width, imgObj.height);
                                        imageBuffers.push(bmpBuf);
                                    } catch (e) {
                                        console.warn("Lỗi trích xuất ảnh trang " + p + ":", e.message);
                                    }
                                }
                                resolve();
                            });
                        } else {
                            resolve();
                        }
                    });
                }
            }
        }

        if (imageBuffers.length > 0) {
            console.log(`⚡ [PARALLEL OCR] Đang nhận dạng ${imageBuffers.length} ảnh song song với ${numWorkers} workers...`);
            const results = await Promise.all(
                imageBuffers.map(bmpBuf => scheduler.addJob('recognize', bmpBuf))
            );
            for (const ret of results) {
                if (ret && ret.data && ret.data.text) {
                    ocrCombinedText += '\n' + ret.data.text;
                }
            }
        }
    } catch (err) {
        console.error("Lỗi extractTextWithOcrFromPdf:", err.message);
    } finally {
        try {
            await scheduler.terminate();
        } catch (termErr) {
            // Bỏ qua lỗi tắt scheduler
        }
    }
    return ocrCombinedText;
}

// Hàm Cloud OCR sử dụng OCR.space API (Tự động nhận diện không gây nặng máy local)
async function extractTextWithOcrSpace(fileBuffer, filename) {
    try {
        const axios = require('axios');
        const FormData = require('form-data');
        console.log("⚡ [OCR.SPACE CLOUD] Đang gửi tệp y tế lên Cloud OCR.space API...");
        const form = new FormData();
        form.append('apikey', 'helloworld'); // Public free key
        form.append('language', 'vnm'); // Nhận diện tiếng Việt (chuẩn OCR.space)
        form.append('isOverlayRequired', 'false');
        form.append('OCREngine', '2'); // Bắt buộc dùng Engine 2 để nhận diện tiếng Việt (tránh lỗi E201)
        form.append('file', fileBuffer, {
            filename: filename || 'document.pdf',
            contentType: 'application/pdf'
        });

        const response = await axios.post('https://api.ocr.space/parse/image', form, {
            headers: form.getHeaders(),
            maxContentLength: Infinity,
            maxBodyLength: Infinity
        });

        if (response.data && response.data.ParsedResults && response.data.ParsedResults.length > 0) {
            let combinedText = '';
            for (const result of response.data.ParsedResults) {
                if (result.ParsedText) {
                    combinedText += '\n' + result.ParsedText;
                }
            }
            console.log("✅ [OCR.SPACE CLOUD] Đã bóc tách chữ từ Cloud OCR thành công!");
            return combinedText;
        } else {
            console.warn("⚠️ [OCR.SPACE CLOUD] Phản hồi trống hoặc có lỗi từ Cloud OCR:", response.data);
            return '';
        }
    } catch (err) {
        console.error("❌ [OCR.SPACE CLOUD] Lỗi kết nối Cloud OCR API:", err.message);
        return '';
    }
}

// Hàm phân tách PDF thành từng trang độc lập và chạy OCR song song
async function extractTextFromPdfInChunks(fileBuffer, originalFilename) {
    let combinedOcrText = '';
    try {
        const { PDFDocument } = require('pdf-lib');
        console.log("📄 [PDF-LIB SPLITTER] Đang nạp và phân tích cấu trúc tệp PDF...");
        const pdfDoc = await PDFDocument.load(fileBuffer);
        const pageCount = pdfDoc.getPageCount();
        console.log(`📄 [PDF-LIB SPLITTER] Tệp có tổng cộng ${pageCount} trang.`);

        // Nếu tệp chỉ có <= 3 trang, gửi trực tiếp cả tệp để tiết kiệm request
        if (pageCount <= 3) {
            console.log("⚡ [PDF-LIB SPLITTER] Tệp ngắn (<= 3 trang), gửi trực tiếp không cần cắt nhỏ.");
            return await extractTextWithOcrSpace(fileBuffer, originalFilename);
        }

        // Cắt nhỏ PDF thành từng trang độc lập
        const pageBuffers = [];
        for (let i = 0; i < pageCount; i++) {
            const subDoc = await PDFDocument.create();
            const [copiedPage] = await subDoc.copyPages(pdfDoc, [i]);
            subDoc.addPage(copiedPage);
            const subBuffer = await subDoc.save();
            pageBuffers.push({
                buffer: Buffer.from(subBuffer),
                pageIndex: i + 1
            });
        }

        // Thực hiện gửi song song (parallel) lên Cloud OCR.space API theo lô (batch) để tránh quá tải
        const batchSize = 3;
        console.log(`⚡ [PARALLEL CLOUD OCR] Bắt đầu xử lý song song ${pageCount} trang với kích thước lô ${batchSize}...`);

        for (let i = 0; i < pageBuffers.length; i += batchSize) {
            const batch = pageBuffers.slice(i, i + batchSize);
            console.log(`⚡ [PARALLEL CLOUD OCR] Đang chạy lô trang: ${batch.map(b => b.pageIndex).join(', ')}`);
            
            const promises = batch.map(item => {
                return extractTextWithOcrSpace(item.buffer, `page_${item.pageIndex}_${originalFilename}`)
                    .then(text => ({ page: item.pageIndex, text }))
                    .catch(err => {
                        console.error(`❌ Lỗi OCR trang ${item.pageIndex}:`, err.message);
                        return { page: item.pageIndex, text: '' };
                    });
            });

            const results = await Promise.all(promises);
            for (const res of results) {
                if (res.text) {
                    combinedOcrText += '\n' + res.text;
                }
            }
        }
        console.log("✅ [PARALLEL CLOUD OCR] Đã hoàn thành nhận diện toàn bộ các trang!");
    } catch (err) {
        console.error("❌ [PDF-LIB SPLITTER] Lỗi phân tách hoặc gửi OCR song song:", err.message);
    }
    return combinedOcrText;
}

// =========================================================================
// HÀM BÓC TÁCH TỆP KIỂM ĐỊNH HÀNG LOẠT (HỖ TRỢ PDF, WORD .DOCX VÀ TEXT .TXT)
// =========================================================================
router.post('/import-batch-pdf', upload.single('file_pdf_batch'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: "Không tìm thấy tệp kiểm định." });

        const fileBuffer = fs.readFileSync(req.file.path);
        const search_keyword = req.body.search_keyword ? req.body.search_keyword.trim() : '';
        const custom_date = req.body.custom_date ? req.body.custom_date.trim() : '';
        const originalFilename = req.file.originalname || '';
        const ext = path.extname(originalFilename).toLowerCase();

        let textRaw = '';

        if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
            try {
                const XLSX = require('xlsx');
                const workbook = XLSX.readFile(req.file.path);
                const sheetName = workbook.SheetNames[0];
                const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
                textRaw = rows.map(r => Object.values(r).join(' ')).join('\n');
                console.log("📊 [NHẬP TỆP MỚI] Đã đọc văn bản từ file Excel/CSV!");
            } catch (xErr) {
                console.warn("Lỗi đọc file Excel:", xErr.message);
            }
        } else if (ext === '.docx' || ext === '.doc') {
            try {
                const mammoth = require('mammoth');
                const docRes = await mammoth.extractRawText({ buffer: fileBuffer });
                textRaw = docRes.value || '';
                console.log("📄 [NHẬP TỆP MỚI] Đã đọc văn bản từ file Word (.docx) 100% chính xác!");
            } catch (wErr) {
                console.warn("Lỗi đọc file Word:", wErr.message);
            }
        } else if (ext === '.txt') {
            textRaw = fileBuffer.toString('utf-8');
            console.log("📄 [NHẬP TỆP MỚI] Đã đọc văn bản từ file Text (.txt) 100% chính xác!");
        } else {
            // Xử lý file PDF
            delete require.cache[require.resolve('pdf-parse')];
            const localPdfParse = require('pdf-parse');
            const parseFunc = localPdfParse.PDFParse ? (buf) => new localPdfParse.PDFParse({ data: buf }).getText() : (localPdfParse.default || localPdfParse);

            try {
                const pdfData = await parseFunc(fileBuffer);
                textRaw = pdfData.text || '';
                
                // 📊 TRÍCH XUẤT SIÊU DỮ LIỆU (METADATA INFO) ĐƯỢC TẠO BỞI CÁC PHẦN MỀM PDF OCR (ADOBE, ABBYY...)
                if (pdfData && pdfData.info) {
                    const infoFields = [];
                    for (const [key, val] of Object.entries(pdfData.info)) {
                        if (val && typeof val === 'string') {
                            infoFields.push(`${key}: ${val}`);
                        }
                    }
                    if (infoFields.length > 0) {
                        const metaStr = infoFields.join('\n');
                        textRaw += '\n' + metaStr;
                        console.log("📊 [NHẬP TỆP MỚI] Đã trích xuất siêu dữ liệu PDF Info:\n", metaStr);
                    }
                }

                // 📊 TRÍCH XUẤT XMP METADATA NÂNG CAO TỪ PHẦN MỀM PDF OCR
                if (pdfData && pdfData.metadata && typeof pdfData.metadata.get === 'function') {
                    const xmpKeys = ['dc:title', 'dc:subject', 'dc:description', 'pdf:keywords', 'xmp:creatortool', 'pdf:producer'];
                    const xmpFields = [];
                    for (const key of xmpKeys) {
                        try {
                            const val = pdfData.metadata.get(key);
                            if (val && typeof val === 'string') {
                                xmpFields.push(`${key}: ${val}`);
                            }
                        } catch (mErr) {}
                    }
                    if (xmpFields.length > 0) {
                        const xmpStr = xmpFields.join('\n');
                        textRaw += '\n' + xmpStr;
                        console.log("📊 [NHẬP TỆP MỚI] Đã trích xuất XMP Metadata y khoa:\n", xmpStr);
                    }
                }
            } catch (pErr) {
                console.warn("Cảnh báo bóc tách text PDF:", pErr.message);
            }

            // 🟢 TỐI ƯU HÓA: Kiểm tra nhanh xem đã khớp thiết bị nào trong CSDL từ siêu dữ liệu hoặc lớp chữ có sẵn chưa
            const initialClean = textRaw.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            let isMatched = false;
            try {
                const checkRes = await pool.query(
                    `SELECT ma_thiet_bi, serial_number FROM public.thiet_bi 
                     WHERE (serial_number IS NOT NULL AND TRIM(serial_number) != '') 
                        OR (ma_thiet_bi IS NOT NULL AND TRIM(ma_thiet_bi) != '')`
                );
                for (const row of checkRes.rows) {
                    const snClean = (row.serial_number || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                    const maClean = (row.ma_thiet_bi || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                    if ((snClean.length >= 3 && initialClean.includes(snClean)) || 
                        (maClean.length >= 3 && initialClean.includes(maClean))) {
                        isMatched = true;
                        break;
                    }
                }
            } catch (dbErr) {
                console.warn("Cảnh báo lỗi truy vấn kiểm tra thiết bị khớp:", dbErr.message);
            }

            // 🟢 TỰ ĐỘNG GỌI CLOUD OCR NẾU KHÔNG TÌM THẤY THIẾT BỊ KHỚP VÀ FILE LÀ ẢNH SCAN THÔ
            if (isMatched) {
                console.log("⚡ [BYPASS CLOUD OCR] Tìm thấy thiết bị khớp từ siêu dữ liệu/lớp chữ PDF thành công!");
            } else if (initialClean.length <= 30 || initialClean.includes("1of4") || initialClean.includes("1of2") || initialClean.length < 500) {
                console.log("⚡ [CLOUD OCR AUTOMATION] Phát hiện file PDF dạng ảnh Scan và không khớp mã CSDL. Đang gửi lên Cloud OCR để bóc tách tự động...");
                try {
                    const cloudOcrText = await extractTextFromPdfInChunks(fileBuffer, originalFilename);
                    if (cloudOcrText && cloudOcrText.trim().length > 0) {
                        textRaw += '\n' + cloudOcrText;
                        console.log("✅ [CLOUD OCR AUTOMATION] Đã nhận diện chữ từ Cloud OCR thành công!");
                    }
                } catch (ocrErr) {
                    console.error("❌ [CLOUD OCR AUTOMATION] Lỗi nhận diện chữ từ Cloud OCR:", ocrErr.message);
                }
            }
        }

        const textRawNormalized = textRaw.replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\u00ad]/g, ' ');
        const textNoSpace = textRawNormalized.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

        // -----------------------------------------------------------------
        // HÀM HỖ TRỢ CHUYỂN ĐỔI NGÀY SANG CHUẨN ISO YYYY-MM-DD
        // -----------------------------------------------------------------
        const formatIsoDate = (dateStr) => {
            if (!dateStr) return null;
            const clean = dateStr.replace(/\s+/g, '').replace(/[\.\/]/g, '-');
            const parts = clean.split('-');
            if (parts.length === 3) {
                if (parts[0].length === 4) { // YYYY-MM-DD
                    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                } else if (parts[2].length === 4) { // DD-MM-YYYY
                    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                }
            }
            return null;
        };

        // 🎯 QUÉT TẤT CẢ NGÀY HIỆU LỰC KIỂM ĐỊNH TRONG FILE PDF HOẶC LẤY NGÀY MẶC ĐỊNH
        const danh_sach_ngay = [];
        const regexDate = /(?:Hiệu lực đến ngày|Valid to date|Valid to|Ngày hết hạn|Hạn hiệu lực|Có giá trị đến|Ngày kiểm định|Hạn kiểm định|Đến ngày)[:\s\n]*(\d{1,2}\s*[-/\.]\s*\d{1,2}\s*[-/\.]\s*\d{4}|\d{4}\s*[-/\.]\s*\d{1,2}\s*[-/\.]\s*\d{1,2})/gi;
        let dMatch;
        while ((dMatch = regexDate.exec(textRawNormalized)) !== null) {
            const formatted = formatIsoDate(dMatch[1]);
            if (formatted && !danh_sach_ngay.includes(formatted)) danh_sach_ngay.push(formatted);
        }
        if (danh_sach_ngay.length === 0) {
            const genericDateRegex = /(\d{1,2}\s*[-/\.]\s*\d{1,2}\s*[-/\.]\s*20\d{2})/g;
            while ((dMatch = genericDateRegex.exec(textRawNormalized)) !== null) {
                const formatted = formatIsoDate(dMatch[0]);
                if (formatted && !danh_sach_ngay.includes(formatted)) danh_sach_ngay.push(formatted);
            }
        }

        // Nếu không tìm thấy ngày trong PDF, ưu tiên lấy custom_date do người dùng chọn, hoặc mặc định 1 năm từ hôm nay
        const nextYearDate = new Date();
        nextYearDate.setFullYear(nextYearDate.getFullYear() + 1);
        const defaultDate = danh_sach_ngay[0] || custom_date || nextYearDate.toISOString().split('T')[0];

        // 🎯 ĐỐI CHIẾU VỚI CSDL THEO PHƯƠNG PHÁP KHÔNG KHOẢNG TRẮNG SIÊU CHÍNH XÁC
        const dbRes = await pool.query(`SELECT ma_thiet_bi, serial_number, ten_thiet_bi, model FROM public.thiet_bi WHERE (serial_number IS NOT NULL AND TRIM(serial_number) != '') OR (ma_thiet_bi IS NOT NULL AND TRIM(ma_thiet_bi) != '')`);
        const allDbEquipments = dbRes.rows;

        const updatesToPerform = []; // Danh sách { serial, date }

        // 1. Khớp theo văn bản vector PDF hoặc kết quả OCR
        if (textNoSpace.length >= 5) {
            for (const row of allDbEquipments) {
                const sn = row.serial_number ? row.serial_number.trim() : '';
                const ma = row.ma_thiet_bi ? row.ma_thiet_bi.trim() : '';
                const snClean = sn.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                const maClean = ma.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

                let matchedKey = null;
                if (snClean.length >= 3 && textNoSpace.includes(snClean)) {
                    matchedKey = sn;
                } else if (maClean.length >= 3 && textNoSpace.includes(maClean)) {
                    matchedKey = ma;
                }

                if (matchedKey && !updatesToPerform.some(u => u.serial.toLowerCase() === matchedKey.toLowerCase())) {
                    updatesToPerform.push({ serial: matchedKey, date: defaultDate });
                }
            }
        }

        // 2. TẦNG DỰ PHÒNG CHUẨN XÁC (CHO PDF SCAN / FILE ẢNH): Khớp theo Từ khóa ô tìm kiếm & Tên file
        if (updatesToPerform.length === 0) {
            const matchTargets = [];
            if (search_keyword && search_keyword.length >= 2) matchTargets.push(search_keyword);
            if (originalFilename) matchTargets.push(originalFilename);

            for (const target of matchTargets) {
                const targetClean = target.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                // Trích xuất tiền tố mã (Ví dụ: "APWY02732" -> lấy tiền tố "apwy")
                const prefixMatch = target.match(/^([A-Za-z]{2,8})/);
                const prefix = prefixMatch ? prefixMatch[1].toLowerCase() : '';

                for (const row of allDbEquipments) {
                    const sn = row.serial_number ? row.serial_number.trim() : '';
                    const ma = row.ma_thiet_bi ? row.ma_thiet_bi.trim() : '';
                    const snClean = sn.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                    const maClean = ma.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

                    let isMatch = false;
                    if (snClean && (snClean.includes(targetClean) || targetClean.includes(snClean))) {
                        isMatch = true;
                    } else if (maClean && (maClean.includes(targetClean) || targetClean.includes(maClean))) {
                        isMatch = true;
                    } else if (prefix && prefix.length >= 3 && (snClean.startsWith(prefix) || maClean.includes(prefix))) {
                        isMatch = true;
                    }

                    if (isMatch) {
                        const key = sn || ma;
                        if (!updatesToPerform.some(u => u.serial.toLowerCase() === key.toLowerCase())) {
                            updatesToPerform.push({ 
                                serial: key, 
                                date: defaultDate,
                                ma_thiet_bi: row.ma_thiet_bi,
                                ten_thiet_bi: row.ten_thiet_bi,
                                model: row.model,
                                serial_number: row.serial_number
                            });
                        }
                    }
                }
            }
        }

        // Bổ sung đầy đủ thông tin thiết bị cho danh sách xem trước
        for (const u of updatesToPerform) {
            if (!u.ten_thiet_bi) {
                const dbInfo = allDbEquipments.find(r => (r.serial_number && r.serial_number.trim().toLowerCase() === u.serial.toLowerCase()) || (r.ma_thiet_bi && r.ma_thiet_bi.trim().toLowerCase() === u.serial.toLowerCase()));
                if (dbInfo) {
                    u.ma_thiet_bi = dbInfo.ma_thiet_bi;
                    u.ten_thiet_bi = dbInfo.ten_thiet_bi;
                    u.model = dbInfo.model;
                    u.serial_number = dbInfo.serial_number;
                }
            }
        }

        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);

        if (updatesToPerform.length === 0) {
            return res.status(400).json({ 
                error: "Không tìm thấy Mã hoặc Số Seri thiết bị khớp trong CSDL với tệp kiểm định vừa tải lên.",
                extracted_text_preview: textRawNormalized.substring(0, 500) || "(Tệp dạng ảnh Scan rỗng chữ)"
            });
        }

        // 🟢 GIẢI PHÁP 1: TRẢ VỀ DANH SÁCH ĐỐI CHIẾU XEM TRƯỚC (PREVIEW) ĐỂ NGUỜI DÙNG XÁC NHẬN
        res.json({
            success: true,
            filename: originalFilename,
            total_found: updatesToPerform.length,
            preview_items: updatesToPerform.map(u => ({
                ma_thiet_bi: u.ma_thiet_bi || u.serial,
                ten_thiet_bi: u.ten_thiet_bi || 'Thiết bị y tế',
                model: u.model || '—',
                serial_number: u.serial_number || u.serial,
                ngay_hieu_luc_moi: u.date,
                trang_thai_match: "Khớp 100%"
            }))
        });
    } catch (err) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(500).json({ error: err.message });
    }
});

// =========================================================================
// API XÁC NHẬN BATCH KIỂM ĐỊNH TỪ XEM TRƯỚC VÀO CSDL (GIẢI PHÁP 1)
// =========================================================================
router.post('/xac-nhan-batch-kiem-dinh', async (req, res) => {
    const client = await pool.connect();
    try {
        const { danh_sach_xac_nhan } = req.body;
        if (!danh_sach_xac_nhan || !Array.isArray(danh_sach_xac_nhan) || danh_sach_xac_nhan.length === 0) {
            return res.status(400).send("Không có danh sách thiết bị nào được chọn để cập nhật.");
        }

        await client.query('BEGIN');
        let total_updated = 0;

        for (const item of danh_sach_xac_nhan) {
            const { serial_number, ma_thiet_bi, ngay_hieu_luc_moi } = item;
            const targetKey = serial_number || ma_thiet_bi;

            const sql_update = `
                UPDATE public.thiet_bi 
                SET ngay_tinh_khau_hao = $1 
                WHERE LOWER(TRIM(serial_number)) = LOWER(TRIM($2)) 
                   OR LOWER(TRIM(ma_thiet_bi)) = LOWER(TRIM($2))
                   OR REPLACE(LOWER(serial_number), ' ', '') = REPLACE(LOWER($2), ' ', '')
                   OR REPLACE(LOWER(ma_thiet_bi), ' ', '') = REPLACE(LOWER($2), ' ', '')
            `;
            const update_res = await client.query(sql_update, [ngay_hieu_luc_moi, targetKey]);
            total_updated += update_res.rowCount;
        }

        await client.query('COMMIT');
        res.status(200).send(`Đã chính thức cập nhật thành công mốc hiệu lực kiểm định mới cho ${total_updated} thiết bị y tế vào CSDL!`);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi cập nhật CSDL: " + err.message);
    } finally {
        client.release();
    }
});

// =========================================================================
// API NHẬP KẾT QUẢ KIỂM ĐỊNH TỪ FILE EXCEL / CSV (KẾT HỢP GIẢI PHÁP 1 & 2: XEM TRƯỚC + XÁC NHẬN)
// =========================================================================
router.post('/import-excel-kiem-dinh', upload.single('file_excel_kd'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: "Không tìm thấy tệp Excel/CSV." });

        const XLSX = require('xlsx');
        const workbook = XLSX.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);

        if (!rows || rows.length === 0) {
            return res.status(400).json({ error: "Tệp Excel rỗng hoặc không đúng định dạng cột." });
        }

        const client = await pool.connect();
        try {
            const dbRes = await client.query(`SELECT ma_thiet_bi, serial_number, ten_thiet_bi, model FROM public.thiet_bi WHERE (serial_number IS NOT NULL AND TRIM(serial_number) != '') OR (ma_thiet_bi IS NOT NULL AND TRIM(ma_thiet_bi) != '')`);
            const allDbEquipments = dbRes.rows;
            const updatesToPerform = [];

            for (const row of rows) {
                const targetKey = (
                    row['Ma_Thiet_Bi'] || row['Mã thiết bị'] || row['ma_thiet_bi'] ||
                    row['So_Seri'] || row['Số Seri'] || row['so_seri'] || row['Serial'] || row['serial'] || ''
                ).toString().trim();

                let expiryDate = (
                    row['Hiieu_Luc_Den_Ngay'] || row['Hiệu lực đến ngày'] || row['hiieu_luc_den_ngay'] ||
                    row['Ngay_Het_Han'] || row['Ngày hết hạn'] || row['ngay_het_han'] ||
                    row['Ngay_Kiem_Dinh_Tiep_Theo'] || row['Ngày kiểm định tiếp theo'] || ''
                );

                if (targetKey && expiryDate) {
                    if (typeof expiryDate === 'number') {
                        const dateObj = XLSX.SSF.parse_date_code(expiryDate);
                        if (dateObj) {
                            expiryDate = `${dateObj.y}-${String(dateObj.m).padStart(2, '0')}-${String(dateObj.d).padStart(2, '0')}`;
                        }
                    } else {
                        const clean = expiryDate.toString().replace(/\s+/g, '').replace(/[\.\/]/g, '-');
                        const parts = clean.split('-');
                        if (parts.length === 3) {
                            if (parts[0].length === 4) expiryDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                            else if (parts[2].length === 4) expiryDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                        }
                    }

                    const targetClean = targetKey.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                    const dbInfo = allDbEquipments.find(r => {
                        const snClean = (r.serial_number || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                        const maClean = (r.ma_thiet_bi || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                        return (snClean && snClean === targetClean) || (maClean && maClean === targetClean);
                    });

                    if (dbInfo) {
                        updatesToPerform.push({
                            ma_thiet_bi: dbInfo.ma_thiet_bi || targetKey,
                            ten_thiet_bi: dbInfo.ten_thiet_bi || 'Thiết bị y tế',
                            model: dbInfo.model || '—',
                            serial_number: dbInfo.serial_number || targetKey,
                            ngay_hieu_luc_moi: expiryDate,
                            trang_thai_match: "Excel Khớp 100%"
                        });
                    } else {
                        updatesToPerform.push({
                            ma_thiet_bi: targetKey,
                            ten_thiet_bi: row['Ten_Thiet_Bi'] || row['Tên thiết bị'] || 'Thiết bị từ Excel',
                            model: row['Model'] || '—',
                            serial_number: targetKey,
                            ngay_hieu_luc_moi: expiryDate,
                            trang_thai_match: "Mã/Seri Excel"
                        });
                    }
                }
            }

            if (updatesToPerform.length === 0) {
                return res.status(400).json({ error: "Không tìm thấy cột Mã/Số Seri hoặc Ngày hiệu lực hợp lệ trong tệp Excel." });
            }

            res.json({
                success: true,
                filename: req.file.originalname || 'Excel_Kiem_Dinh.xlsx',
                total_found: updatesToPerform.length,
                preview_items: updatesToPerform
            });
        } finally {
            client.release();
        }
    } catch (err) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(500).json({ error: "Lỗi xử lý tệp Excel: " + err.message });
    }
});

module.exports = router;