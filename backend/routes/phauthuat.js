const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// =========================================================================
// 🗂️ PHÂN HỆ QUẢN LÝ CA PHẪU THUẬT & ĐỒNG BỘ CẤU HÌNH THIẾT BỊ VẬT TƯ (CSDL)
// =========================================================================

// Khởi tạo tự động các bảng quản lý ca phẫu thuật trong PostgreSQL
async function initPhauThuatTables() {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS public.danh_muc_phau_thuat (
                ma_pt VARCHAR(50) PRIMARY KEY,
                ten_pt VARCHAR(255) NOT NULL,
                chuyen_khoa VARCHAR(150),
                mo_ta TEXT
            );
            CREATE TABLE IF NOT EXISTS public.phau_thuat_thiet_bi (
                id SERIAL PRIMARY KEY,
                ma_pt VARCHAR(50) NOT NULL,
                ma_thiet_bi VARCHAR(255) NOT NULL,
                CONSTRAINT unique_pt_tb UNIQUE (ma_pt, ma_thiet_bi)
            );
            CREATE TABLE IF NOT EXISTS public.phau_thuat_vat_tu (
                id SERIAL PRIMARY KEY,
                ma_pt VARCHAR(50) NOT NULL,
                ma_vat_tu VARCHAR(50) NOT NULL,
                so_luong_yeu_cau INT DEFAULT 1,
                CONSTRAINT unique_pt_vt UNIQUE (ma_pt, ma_vat_tu)
            );
            CREATE TABLE IF NOT EXISTS public.lich_phau_thuat (
                id SERIAL PRIMARY KEY,
                ten_ca_mo VARCHAR(255) NOT NULL,
                ma_pt VARCHAR(50) NOT NULL REFERENCES public.danh_muc_phau_thuat(ma_pt) ON DELETE CASCADE,
                thoi_gian_bat_dau TIMESTAMP NOT NULL,
                thoi_gian_ket_thuc TIMESTAMP NOT NULL,
                trang_thai VARCHAR(50) DEFAULT 'Chờ thực hiện'
            );
            CREATE TABLE IF NOT EXISTS public.lich_phau_thuat_thiet_bi (
                id SERIAL PRIMARY KEY,
                lich_id INT REFERENCES public.lich_phau_thuat(id) ON DELETE CASCADE,
                ma_thiet_bi VARCHAR(255) NOT NULL,
                CONSTRAINT unique_lich_tb UNIQUE (lich_id, ma_thiet_bi)
            );
        `);

        // Đảm bảo các danh mục phẫu thuật tiêu chuẩn luôn có sẵn trong CSDL
        const defaultPtList = [
            ['PT-001', 'Phẫu thuật Mổ nội soi ruột thừa', 'Khoa Ngoại Tổng hợp', 'Phẫu thuật nội soi bóc tách và cắt bỏ ruột thừa viêm cấp tính'],
            ['PT-002', 'Phẫu thuật Thay khớp háng nhân tạo', 'Khoa Chấn thương Chỉnh hình', 'Phẫu thuật thay thế toàn bộ hoặc một phần khớp háng tổn thương'],
            ['PT-003', 'Phẫu thuật Mổ bắt con (Sản khoa)', 'Khoa Phụ Sản', 'Phẫu thuật mổ lấy thai nhi trong các trường hợp chỉ định sản khoa'],
            ['PT-004', 'Phẫu thuật Tán sỏi thận qua da (Laser)', 'Khoa Thận - Tiết niệu', 'Can thiệp tán sỏi công nghệ cao sử dụng năng lượng Laser'],
            ['PT-005', 'Phẫu thuật Phaco điều trị đục thủy tinh thể', 'Khoa Mắt', 'Tán nhỏ và hút nhân thủy tinh thể đục bằng sóng siêu âm Phaco']
        ];
        for (const item of defaultPtList) {
            await pool.query(
                `INSERT INTO public.danh_muc_phau_thuat (ma_pt, ten_pt, chuyen_khoa, mo_ta) VALUES ($1, $2, $3, $4) ON CONFLICT (ma_pt) DO NOTHING`,
                item
            );
        }
    } catch (e) {
        console.warn("Cảnh báo khởi tạo bảng phẫu thuật:", e.message);
    }
}
initPhauThuatTables();

// 1. Lấy danh sách toàn bộ các loại ca phẫu thuật từ bảng public.danh_muc_phau_thuat
router.get('/danh-sach', async (req, res) => {
    try {
        const result = await pool.query(`SELECT ma_pt, ten_pt, chuyen_khoa, mo_ta FROM public.danh_muc_phau_thuat ORDER BY ma_pt ASC`);
        res.json(result.rows);
    } catch (err) {
        res.status(500).send("Lỗi tải danh mục phẫu thuật từ CSDL: " + err.message);
    }
});

// 2. Thêm một tên ca phẫu thuật mới vào CSDL
router.post('/them-loai-phau-thuat', async (req, res) => {
    try {
        const { ma_pt, ten_pt, chuyen_khoa, mo_ta } = req.body;
        if (!ma_pt || !ten_pt) return res.status(400).send("Thiếu mã hoặc tên ca phẫu thuật.");

        await pool.query(`
            INSERT INTO public.danh_muc_phau_thuat (ma_pt, ten_pt, chuyen_khoa, mo_ta)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (ma_pt) DO UPDATE SET 
                ten_pt = EXCLUDED.ten_pt,
                chuyen_khoa = EXCLUDED.chuyen_khoa,
                mo_ta = EXCLUDED.mo_ta
        `, [ma_pt.trim(), ten_pt.trim(), chuyen_khoa ? chuyen_khoa.trim() : 'Khoa Ngoại', mo_ta ? mo_ta.trim() : '']);

        res.status(200).send("Đã lưu tên ca phẫu thuật mới vào CSDL.");
    } catch (err) {
        res.status(500).send("Lỗi thêm loại phẫu thuật: " + err.message);
    }
});

// Helper tự động khởi tạo dữ liệu mẫu cho ca mổ nếu trong CSDL chưa có cấu hình
async function autoSeedConfigForPt(ma_pt) {
    const checkTb = await pool.query(`SELECT COUNT(*) FROM public.phau_thuat_thiet_bi WHERE ma_pt = $1`, [ma_pt]);
    if (parseInt(checkTb.rows[0].count) === 0) {
        const allTb = await pool.query(`SELECT ma_thiet_bi FROM public.thiet_bi LIMIT 4`);
        for (const tb of allTb.rows) {
            await pool.query(`INSERT INTO public.phau_thuat_thiet_bi (ma_pt, ma_thiet_bi) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [ma_pt, tb.ma_thiet_bi]);
        }
    }

    const checkVt = await pool.query(`SELECT COUNT(*) FROM public.phau_thuat_vat_tu WHERE ma_pt = $1`, [ma_pt]);
    if (parseInt(checkVt.rows[0].count) === 0) {
        const allVt = await pool.query(`SELECT ma_vat_tu FROM public.vat_tu LIMIT 5`);
        let idx = 1;
        for (const vt of allVt.rows) {
            await pool.query(`INSERT INTO public.phau_thuat_vat_tu (ma_pt, ma_vat_tu, so_luong_yeu_cau) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [ma_pt, vt.ma_vat_tu, idx % 2 === 0 ? 2 : 1]);
            idx++;
        }
    }
}

// 3. Trích xuất chi tiết yêu cầu Thiết bị & Vật tư từ CSDL theo ma_pt
router.get('/chi-tiet/:ma_pt', async (req, res) => {
    try {
        const { ma_pt } = req.params;
        const ptRes = await pool.query(`SELECT ma_pt, ten_pt, chuyen_khoa, mo_ta FROM public.danh_muc_phau_thuat WHERE ma_pt = $1`, [ma_pt]);
        
        if (ptRes.rows.length === 0) {
            return res.status(404).send("Không tìm thấy loại phẫu thuật này trong CSDL.");
        }
        const ptInfo = ptRes.rows[0];

        await autoSeedConfigForPt(ptInfo.ma_pt);

        // A. Trích xuất thiết bị quy định trong CSDL
        const tbQuery = `
            SELECT tb.ma_thiet_bi, tb.ten_thiet_bi, tb.model, tb.serial_number, tb.trang_thai, tb.ma_khoa 
            FROM public.phau_thuat_thiet_bi pttb
            JOIN public.thiet_bi tb ON lower(trim(pttb.ma_thiet_bi)) = lower(trim(tb.ma_thiet_bi))
            WHERE pttb.ma_pt = $1
            ORDER BY pttb.id ASC
        `;
        const thietBiRes = await pool.query(tbQuery, [ptInfo.ma_pt]);

        // B. Trích xuất vật tư tiêu hao quy định trong CSDL
        const vtQuery = `
            SELECT vt.ma_vat_tu, vt.ten_vat_tu, vt.don_vi_tinh, vt.so_luong_ton, ptvt.so_luong_yeu_cau,
                   (SELECT to_char(lsn.han_su_dung, 'DD/MM/YYYY') 
                    FROM public.lich_su_nhap lsn 
                    WHERE lower(trim(lsn.ma_vat_tu)) = lower(trim(vt.ma_vat_tu)) AND lsn.han_su_dung IS NOT NULL 
                    ORDER BY lsn.han_su_dung ASC LIMIT 1) as han_su_dung_lo
            FROM public.phau_thuat_vat_tu ptvt
            JOIN public.vat_tu vt ON lower(trim(ptvt.ma_vat_tu)) = lower(trim(vt.ma_vat_tu))
            WHERE ptvt.ma_pt = $1
            ORDER BY ptvt.id ASC
        `;
        const vatTuRes = await pool.query(vtQuery, [ptInfo.ma_pt]);

        const vatTuCanThiet = vatTuRes.rows.map(item => ({
            ...item,
            trang_thai_kho: item.so_luong_ton >= item.so_luong_yeu_cau ? 'Đủ hàng' : 'Thiếu hàng'
        }));

        res.json({
            phau_thuat: ptInfo,
            danh_sach_thiet_bi: thietBiRes.rows,
            danh_sach_vat_tu: vatTuCanThiet
        });
    } catch (err) {
        res.status(500).send("Lỗi trích xuất chi tiết ca phẫu thuật: " + err.message);
    }
});

// 4. THÊM THIẾT BỊ VÀO CA PHẪU THUẬT (HỖ TRỢ KHỚP MÃ THIẾT BỊ HOẶC SỐ SERI ĐỘC NHẤT)
router.post('/them-thiet-bi', async (req, res) => {
    try {
        const { ma_pt, ma_thiet_bi, serial_number } = req.body;
        const targetSearch = (ma_thiet_bi || serial_number || '').trim();
        if (!ma_pt || !targetSearch) return res.status(400).send("Thiếu thông tin mã ca phẫu thuật hoặc thông tin thiết bị.");

        // Khớp thiết bị trong public.thiet_bi bằng ma_thiet_bi hoặc serial_number
        const tbRes = await pool.query(
            `SELECT ma_thiet_bi FROM public.thiet_bi WHERE lower(trim(ma_thiet_bi)) = lower(trim($1)) OR (serial_number IS NOT NULL AND lower(trim(serial_number)) = lower(trim($1))) LIMIT 1`,
            [targetSearch]
        );

        if (tbRes.rows.length === 0) {
            return res.status(404).send("Không tìm thấy mã hoặc số Seri thiết bị này trong CSDL.");
        }

        const actualMaTb = tbRes.rows[0].ma_thiet_bi;

        await pool.query(
            `INSERT INTO public.phau_thuat_thiet_bi (ma_pt, ma_thiet_bi) VALUES ($1, $2) ON CONFLICT (ma_pt, ma_thiet_bi) DO NOTHING`,
            [ma_pt, actualMaTb]
        );
        res.status(200).send("Đã bổ sung thiết bị y tế vào cấu hình ca phẫu thuật.");
    } catch (err) {
        res.status(500).send("Lỗi thêm thiết bị: " + err.message);
    }
});

// 5. XÓA/GỠ THIẾT BỊ KHỎI CA PHẪU THUẬT (ĐỒNG BỘ CSDL)
router.delete('/xoa-thiet-bi/:ma_pt/:ma_thiet_bi', async (req, res) => {
    try {
        const { ma_pt, ma_thiet_bi } = req.params;
        await pool.query(
            `DELETE FROM public.phau_thuat_thiet_bi WHERE ma_pt = $1 AND lower(trim(ma_thiet_bi)) = lower(trim($2))`,
            [ma_pt, ma_thiet_bi]
        );
        res.status(200).send("Đã gỡ thiết bị khỏi cấu hình ca mổ.");
    } catch (err) {
        res.status(500).send("Lỗi xóa thiết bị: " + err.message);
    }
});

// 6. THÊM/CẬP NHẬT VẬT TƯ VÀO CA PHẪU THUẬT (ĐỒNG BỘ CSDL)
router.post('/them-vat-tu', async (req, res) => {
    try {
        const { ma_pt, ma_vat_tu, so_luong_yeu_cau } = req.body;
        if (!ma_pt || !ma_vat_tu) return res.status(400).send("Thiếu thông tin mã ca phẫu thuật hoặc mã vật tư.");

        const qty = parseInt(so_luong_yeu_cau) || 1;
        await pool.query(`
            INSERT INTO public.phau_thuat_vat_tu (ma_pt, ma_vat_tu, so_luong_yeu_cau)
            VALUES ($1, $2, $3)
            ON CONFLICT (ma_pt, ma_vat_tu) 
            DO UPDATE SET so_luong_yeu_cau = EXCLUDED.so_luong_yeu_cau
        `, [ma_pt, ma_vat_tu, qty]);

        res.status(200).send("Đã bổ sung vật tư tiêu hao vào cấu hình ca phẫu thuật.");
    } catch (err) {
        res.status(500).send("Lỗi thêm vật tư: " + err.message);
    }
});

// 7. XÓA/GỠ VẬT TƯ KHỎI CA PHẪU THUẬT (ĐỒNG BỘ CSDL)
router.delete('/xoa-vat-tu/:ma_pt/:ma_vat_tu', async (req, res) => {
    try {
        const { ma_pt, ma_vat_tu } = req.params;
        await pool.query(
            `DELETE FROM public.phau_thuat_vat_tu WHERE ma_pt = $1 AND lower(trim(ma_vat_tu)) = lower(trim($2))`,
            [ma_pt, ma_vat_tu]
        );
        res.status(200).send("Đã gỡ vật tư khỏi cấu hình ca mổ.");
    } catch (err) {
        res.status(500).send("Lỗi xóa vật tư: " + err.message);
    }
});

// 8. LẤY TOÀN BỘ DANH MỤC THIẾT BỊ VÀ VẬT TƯ ĐỂ PHỤC VỤ DROPDOWN KHI BẤM THÊM (TRÍCH XUẤT CẢ SỐ SERI)
router.get('/danh-muc-kho-tong', async (req, res) => {
    try {
        const [tbRes, vtRes] = await Promise.all([
            pool.query(`SELECT ma_thiet_bi, ten_thiet_bi, model, serial_number FROM public.thiet_bi WHERE ma_thiet_bi_cha IS NULL OR trim(ma_thiet_bi_cha) = '' ORDER BY ten_thiet_bi ASC`),
            pool.query(`SELECT ma_vat_tu, ten_vat_tu, don_vi_tinh, so_luong_ton FROM public.vat_tu ORDER BY ten_vat_tu ASC`)
        ]);
        res.json({
            thiet_bi: tbRes.rows,
            vat_tu: vtRes.rows
        });
    } catch (err) {
        res.status(500).send("Lỗi tải danh mục kho tổng.");
    }
});

// 9. Thực thi Xuất kho & Chuẩn bị Bộ Kit phẫu thuật (Kiểm tra nghiêm ngặt điều kiện an toàn ca mổ)
router.post('/xuat-kho-ca-mo', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ma_pt, danh_sach_vat_tu_xuat } = req.body;
        if (!ma_pt) return res.status(400).send("Thiếu thông tin mã ca phẫu thuật.");

        await client.query('BEGIN');

        // 1. Kiểm tra trạng thái toàn bộ thiết bị y tế quy định cho ca mổ
        const tbCheckRes = await client.query(`
            SELECT tb.ma_thiet_bi, tb.ten_thiet_bi, tb.trang_thai 
            FROM public.phau_thuat_thiet_bi pttb
            JOIN public.thiet_bi tb ON lower(trim(pttb.ma_thiet_bi)) = lower(trim(tb.ma_thiet_bi))
            WHERE pttb.ma_pt = $1
        `, [ma_pt]);

        const unreadyDevice = tbCheckRes.rows.find(t => t.trang_thai !== 'Hoạt động' && t.trang_thai !== 'Sắp kiểm định');
        if (unreadyDevice) {
            await client.query('ROLLBACK');
            return res.status(400).send(`KHÔNG THỂ THỰC HIỆN CA MỔ! Thiết bị [${unreadyDevice.ma_thiet_bi}] - ${unreadyDevice.ten_thiet_bi} đang ở trạng thái "${unreadyDevice.trang_thai}" (chưa sẵn sàng).`);
        }

        // 2. Kiểm tra tồn kho toàn bộ vật tư tiêu hao quy định cho ca mổ
        const vtCheckRes = await client.query(`
            SELECT vt.ma_vat_tu, vt.ten_vat_tu, vt.so_luong_ton, ptvt.so_luong_yeu_cau 
            FROM public.phau_thuat_vat_tu ptvt
            JOIN public.vat_tu vt ON lower(trim(ptvt.ma_vat_tu)) = lower(trim(vt.ma_vat_tu))
            WHERE ptvt.ma_pt = $1
        `, [ma_pt]);

        const shortSupply = vtCheckRes.rows.find(v => v.so_luong_ton < v.so_luong_yeu_cau);
        if (shortSupply) {
            await client.query('ROLLBACK');
            return res.status(400).send(`KHÔNG THỂ THỰC HIỆN CA MỔ! Vật tư [${shortSupply.ma_vat_tu}] - ${shortSupply.ten_vat_tu} không đủ tồn kho (Còn tồn: ${shortSupply.so_luong_ton}, yêu cầu: ${shortSupply.so_luong_yeu_cau}).`);
        }

        // 3. Tiến hành xuất kho vật tư
        let totalItems = 0;
        if (danh_sach_vat_tu_xuat && Array.isArray(danh_sach_vat_tu_xuat)) {
            for (const item of danh_sach_vat_tu_xuat) {
                const { ma_vat_tu, so_luong_xuat } = item;
                const qty = parseInt(so_luong_xuat) || 1;

                await client.query(`UPDATE public.vat_tu SET so_luong_ton = GREATEST(0, so_luong_ton - $1) WHERE lower(trim(ma_vat_tu)) = lower(trim($2))`, [qty, ma_vat_tu]);
                await client.query(`INSERT INTO public.lich_su_xuat (ma_vat_tu, so_luong, ma_khoa_phong, ngay_xuat) VALUES ($1, $2, $3, NOW())`, [ma_vat_tu, qty, 'PHONG_MO_CENTRAL']);
                totalItems += qty;
            }
        }

        await client.query('COMMIT');
        res.status(200).send(`Đã hoàn tất chuẩn bị Bộ Kit ca mổ và tự động xuất kho ${totalItems} đơn vị vật tư thành công!`);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi thực thi xuất kho ca mổ: " + err.message);
    } finally {
        client.release();
    }
});

// 10. API kiểm tra tính sẵn sàng của thiết bị cùng chủng loại
router.post('/kiem-tra-thiet-bi', async (req, res) => {
    try {
        const { thoi_gian_bat_dau, thoi_gian_ket_thuc, ten_thiet_bi } = req.body;
        if (!thoi_gian_bat_dau || !thoi_gian_ket_thuc || !ten_thiet_bi) {
            return res.status(400).send("Thiếu thông tin thời gian bắt đầu, kết thúc hoặc tên thiết bị.");
        }

        // Tìm tất cả các máy có cùng tên thiết bị
        const devicesRes = await pool.query(
            `SELECT ma_thiet_bi, ten_thiet_bi, model, serial_number, trang_thai 
             FROM public.thiet_bi 
             WHERE lower(trim(ten_thiet_bi)) = lower(trim($1))`,
            [ten_thiet_bi]
        );

        const checkedDevices = [];
        for (const device of devicesRes.rows) {
            const { ma_thiet_bi, trang_thai } = device;

            // Kiểm tra trạng thái vận hành
            const isOperational = (trang_thai === 'Hoạt động' || trang_thai === 'Sắp kiểm định');
            
            let san_sang = isOperational;
            let ly_do = isOperational ? 'Sẵn sàng' : `Thiết bị đang ở trạng thái "${trang_thai}" (không hoạt động)`;

            // Nếu thiết bị hoạt động bình thường, kiểm tra lịch trùng
            if (isOperational) {
                const overlapRes = await pool.query(
                    `SELECT lp.id, lp.ten_ca_mo, 
                            to_char(lp.thoi_gian_bat_dau, 'HH24:MI DD/MM/YYYY') as bat_dau, 
                            to_char(lp.thoi_gian_ket_thuc, 'HH24:MI DD/MM/YYYY') as ket_thuc
                     FROM public.lich_phau_thuat lp
                     JOIN public.lich_phau_thuat_thiet_bi lptb ON lp.id = lptb.lich_id
                     WHERE lptb.ma_thiet_bi = $1
                       AND lp.trang_thai IN ('Chờ thực hiện', 'Đang phẫu thuật')
                       AND lp.thoi_gian_bat_dau < $2
                       AND lp.thoi_gian_ket_thuc > $3
                     LIMIT 1`,
                    [ma_thiet_bi, thoi_gian_ket_thuc, thoi_gian_bat_dau]
                );

                if (overlapRes.rows.length > 0) {
                    san_sang = false;
                    const overlap = overlapRes.rows[0];
                    ly_do = `BẬN - Trùng lịch ca mổ "${overlap.ten_ca_mo}" (${overlap.bat_dau} - ${overlap.ket_thuc})`;
                }
            }

            checkedDevices.push({
                ...device,
                san_sang,
                ly_do
            });
        }

        res.json(checkedDevices);
    } catch (err) {
        res.status(500).send("Lỗi kiểm tra trạng thái thiết bị: " + err.message);
    }
});

// 11. Lấy danh sách toàn bộ lịch phẫu thuật thực tế kèm thiết bị đã phân bổ
router.get('/lich-trinh', async (req, res) => {
    try {
        const query = `
            SELECT lp.id, lp.ten_ca_mo, lp.ma_pt, dmpt.ten_pt, 
                   to_char(lp.thoi_gian_bat_dau, 'YYYY-MM-DD HH24:MI') as thoi_gian_bat_dau,
                   to_char(lp.thoi_gian_ket_thuc, 'YYYY-MM-DD HH24:MI') as thoi_gian_ket_thuc,
                   lp.trang_thai,
                   COALESCE(
                       json_agg(
                           json_build_object(
                               'ma_thiet_bi', tb.ma_thiet_bi,
                               'ten_thiet_bi', tb.ten_thiet_bi,
                               'serial_number', tb.serial_number,
                               'model', tb.model
                           )
                       ) FILTER (WHERE tb.ma_thiet_bi IS NOT NULL), '[]'::json
                   ) as thiet_bi_su_dung
            FROM public.lich_phau_thuat lp
            JOIN public.danh_muc_phau_thuat dmpt ON lp.ma_pt = dmpt.ma_pt
            LEFT JOIN public.lich_phau_thuat_thiet_bi lptb ON lp.id = lptb.lich_id
            LEFT JOIN public.thiet_bi tb ON lptb.ma_thiet_bi = tb.ma_thiet_bi
            GROUP BY lp.id, dmpt.ten_pt
            ORDER BY lp.thoi_gian_bat_dau DESC
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).send("Lỗi trích xuất lịch trình ca mổ: " + err.message);
    }
});

