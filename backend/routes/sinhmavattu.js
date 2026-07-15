const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// API 1: Lấy danh sách kết hợp cả Thiết Bị và Vật Tư để in tem mã vạch / RFID
router.get('/danh-sach-in-tem', async (req, res) => {
    try {
        const query = `
            SELECT 
                t.ma_thiet_bi AS ma_tai_san, 
                t.ten_thiet_bi AS ten_tai_san, 
                'Thiết bị y tế' AS phan_loai,
                k.ten_khoa AS vi_tri,
                COALESCE(t.ma_rfid_chip, t.ma_vach, t.the_tai_san, t.ma_thiet_bi, '') AS ma_rfid 
            FROM public.thiet_bi t
            LEFT JOIN public.khoa_phong k ON lower(trim(t.ma_khoa)) = lower(trim(k.ma_khoa))
            
            UNION ALL
            
            SELECT 
                v.ma_vat_tu AS ma_tai_san, 
                v.ten_vat_tu AS ten_tai_san, 
                'Vật tư y tế' AS phan_loai,
                v.ma_kho AS vi_tri,
                COALESCE(v.ma_rfid_chip, v.ma_vat_tu, '') AS ma_rfid
            FROM public.vat_tu v
            
            ORDER BY phan_loai ASC, ma_tai_san ASC
        `;

        const result = await pool.query(query);
        res.status(200).json(result.rows);
    } catch (err) {
        console.error("Lỗi tải danh sách in tem:", err.message);
        res.status(500).json({ error: "Lỗi hệ thống khi tải danh sách sinh mã" });
    }
});

// API 2: Lấy danh sách các thiết bị / vật tư CHƯA ĐƯỢC CẤP MÃ TEM NHÃN
router.get('/cho-sinh-ma', async (req, res) => {
    try {
        const query = `
            SELECT 'thiet_bi' AS loai_bang, id, ma_thiet_bi AS ma_goc, ten_thiet_bi AS ten_tai_san, 'TBYT' as nhom
            FROM public.thiet_bi 
            WHERE ma_rfid_chip IS NULL OR TRIM(ma_rfid_chip) = '' OR TRIM(ma_rfid_chip) = '---'
            
            UNION ALL
            
            SELECT 'vat_tu' AS loai_bang, id, ma_vat_tu AS ma_goc, ten_vat_tu AS ten_tai_san, 'VTYT' as nhom
            FROM public.vat_tu 
            WHERE ma_rfid_chip IS NULL OR TRIM(ma_rfid_chip) = '' OR TRIM(ma_rfid_chip) = '---'
            
            ORDER BY loai_bang DESC, id ASC
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        console.error("Lỗi lấy danh sách chờ sinh mã:", err.message);
        res.status(500).json({ error: "Lỗi máy chủ" });
    }
});

// API 3: Sinh thử nghiệm mã định danh mới (Preview Map theo chuẩn định dạng mã TB-xxxxxx và VT-xxxx)
router.get('/preview', async (req, res) => {
    try {
        const prefix = (req.query.prefix || 'BVHB').trim().toUpperCase();

        const unassignedRes = await pool.query(`
            SELECT 'thiet_bi' AS loai_bang, id, ma_thiet_bi AS ma_goc, ten_thiet_bi AS ten_tai_san
            FROM public.thiet_bi 
            WHERE ma_rfid_chip IS NULL OR TRIM(ma_rfid_chip) = '' OR TRIM(ma_rfid_chip) = '---'
            
            UNION ALL
            
            SELECT 'vat_tu' AS loai_bang, id, ma_vat_tu AS ma_goc, ten_vat_tu AS ten_tai_san
            FROM public.vat_tu 
            WHERE ma_rfid_chip IS NULL OR TRIM(ma_rfid_chip) = '' OR TRIM(ma_rfid_chip) = '---'
            
            ORDER BY loai_bang DESC, id ASC
        `);

        const maxTbRes = await pool.query(`
            SELECT MAX(CAST(SUBSTRING(ma_thiet_bi FROM '[0-9]+$') AS INTEGER)) as max_val 
            FROM public.thiet_bi 
            WHERE ma_thiet_bi LIKE 'TB-%'
        `);
        const maxVtRes = await pool.query(`
            SELECT MAX(CAST(SUBSTRING(ma_vat_tu FROM '[0-9]+$') AS INTEGER)) as max_val 
            FROM public.vat_tu 
            WHERE ma_vat_tu LIKE 'VT-%'
        `);

        let currentTbSeq = maxTbRes.rows[0].max_val || 1847;
        let currentVtSeq = maxVtRes.rows[0].max_val || 100;

        const resultMap = {};
        for (const item of unassignedRes.rows) {
            const key = `${item.loai_bang}_${item.id}`;
            if (item.loai_bang === 'thiet_bi') {
                currentTbSeq++;
                // Mã thiết bị y tế chuẩn định dạng TB-xxxxxx (6 chữ số)
                resultMap[key] = `TB-${String(currentTbSeq).padStart(6, '0')}`;
            } else {
                currentVtSeq++;
                // Mã vật tư y tế chuẩn định dạng VT-xxxx (4 chữ số)
                resultMap[key] = `VT-${String(currentVtSeq).padStart(4, '0')}`;
            }
        }

        res.json(resultMap);
    } catch (err) {
        console.error("Lỗi preview sinh mã:", err.message);
        res.status(500).json({ error: "Lỗi tạo preview sinh mã" });
    }
});

// API 4: Lưu hàng loạt mã định danh mới vào Database
router.post('/luu-ma-hang-loat', async (req, res) => {
    const client = await pool.connect();
    try {
        const rawBody = req.body;
        const danhSachLuu = Array.isArray(rawBody) ? rawBody : (rawBody && Array.isArray(rawBody.items) ? rawBody.items : []);
        
        if (!danhSachLuu || danhSachLuu.length === 0) return res.status(400).json({ error: "Không có dữ liệu để lưu" });

        await client.query('BEGIN');

        for (const item of danhSachLuu) {
            if (item.loai_bang === 'thiet_bi') {
                await client.query(`
                    UPDATE public.thiet_bi 
                    SET ma_rfid_chip = $1, ma_vach = $1, the_tai_san = $1 
                    WHERE id = $2
                `, [item.ma_moi, item.id]);
            } else if (item.loai_bang === 'vat_tu') {
                await client.query(`
                    UPDATE public.vat_tu 
                    SET ma_rfid_chip = $1 
                    WHERE id = $2
                `, [item.ma_moi, item.id]);
            }
        }

        await client.query('COMMIT');
        res.json({ message: `Đã cấp mã định danh thành công cho ${danhSachLuu.length} tài sản!` });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Lỗi lưu mã hàng loạt:", err.message);
        res.status(500).json({ error: "Gặp sự cố khi ghi dữ liệu: " + err.message });
    } finally {
        client.release();
    }
});

module.exports = router;