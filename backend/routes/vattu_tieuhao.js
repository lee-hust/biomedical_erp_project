const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// ==========================================================
// 1. API: LẤY DANH SÁCH VẬT TƯ TIÊU HAO (Áp dụng FEFO)
// ==========================================================
// ==========================================================
// 1. LẤY DANH SÁCH VẬT TƯ TIÊU HAO (Kết hợp JOIN để lấy dữ liệu Lô)
// ==========================================================
router.get('/danh-sach-tieu-hao', async (req, res) => {
    try {
        const { tuNgay, denNgay, ncc, trangThai, tinhTrangKho } = req.query;

        // BẮT ĐẦU SỬA: Dùng LEFT JOIN để lấy tồn kho thực tế từ bảng lo_vat_tu
        let query = `
            SELECT v.id, v.ma_vat_tu, v.ten_vat_tu, v.nhom_vat_tu, v.nha_cung_cap,
                   l.id as id_lo, l.so_lot as so_lo_san_xuat, l.han_su_dung, 
                   v.so_luong_ton as tong_ton_kho, 
                   COALESCE(l.so_luong_con, 0) as ton_kho_lo, 
                   v.muc_toi_thieu, v.ma_rfid_chip
            FROM public.vat_tu v
            LEFT JOIN public.lo_vat_tu l ON v.ma_vat_tu = l.ma_vat_tu AND l.so_luong_con > 0
            WHERE v.nhom_vat_tu ILIKE '%Tiêu Hao%'
        `;
        const params = [];

        // Lọc theo tình trạng kho (Sử dụng v.so_luong_ton để xét tổng kho)
        if (tinhTrangKho === 'het_hang') {
            query += ` AND v.so_luong_ton = 0`;
        } else if (tinhTrangKho === 'duoi_dinh_muc') {
            query += ` AND v.so_luong_ton > 0 AND v.so_luong_ton <= v.muc_toi_thieu`;
        } else if (tinhTrangKho === 'binh_thuong') {
            query += ` AND v.so_luong_ton > v.muc_toi_thieu`;
        }

        // Lọc theo Nhà cung cấp
        if (ncc) {
            params.push(`%${ncc}%`);
            query += ` AND v.nha_cung_cap ILIKE $${params.length}`;
        }

        // Lọc theo khoảng thời gian Hạn sử dụng
        if (tuNgay) {
            params.push(tuNgay);
            query += ` AND l.han_su_dung >= $${params.length}`;
        }
        if (denNgay) {
            params.push(denNgay);
            query += ` AND l.han_su_dung <= $${params.length}`;
        }

        // Lọc theo Trạng thái hạn sử dụng
        if (trangThai === 'sap_het') {
            query += ` AND l.han_su_dung >= CURRENT_DATE AND l.han_su_dung <= CURRENT_DATE + INTERVAL '30 days'`;
        } else if (trangThai === 'het_han') {
            query += ` AND l.han_su_dung < CURRENT_DATE`;
        } else if (trangThai === 'an_toan') {
            query += ` AND l.han_su_dung > CURRENT_DATE + INTERVAL '30 days'`;
        }

        // Sắp xếp ưu tiên: Các lô hết hạn hoặc cận date (FEFO) sẽ lên đầu
        query += ` ORDER BY l.han_su_dung ASC NULLS LAST`;

        const result = await pool.query(query, params);
        res.status(200).json(result.rows);
    } catch (err) {
        console.error("Lỗi API Danh sách tiêu hao:", err.message);
        res.status(500).json({ error: "Lỗi hệ thống khi lấy danh sách." });
    }
});

