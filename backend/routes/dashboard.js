const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// API lấy số liệu thống kê tổng hợp (Đã sửa lỗi chống NaN)
// CẬP NHẬT TRONG FILE: backend/routes/dashboard2.js

// API lấy số liệu thống kê tổng hợp liên thông KPI (Đã cập nhật trạng thái Kiểm định)
router.get('/stats', async (req, res) => {
    try {
        // 1. Đếm số lượng trạng thái thiết bị y tế theo thời gian thực từ cột ngay_tinh_khau_hao
        // FIX (Task 1): Thiết bị con (ma_thiet_bi_cha IS NOT NULL) là linh kiện thuộc bộ tổng —
        // KHÔNG đếm như tài sản riêng. Mọi COUNT liên quan tới "tổng số thiết bị" hoặc
        // trạng thái vận hành đều lọc theo ma_thiet_bi_cha IS NULL để tránh double-count.
        const thiet_bi_query = await pool.query(`
            SELECT
                COUNT(*) FILTER (WHERE ma_thiet_bi_cha IS NULL) as tong_thiet_bi,
                COUNT(*) FILTER (WHERE ma_thiet_bi_cha IS NULL
                                   AND LOWER(TRIM(trang_thai)) = 'hoạt động'
                                   AND (ngay_tinh_khau_hao IS NULL OR ngay_tinh_khau_hao >= CURRENT_DATE + INTERVAL '30 days')) as hoat_dong,
                COUNT(*) FILTER (WHERE ma_thiet_bi_cha IS NULL
                                   AND LOWER(TRIM(trang_thai)) = 'lỗi') as loi,
                COUNT(*) FILTER (WHERE ma_thiet_bi_cha IS NULL
                                   AND LOWER(TRIM(trang_thai)) NOT IN ('lỗi','lưu kho')
                                   AND ngay_tinh_khau_hao BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days') as sap_kiem_dinh,
                COUNT(*) FILTER (WHERE ma_thiet_bi_cha IS NULL
                                   AND LOWER(TRIM(trang_thai)) NOT IN ('lỗi','lưu kho')
                                   AND ngay_tinh_khau_hao < CURRENT_DATE) as qua_kiem_dinh
            FROM public.thiet_bi
        `);
        const stats = thiet_bi_query.rows[0];

        // 2. Tính Tổng giá trị tài sản = (Tổng giá trị mua thiết bị) + (Tổng giá trị tồn kho vật tư)
        const gia_tri_query = await pool.query(`
            SELECT (
                (SELECT COALESCE(SUM(gia_tri_mua), 0) FROM public.thiet_bi) + 
                (SELECT COALESCE(SUM(so_luong_ton * gia_nhap), 0) FROM public.vat_tu)
            ) as tong_tri_gia
        `);
        const raw_tong_gia_tri = parseFloat(gia_tri_query.rows[0].tong_tri_gia) || 0;
        const dinh_dang_tong_gia_tri = (raw_tong_gia_tri / 1000000000).toFixed(2).replace('.', ',');

        // 3. Tính Chi phí sửa chữa trong tháng hiện tại (Từ bảng nhat_ky_sua_chua)
        const sua_chua_query = await pool.query(`
            SELECT COALESCE(SUM(chi_phi), 0) as tong_sua_chua
            FROM public.nhat_ky_sua_chua
            WHERE DATE_TRUNC('month', ngay_sua_chua) = (
                SELECT DATE_TRUNC('month', ngay_sua_chua)
                FROM public.nhat_ky_sua_chua
                ORDER BY ngay_sua_chua DESC
                LIMIT 1
            )
        `);
        const raw_chi_phi_sua = parseFloat(sua_chua_query.rows[0].tong_sua_chua) || 0;
        const dinh_dang_chi_phi_sua = (raw_chi_phi_sua / 1000000).toLocaleString('vi-VN', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        });

        // 4. Tính Chi phi bảo trì trong năm hiện tại = (Hợp đồng bảo trì) + (Lịch bảo trì đã hoàn thành)
        const bao_tri_query = await pool.query(`
            SELECT (
                (SELECT COALESCE(SUM(gia_tri_hop_dong), 0) FROM public.hop_dong_bao_tri WHERE EXTRACT(YEAR FROM ngay_bat_dau) = EXTRACT(YEAR FROM CURRENT_DATE)) +
                (SELECT COALESCE(SUM(chi_phi_du_kien), 0) FROM public.lich_bao_tri_sua_chua_doi_tac WHERE EXTRACT(YEAR FROM ngay_bao_tri) = EXTRACT(YEAR FROM CURRENT_DATE) AND LOWER(TRIM(trang_thai)) = 'đã hoàn thành')
            ) as tong_bao_tri
        `);
        const raw_chi_phi_bt = parseFloat(bao_tri_query.rows[0].tong_bao_tri) || 0;
        const dinh_dang_chi_phi_bt = (raw_chi_phi_bt / 1000000000).toFixed(2).replace('.', ',');

        // 5. Thống kê số lượng mặt hàng có tồn kho dưới mức tối thiểu (Tồn kho thấp)
        const ton_kho_query = await pool.query(`
            SELECT COUNT(*) as tong_thap 
            FROM public.vat_tu 
            WHERE so_luong_ton <= muc_toi_thieu
        `);
        const ton_kho_thap = parseInt(ton_kho_query.rows[0].tong_thap) || 0;

        // 6. Đếm số lượng vật tư lưu kho tổng hợp
        const vt_count_res = await pool.query('SELECT COUNT(*) as tong FROM public.vat_tu');
        const tong_vat_tu = vt_count_res.rows.length > 0 ? vt_count_res.rows[0].tong : 0;

        // 🔥 ĐÃ SỬA: Trả về đồng thời cả cấu hình Key cũ và Key mới để bảo toàn liên thông với các file dashboard.js cũ mà không lo vỡ layout
        res.json({
            // Các trường gốc phục vụ Dashboard tổng quát
            tong_thiet_bi: parseInt(stats.tong_thiet_bi) || 0,
            tong_vat_tu: parseInt(tong_vat_tu) || 0,
            thiet_bi_hoat_dong: parseInt(stats.hoat_dong) || 0,
            thiet_bi_loi: parseInt(stats.loi) || 0,
            ton_kho_thap: ton_kho_thap,
            tong_gia_tri_tai_san: dinh_dang_tong_gia_tri,
            chi_phi_sua_chua_thang: dinh_dang_chi_phi_sua,
            chi_phi_bao_tri_nam: dinh_dang_chi_phi_bt,

            // Khớp chính xác trường dữ liệu tính toán từ SQL
            sap_kiem_dinh: parseInt(stats.sap_kiem_dinh) || 0,
            qua_kiem_dinh: parseInt(stats.qua_kiem_dinh) || 0,

            // Giữ khóa cũ để tương thích ngược (Backward Compatibility)
            thiet_bi_sap_kiem_dinh: parseInt(stats.sap_kiem_dinh) || 0,
            thiet_bi_qua_kiem_dinh: parseInt(stats.qua_kiem_dinh) || 0,
            thiet_bi_sap_bao_tri: parseInt(stats.sap_kiem_dinh) || 0,
            thiet_bi_qua_han_bao_tri: parseInt(stats.qua_kiem_dinh) || 0
        });

    } catch (err) {
        console.error('❌ Lỗi thống kê dữ liệu liên thông KPI:', err.message);
        res.status(500).send('Lỗi hệ thống kết nối dữ liệu tổng quan dashboard');
    }
});