// 12. Đăng ký một lịch trình ca phẫu thuật thực tế mới (Có kiểm tra xung đột kép)
router.post('/lich-trinh/them', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ten_ca_mo, ma_pt, thoi_gian_bat_dau, thoi_gian_ket_thuc, danh_sach_ma_thiet_bi } = req.body;
        if (!ten_ca_mo || !ma_pt || !thoi_gian_bat_dau || !thoi_gian_ket_thuc) {
            return res.status(400).send("Thiếu thông tin đăng ký ca mổ.");
        }

        await client.query('BEGIN');

        // 1. Kiểm tra từng thiết bị đăng ký
        if (danh_sach_ma_thiet_bi && Array.isArray(danh_sach_ma_thiet_bi)) {
            for (const ma_tb of danh_sach_ma_thiet_bi) {
                // Kiểm tra trạng thái vận hành
                const tbRes = await client.query("SELECT ten_thiet_bi, trang_thai FROM public.thiet_bi WHERE ma_thiet_bi = $1", [ma_tb]);
                if (tbRes.rows.length === 0) {
                    await client.query('ROLLBACK');
                    return res.status(404).send(`Không tìm thấy mã thiết bị [${ma_tb}].`);
                }
                
                const { ten_thiet_bi, trang_thai } = tbRes.rows[0];
                if (trang_thai !== 'Hoạt động' && trang_thai !== 'Sắp kiểm định') {
                    await client.query('ROLLBACK');
                    return res.status(400).send(`Thiết bị [${ten_thiet_bi}] hiện ở trạng thái "${trang_thai}" (không sẵn sàng).`);
                }

                // Kiểm tra trùng lịch
                const overlapRes = await client.query(
                    `SELECT lp.id, lp.ten_ca_mo, 
                            to_char(lp.thoi_gian_bat_dau, 'HH24:MI DD/MM/YYYY') as bat_dau, 
                            to_char(lp.thoi_gian_ket_thuc, 'HH24:MI DD/MM/YYYY') as ket_thuc
                     FROM public.lich_phau_thuat lp
                     JOIN public.lich_phau_thuat_thiet_bi lptb ON lp.id = lptb.lich_id
                     WHERE lptb.ma_thiet_bi = $1
                       AND lp.trang_thai IN ('Chờ thực hiện', 'Đang phẫu thuật')
                       AND lp.thoi_gian_bat_dau < $2
                       AND lp.thoi_gian_ket_thuc > $3
                     LIMIT 1`,
                    [ma_tb, thoi_gian_ket_thuc, thoi_gian_bat_dau]
                );

                if (overlapRes.rows.length > 0) {
                    await client.query('ROLLBACK');
                    const overlap = overlapRes.rows[0];
                    return res.status(400).send(`Thiết bị [${ten_thiet_bi}] đang bận trong ca mổ "${overlap.ten_ca_mo}" (${overlap.bat_dau} - ${overlap.ket_thuc})!`);
                }
            }
        }

        // 2. Thêm lịch trình phẫu thuật
        const insertLich = await client.query(
            `INSERT INTO public.lich_phau_thuat (ten_ca_mo, ma_pt, thoi_gian_bat_dau, thoi_gian_ket_thuc, trang_thai)
             VALUES ($1, $2, $3, $4, 'Chờ thực hiện')
             RETURNING id`,
            [ten_ca_mo.trim(), ma_pt, thoi_gian_bat_dau, thoi_gian_ket_thuc]
        );
        const lichId = insertLich.rows[0].id;

        // 3. Liên kết thiết bị
        if (danh_sach_ma_thiet_bi && Array.isArray(danh_sach_ma_thiet_bi)) {
            for (const ma_tb of danh_sach_ma_thiet_bi) {
                await client.query(
                    `INSERT INTO public.lich_phau_thuat_thiet_bi (lich_id, ma_thiet_bi) VALUES ($1, $2)`,
                    [lichId, ma_tb]
                );
            }
        }

        await client.query('COMMIT');
        res.status(200).send("Đăng ký lịch trình ca mổ thành công!");
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi thêm lịch trình ca mổ: " + err.message);
    } finally {
        client.release();
    }
});

// 13. Cập nhật trạng thái lịch phẫu thuật thực tế
router.put('/lich-trinh/cap-nhat-trang-thai', async (req, res) => {
    try {
        const { id, trang_thai } = req.body;
        if (!id || !trang_thai) return res.status(400).send("Thiếu thông tin cập nhật.");

        await pool.query(
            `UPDATE public.lich_phau_thuat SET trang_thai = $1 WHERE id = $2`,
            [trang_thai, id]
        );
        res.status(200).send("Đã cập nhật trạng thái lịch mổ thành công.");
    } catch (err) {
        res.status(500).send("Lỗi cập nhật lịch mổ: " + err.message);
    }
});

// 14. Xóa lịch phẫu thuật thực tế
router.delete('/lich-trinh/xoa/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query(`DELETE FROM public.lich_phau_thuat WHERE id = $1`, [id]);
        res.status(200).send("Đã xóa lịch trình ca mổ thành công.");
    } catch (err) {
        res.status(500).send("Lỗi xóa lịch trình: " + err.message);
    }
});

module.exports = router;
