const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// API: Tìm kiếm thông tin tài sản dựa trên mã quét (Mã hệ thống hoặc RFID)
router.get('/scan/:code', async (req, res) => {
    try {
        const code = req.params.code.trim();

        // 1. Tìm trong bảng Thiết Bị trước (Sử dụng đúng cột gia_tri_mua)
        const queryTB = `
            SELECT 'Thiết bị y tế' as loai_tai_san, ma_thiet_bi as ma_tai_san, ten_thiet_bi as ten_tai_san, 
                   ma_khoa as vi_tri, trang_thai, gia_tri_mua as gia_tri, ma_rfid_chip
            FROM public.thiet_bi 
            WHERE ma_thiet_bi = $1 OR ma_rfid_chip = $1
        `;
        const resTB = await pool.query(queryTB, [code]);
        if (resTB.rows.length > 0) return res.status(200).json(resTB.rows[0]);

        // 2. Nếu không thấy, tìm tiếp trong bảng Vật Tư (Sử dụng các cột chuẩn của bảng vat_tu)
        const queryVT = `
            SELECT 'Vật tư y tế' as loai_tai_san, ma_vat_tu as ma_tai_san, ten_vat_tu as ten_tai_san, 
                   nhom_vat_tu as nhom, ma_kho as vi_tri, so_luong_ton, don_vi_tinh, ma_rfid_chip
            FROM public.vat_tu 
            WHERE ma_vat_tu = $1 OR ma_rfid_chip = $1
        `;
        const resVT = await pool.query(queryVT, [code]);
        if (resVT.rows.length > 0) return res.status(200).json(resVT.rows[0]);

        // 3. Nếu quét không ra gì
        res.status(404).json({ error: "Không tìm thấy dữ liệu cho mã này trên hệ thống!" });

    } catch (err) {
        console.error("Lỗi scan QR/Barcode:", err);
        res.status(500).json({ error: "Lỗi máy chủ khi truy vấn dữ liệu." });
    }
});

module.exports = router;
// Nhớ thêm app.use('/api/qrcode', require('./router/qrcode2')) vào file server.js của bạn