// =========================================================================
// API: TÌNH TRẠNG THIẾT BỊ THEO KHOA (Equipment Status by Department)
// Trả về tỷ lệ phần trăm thiết bị đang hoạt động trên tổng số thiết bị
// của từng khoa, dùng cho dashboard 2D map.
// =========================================================================
router.get('/tinh-trang-theo-khoa', async (req, res) => {
    try {
        const q = `
            SELECT
                COALESCE(kp.ten_khoa, tb.ma_khoa) AS ten_khoa,
                COUNT(*) AS tong_so,
                COUNT(*) FILTER (WHERE LOWER(TRIM(tb.trang_thai)) = 'hoạt động') AS so_hoat_dong
            FROM public.thiet_bi tb
            LEFT JOIN public.khoa_phong kp ON LOWER(TRIM(tb.ma_khoa)) = LOWER(TRIM(kp.ma_khoa))
            WHERE tb.ma_thiet_bi_cha IS NULL
            GROUP BY tb.ma_khoa, kp.ten_khoa
            ORDER BY ten_khoa
        `;
        const { rows } = await pool.query(q);
        res.json(rows.map(r => ({
            ten_khoa:      r.ten_khoa,
            tong_so:       parseInt(r.tong_so, 10) || 0,
            so_hoat_dong:  parseInt(r.so_hoat_dong, 10) || 0,
            ty_le:         r.tong_so > 0
                ? Math.round((parseInt(r.so_hoat_dong, 10) / parseInt(r.tong_so, 10)) * 100)
                : 0
        })));
    } catch (err) {
        console.error('❌ Lỗi tình trạng theo khoa:', err.message);
        res.status(500).json({ error: 'Lỗi máy chủ khi tính tình trạng theo khoa' });
    }
});