// ==========================================================
// 2. API: XEM CHI TIẾT 1 VẬT TƯ (Dựa vào ID)
// ==========================================================
router.get('/chi-tiet/:id', async (req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM public.vat_tu WHERE id = $1`, [req.params.id]);
        res.status(200).json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: "Lỗi chi tiết." }); }
});

// ==========================================================
// 3. API: SỬA/CẬP NHẬT VẬT TƯ (Dựa vào ID)
// ==========================================================
router.put('/sua/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { ten_vat_tu, nhom_vat_tu, don_vi_tinh, hang_san_xuat, gia_nhap, so_luong_ton, muc_toi_thieu, ma_kho, nha_cung_cap, ma_rfid_chip } = req.body;
        const query = `
            UPDATE public.vat_tu 
            SET ten_vat_tu = $1, nhom_vat_tu = $2, don_vi_tinh = $3, hang_san_xuat = $4, gia_nhap = $5, 
                so_luong_ton = $6, muc_toi_thieu = $7, ma_kho = $8, nha_cung_cap = $9, ma_rfid_chip = $10
            WHERE id = $11 RETURNING *;
        `;
        const result = await pool.query(query, [ten_vat_tu, nhom_vat_tu, don_vi_tinh, hang_san_xuat, gia_nhap, so_luong_ton, muc_toi_thieu, ma_kho, nha_cung_cap, ma_rfid_chip, id]);
        res.status(200).json({ message: "Cập nhật thành công!", data: result.rows[0] });
    } catch (err) { res.status(500).json({ error: "Lỗi cập nhật." }); }
});

// ==========================================================
// 4. API: XÓA VẬT TƯ (Dựa vào ID)
// ==========================================================
router.delete('/xoa/:id', async (req, res) => {
    try {
        await pool.query(`DELETE FROM public.vat_tu WHERE id = $1`, [req.params.id]);
        res.status(200).json({ message: "Đã xóa thành công." });
    } catch (err) { res.status(500).json({ error: "Lỗi xóa." }); }
});

// ==========================================================
// THỐNG KÊ KPI (Chuẩn xác theo Lô)
// ==========================================================
router.get('/thong-ke/kpi-tieu-hao', async (req, res) => {
    try {
        const sql = `
            SELECT 
                (SELECT COUNT(id) FROM public.vat_tu WHERE nhom_vat_tu ILIKE '%Tiêu Hao%') as tong_vattu,
                (SELECT COUNT(id) FROM public.vat_tu WHERE nhom_vat_tu ILIKE '%Tiêu Hao%' AND so_luong_ton <= muc_toi_thieu) as ton_kho_thap,
                (SELECT COUNT(l.id) FROM public.lo_vat_tu l JOIN public.vat_tu v ON l.ma_vat_tu = v.ma_vat_tu WHERE v.nhom_vat_tu ILIKE '%Tiêu Hao%' AND l.han_su_dung < CURRENT_DATE AND l.so_luong_con > 0) as da_het_han,
                (SELECT COUNT(l.id) FROM public.lo_vat_tu l JOIN public.vat_tu v ON l.ma_vat_tu = v.ma_vat_tu WHERE v.nhom_vat_tu ILIKE '%Tiêu Hao%' AND l.han_su_dung >= CURRENT_DATE AND l.han_su_dung <= CURRENT_DATE + INTERVAL '30 days' AND l.so_luong_con > 0) as sap_het_han,
                (SELECT COUNT(l.id) FROM public.lo_vat_tu l JOIN public.vat_tu v ON l.ma_vat_tu = v.ma_vat_tu WHERE v.nhom_vat_tu ILIKE '%Tiêu Hao%') as lo_kiem_soat
        `;
        const result = await pool.query(sql);
        res.status(200).json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: "Lỗi KPI tiêu hao" }); }
});

// API lấy dữ liệu gợi ý cho các bộ lọc
router.get('/goi-y/:truong', async (req, res) => {
    const { truong } = req.params;
    let column = '';
    switch(truong) {
        case 'kho': column = 'ma_kho'; break;
        case 'ncc': column = 'nha_cung_cap'; break;
        default: return res.status(400).json({ error: "Trường không hợp lệ" });
    }
    try {
        const result = await pool.query(`SELECT DISTINCT ${column} FROM public.vat_tu WHERE ${column} IS NOT NULL AND ${column} != '' ORDER BY ${column} ASC`);
        res.json(result.rows.map(row => row[column]));
    } catch (err) { res.status(500).json({ error: "Lỗi gọi ý" }); }
});

module.exports = router;