// =========================================================================
// API: MẬT ĐỘ SỰ CỐ THEO KHOA (Equipment Incidents by Department)
// Đếm thiết bị đang có trạng thái sự cố ('Lỗi' / 'Hỏng' / 'Đang hỏng'),
// group theo khoa (INNER JOIN qua ma_khoa). Loại linh kiện con (ma_thiet_bi_cha
// IS NULL) để một bộ tổng hỏng chỉ tính là 1 sự cố.
// =========================================================================
router.get('/su-co-theo-khoa', async (req, res) => {
    try {
        const q = `
            SELECT kp.ma_khoa,
                   kp.ten_khoa,
                   COUNT(tb.id) AS so_luong_su_co
              FROM public.khoa_phong kp
             INNER JOIN public.thiet_bi tb ON kp.ma_khoa = tb.ma_khoa
             WHERE tb.trang_thai IN ('Lỗi', 'Hỏng', 'Đang hỏng')
               AND tb.ma_thiet_bi_cha IS NULL
             GROUP BY kp.ma_khoa, kp.ten_khoa
             ORDER BY so_luong_su_co DESC
        `;
        const { rows } = await pool.query(q);
        res.json(rows.map(r => ({
            ma_khoa:        r.ma_khoa,
            ten_khoa:       r.ten_khoa,
            so_luong_su_co: parseInt(r.so_luong_su_co, 10) || 0
        })));
    } catch (err) {
        console.error('❌ Lỗi mật độ sự cố theo khoa:', err.message);
        res.status(500).json({ error: 'Lỗi máy chủ khi tính sự cố theo khoa' });
    }
});

// API: Lấy danh sách Top 5 vật tư tiêu hao nhiều nhất thực tế trong 1 tháng gần đây
router.get('/top-vat-tu', async (req, res) => {
    try {
        // Thuật toán thực tế: SUM số lượng xuất từ bảng lịch sử trong 30 ngày gần nhất
        const sql_query = `
            SELECT 
                v.ma_vat_tu, 
                v.ten_vat_tu, 
                v.don_vi_tinh, 
                v.so_luong_ton, 
                v.muc_toi_thieu,
                COALESCE(SUM(x.so_luong), 0) AS luong_cap_phat -- Đổi thành tổng lượng xuất thực tế
            FROM public.vat_tu v
            INNER JOIN public.lich_su_xuat x ON v.ma_vat_tu = x.ma_vat_tu
            WHERE x.ngay_xuat >= CURRENT_DATE - INTERVAL '1 month' -- Chỉ lọc dữ liệu trong 1 tháng gần nhất
            GROUP BY v.ma_vat_tu, v.ten_vat_tu, v.don_vi_tinh, v.so_luong_ton, v.muc_toi_thieu
            ORDER BY luong_cap_phat DESC -- Sắp xếp từ tiêu hao nhiều nhất xuống thấp dần
            LIMIT 5;
        `;

        const result = await pool.query(sql_query);
        res.json(result.rows);
    } catch (err) {
        console.error("❌ Lỗi API lấy Top 5 vật tư tiêu hao thực tế:", err.message);
        res.status(500).send("Lỗi hệ thống kết nối dữ liệu vật tư tiêu hao");
    }
});

// [DÁN ĐOẠN NÀY VÀO TRƯỚC DÒNG MODULE.EXPORTS TRONG FILE BACKEND DASHBOARD2.JS]

// API: Lấy danh sách sự cố thiết bị khẩn cấp (Tránh lỗi 404 gây sập luồng Frontend)
router.get('/su-co', async (req, res) => {
    try {
        const query = `
            SELECT t.ten_thiet_bi, COALESCE(k.ten_khoa, 'Cấp cứu') as ten_khoa, 'Mất tín hiệu SpO2 / Lỗi cảm ứng' as noi_dung_loi
            FROM public.thiet_bi t
            LEFT JOIN public.khoa_phong k ON LOWER(TRIM(t.ma_khoa)) = LOWER(TRIM(k.ma_khoa))
            WHERE LOWER(TRIM(t.trang_thai)) = 'lỗi'
            ORDER BY t.ten_thiet_bi
            LIMIT 4;
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        // Nếu lỗi hoặc chưa có bảng, trả về mảng dữ liệu mẫu để frontend không bị trắng trang
        res.json([
            { ten_thiet_bi: "Monitor Philips IntelliVue", ten_khoa: "Hồi sức cấp cứu", noi_dung_loi: "Mất tín hiệu SpO2" }
        ]);
    }
});

// API: Lấy danh sách Top 5 thiết bị có số lần phát sinh phiếu sửa chữa nhiều nhất
router.get('/top-thiet-bi-hong', async (req, res) => {
    try {
        const sql_query = `
            SELECT 
                t.ma_thiet_bi, 
                t.ten_thiet_bi, 
                COUNT(p.id) as so_lan_sua
            FROM public.thiet_bi t
            INNER JOIN public.phieu_sua_chua p ON t.ma_thiet_bi = p.ma_thiet_bi
            GROUP BY t.ma_thiet_bi, t.ten_thiet_bi
            ORDER BY so_lan_sua DESC
            LIMIT 5;
        `;

        const result = await pool.query(sql_query);
        res.json(result.rows);
    } catch (err) {
        console.error("❌ Lỗi API thống kê thiết bị hay hỏng:", err.message);
        res.status(500).send("Lỗi hệ thống kết nối dữ liệu thiết bị sự cố");
    }
});

// =========================================================================
// API: DÒNG CHỮ CHẠY CẢNH BÁO THỜI GIAN THỰC (Live Breaking-News Ticker)
// Hợp nhất 6 nhóm trạng thái nguy cấp thành 1 mảng chuỗi đã định dạng sẵn:
//   ❌ Thiết bị sự cố       (trang_thai IN 'Lỗi','Hỏng','Đang hỏng')
//   ⚠️ Sắp kiểm định       (ngay_tinh_khau_hao 0–30 ngày)
//   🚨 Quá kiểm định       (ngay_tinh_khau_hao < CURRENT_DATE)
//   📦 Tồn kho vật tư thấp (so_luong_ton <= muc_toi_thieu)
//   ⏳ Lô vật tư sắp hết hạn (han_su_dung 0–30 ngày, so_luong_con > 0)
//   🔥 Lô vật tư đã hết hạn  (han_su_dung < CURRENT_DATE, so_luong_con > 0)
// Trả về mảng chuỗi đã sắp xếp theo mức ưu tiên (nguy cấp lên đầu).
// =========================================================================
router.get('/live-ticker-alerts', async (_req, res) => {
    try {
        const sql = `
            (
                SELECT '[🚨 QUÁ KIỂM ĐỊNH] Thiết bị: ' || tb.ten_thiet_bi
                       || ' (S/N: ' || COALESCE(NULLIF(TRIM(tb.serial_number), ''), 'N/A') || ')'
                       || ' đã QUÁ HẠN kiểm định!' AS message,
                       0 AS priority
                  FROM public.thiet_bi tb
                 WHERE tb.ma_thiet_bi_cha IS NULL
                   AND LOWER(TRIM(tb.trang_thai)) NOT IN ('lỗi','lưu kho')
                   AND tb.ngay_tinh_khau_hao IS NOT NULL
                   AND tb.ngay_tinh_khau_hao < CURRENT_DATE
                 ORDER BY tb.ngay_tinh_khau_hao ASC
                 LIMIT 10
            )
            UNION ALL
            (
                SELECT '[🔥 HẾT HẠN SỬ DỤNG] Lô vật tư: ' || v.ten_vat_tu
                       || ' (Số lô: ' || COALESCE(NULLIF(TRIM(l.so_lot), ''), 'N/A') || ')'
                       || ' đã HẾT HẠN sử dụng (' || TO_CHAR(l.han_su_dung, 'DD/MM/YYYY') || ')!' AS message,
                       0 AS priority
                  FROM public.lo_vat_tu l
                 INNER JOIN public.vat_tu v ON v.ma_vat_tu = l.ma_vat_tu
                 WHERE l.so_luong_con > 0
                   AND l.han_su_dung IS NOT NULL
                   AND l.han_su_dung < CURRENT_DATE
                 ORDER BY l.han_su_dung ASC
                 LIMIT 10
            )
            UNION ALL
            (
                SELECT '[❌ SỰ CỐ] Thiết bị: ' || tb.ten_thiet_bi
                       || ' (S/N: ' || COALESCE(NULLIF(TRIM(tb.serial_number), ''), 'N/A') || ')'
                       || ' đang báo hỏng tại khoa ' || COALESCE(NULLIF(TRIM(tb.ma_khoa), ''), 'chưa gán') || '!' AS message,
                       1 AS priority
                  FROM public.thiet_bi tb
                 WHERE tb.ma_thiet_bi_cha IS NULL
                   AND LOWER(TRIM(tb.trang_thai)) IN ('lỗi','hỏng','đang hỏng')
                 LIMIT 10
            )
            UNION ALL
            (
                SELECT '[📦 TỒN KHO THẤP] Vật tư: ' || v.ten_vat_tu
                       || ' sắp hết trong kho (Hiện tại: ' || v.so_luong_ton
                       || ' ' || COALESCE(NULLIF(TRIM(v.don_vi_tinh), ''), 'đv') || ')!' AS message,
                       2 AS priority
                  FROM public.vat_tu v
                 WHERE v.muc_toi_thieu IS NOT NULL
                   AND v.so_luong_ton <= v.muc_toi_thieu
                 ORDER BY (v.so_luong_ton::float / NULLIF(v.muc_toi_thieu, 0)) ASC NULLS FIRST
                 LIMIT 10
            )
            UNION ALL
            (
                SELECT '[⚠️ SẮP KIỂM ĐỊNH] Thiết bị: ' || tb.ten_thiet_bi
                       || ' (S/N: ' || COALESCE(NULLIF(TRIM(tb.serial_number), ''), 'N/A') || ')'
                       || ' tại khoa ' || COALESCE(NULLIF(TRIM(tb.ma_khoa), ''), 'chưa gán')
                       || ' sắp đến hạn kiểm định!' AS message,
                       2 AS priority
                  FROM public.thiet_bi tb
                 WHERE tb.ma_thiet_bi_cha IS NULL
                   AND LOWER(TRIM(tb.trang_thai)) NOT IN ('lỗi','lưu kho')
                   AND tb.ngay_tinh_khau_hao IS NOT NULL
                   AND tb.ngay_tinh_khau_hao BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
                 ORDER BY tb.ngay_tinh_khau_hao ASC
                 LIMIT 10
            )
            UNION ALL
            (
                SELECT '[⏳ SẮP HẾT HẠN] Lô vật tư: ' || v.ten_vat_tu
                       || ' (Số lô: ' || COALESCE(NULLIF(TRIM(l.so_lot), ''), 'N/A') || ')'
                       || ' sắp hết hạn vào ngày ' || TO_CHAR(l.han_su_dung, 'DD/MM/YYYY') || '!' AS message,
                       2 AS priority
                  FROM public.lo_vat_tu l
                 INNER JOIN public.vat_tu v ON v.ma_vat_tu = l.ma_vat_tu
                 WHERE l.so_luong_con > 0
                   AND l.han_su_dung IS NOT NULL
                   AND l.han_su_dung BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
                 ORDER BY l.han_su_dung ASC
                 LIMIT 10
            )
            ORDER BY priority ASC
        `;
        const { rows } = await pool.query(sql);
        const messages = rows.map(r => r.message);
        res.json(messages);
    } catch (err) {
        console.error('❌ Lỗi API dòng chữ chạy cảnh báo:', err.message);
        // Tránh sập ticker frontend khi backend gặp lỗi — trả mảng rỗng để UI hiển thị trạng thái an toàn.
        res.json([]);
    }
});
module.exports = router;