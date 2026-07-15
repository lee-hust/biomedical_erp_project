const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// =========================================================================
// FOLD DẤU TIẾNG VIỆT cho tìm kiếm bỏ dấu — KHÔNG cần extension `unaccent`.
// Dùng translate() trên cột + normalize NFD trên chuỗi tìm kiếm. Hai chuỗi
// FROM/TO được sinh tự động nên luôn bằng độ dài (điều kiện của translate()).
// Đây là hằng số tĩnh (không có input người dùng) → an toàn khi nội suy SQL.
// =========================================================================
const _VN_ACCENT_GROUPS = [
    ['a', 'àáạảãâầấậẩẫăằắặẳẵ'],
    ['e', 'èéẹẻẽêềếệểễ'],
    ['i', 'ìíịỉĩ'],
    ['o', 'òóọỏõôồốộổỗơờớợởỡ'],
    ['u', 'ùúụủũưừứựửữ'],
    ['y', 'ỳýỵỷỹ'],
    ['d', 'đ']
];
const VN_FOLD_FROM = _VN_ACCENT_GROUPS.map(g => g[1]).join('');
const VN_FOLD_TO   = _VN_ACCENT_GROUPS.map(g => g[0].repeat(g[1].length)).join('');

// Biểu thức SQL: hạ chữ thường + bỏ dấu cho 1 cột.
const foldCol = (col) => `translate(lower(${col}), '${VN_FOLD_FROM}', '${VN_FOLD_TO}')`;

// Chuẩn hoá chuỗi tìm kiếm phía JS: bỏ dấu tổ hợp + đổi đ→d + hạ chữ thường.
function foldSearchTerm(s) {
    return String(s == null ? '' : s)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/đ/g, 'd')
        .trim();
}

// API: 5 KPI tổng quan cho màn hình Quản lý thiết bị
// Trả về 1 roundtrip DB, dùng aggregate FILTER để tránh nhiều COUNT lồng.
router.get('/thong-ke-kpi', async (req, res) => {
    try {
        // Quy tắc đếm PARENT-ONLY: bộ thiết bị nhiều linh kiện chỉ tính là 1 đơn vị
        // vận hành. Mọi bộ đếm loại trừ linh kiện con bằng ma_thiet_bi_cha IS NULL
        // để tránh phóng đại số liệu (overcounting).
        const q = `
            SELECT
              COUNT(*) FILTER (WHERE ma_thiet_bi_cha IS NULL)                                                       AS tong_thiet_bi,
              COALESCE(SUM(gia_tri_mua) FILTER (WHERE ma_thiet_bi_cha IS NULL), 0)                                   AS tong_gia_tri,
              COUNT(*) FILTER (WHERE trang_thai = 'Hoạt động' AND ma_thiet_bi_cha IS NULL)                          AS san_sang,
              COUNT(*) FILTER (WHERE trang_thai = 'Sắp kiểm định' AND ma_thiet_bi_cha IS NULL)                      AS canh_bao_kiem_dinh,
              COUNT(*) FILTER (WHERE trang_thai IN ('Lỗi', 'Hỏng', 'Đang hỏng') AND ma_thiet_bi_cha IS NULL)        AS bao_loi,
              COUNT(*) FILTER (WHERE (trang_thai = 'Quá kiểm định' OR (ngay_tinh_khau_hao < CURRENT_DATE AND trang_thai <> 'Lỗi')) AND ma_thiet_bi_cha IS NULL) AS qua_han_kiem_dinh
            FROM public.thiet_bi
        `;
        const { rows } = await pool.query(q);
        const r = rows[0] || {};
        const tong = Number(r.tong_thiet_bi) || 0;
        const sanSang = Number(r.san_sang) || 0;
        const tyLeSanSang = tong > 0 ? Math.round((sanSang / tong) * 1000) / 10 : 0; // 1 chữ số thập phân

        res.json({
            tong_thiet_bi:       tong,
            tong_gia_tri:        Number(r.tong_gia_tri) || 0,
            san_sang:            sanSang,
            ty_le_san_sang:      tyLeSanSang,
            canh_bao_kiem_dinh:  Number(r.canh_bao_kiem_dinh) || 0,
            bao_loi:             Number(r.bao_loi) || 0,
            qua_han_kiem_dinh:   Number(r.qua_han_kiem_dinh) || 0
        });
    } catch (err) {
        console.error("Lỗi lấy KPI thiết bị:", err.message);
        res.status(500).json({ error: "Lỗi máy chủ khi tính KPI thiết bị" });
    }
});

// API 1: Lấy danh sách thiết bị y tế CÓ PHÂN TRANG (Tự động tính toán 4 trạng thái kiểm định)
router.get('/danh-sach', async (req, res) => {
    try {
        const { khoa, trangThai, hanKiemDinh, search, page = 1, limit = 10 } = req.query;
        const page_num = parseInt(page);
        const limit_num = parseInt(limit);
        const offset = (page_num - 1) * limit_num;

        // Khởi tạo chuỗi cấu trúc CTE trạng thái động dùng chung để đồng bộ tuyệt đối dữ liệu
        const cte_base_script = `
            WITH computed_thiet_bi AS (
                select t.*,
                       CASE 
                           WHEN t.trang_thai = 'Lỗi' THEN 'Lỗi'
                           WHEN t.ngay_tinh_khau_hao IS NULL THEN 'Hoạt động'
                           WHEN t.ngay_tinh_khau_hao < CURRENT_DATE THEN 'Quá kiểm định'
                           WHEN t.ngay_tinh_khau_hao BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days' THEN 'Sắp kiểm định'
                           ELSE 'Hoạt động'
                       END as m_trang_thai,
                       k.ten_khoa
                from thiet_bi t
                left join khoa_phong k on lower(trim(t.ma_khoa)) = lower(trim(k.ma_khoa))
            )
        `;

        let query_text = cte_base_script + `
            select DISTINCT ON (c.ma_thiet_bi)
                c.ma_thiet_bi, c.ten_thiet_bi, c.hang_san_xuat, COALESCE(c.ten_khoa, c.ma_khoa) as ten_khoa, c.m_trang_thai as trang_thai,
                c.ma_vach, c.the_tai_san, c.so_luong, c.don_vi_tinh,
                c.model, c.serial_number, c.ma_thiet_bi_cha,

                -- Sử dụng TO_CHAR khóa cứng định dạng chuỗi YYYY-MM-DD để form và bảng nhận diện chuẩn 100%
                TO_CHAR(c.ngay_su_dung, 'YYYY-MM-DD') as ngay_su_dung,
                TO_CHAR(c.ngay_tinh_khau_hao, 'YYYY-MM-DD') as ngay_tinh_khau_hao,
                TO_CHAR(c.ngay_nhap_kho, 'YYYY-MM-DD') as ngay_nhap_kho
            from computed_thiet_bi c
        `;

        const query_params = [];
        const where_clauses = [];

        // Ép điều kiện lọc: Chỉ hiển thị thiết bị gốc (Thiết bị cha) ngoài danh sách chính
        where_clauses.push(`c.ma_thiet_bi_cha IS NULL`);

        if (trangThai && trangThai !== 'all') {
            query_params.push(trangThai);
            where_clauses.push(`lower(trim(c.m_trang_thai)) = lower($${query_params.length})`);
        } else {
            where_clauses.push(`lower(trim(c.m_trang_thai)) != 'lưu kho'`);
        }

        if (khoa && khoa !== 'all') {
            query_params.push(khoa);
            where_clauses.push(`lower(trim(c.ma_khoa)) = lower(trim($${query_params.length}))`);
        }

        // PHÂN LOẠI THỜI HẠN KIỂM ĐỊNH (thay cho bộ lọc Hãng cũ).
        // Ánh xạ bracket → trạng thái động m_trang_thai đã tính từ ngay_tinh_khau_hao.
        if (hanKiemDinh && hanKiemDinh !== 'all') {
            const bracket_map = {
                an_toan: 'Hoạt động',       // Còn hạn / an toàn
                sap_het: 'Sắp kiểm định',   // < 30 ngày
                qua_han: 'Quá kiểm định'    // Đã quá hạn (nghiêm trọng)
            };
            const mapped = bracket_map[hanKiemDinh];
            if (mapped) {
                query_params.push(mapped);
                where_clauses.push(`c.m_trang_thai = $${query_params.length}`);
            }
        }

        // SMART SEARCH ĐỊNH DANH: khớp đồng thời Tên thiết bị / Số Seri / Thẻ tài sản /
        // Mã vạch. Không phân biệt hoa-thường, BỎ DẤU tiếng Việt (translate + NFD).
        if (search && String(search).trim() !== '') {
            const term = foldSearchTerm(search);
            query_params.push(`%${term}%`);
            const p = `$${query_params.length}`;
            where_clauses.push(`(
                ${foldCol('c.ten_thiet_bi')} LIKE ${p}
                OR ${foldCol('c.serial_number')} LIKE ${p}
                OR ${foldCol('c.the_tai_san')} LIKE ${p}
                OR ${foldCol('c.ma_vach')} LIKE ${p}
            )`);
        }

        if (where_clauses.length > 0) {
            query_text += ' where ' + where_clauses.join(' and ');
        }

        // 🔥 ĐÃ VÁ LỖI CHÍ MẠNG: Đồng bộ cấu trúc đếm tổng số bản ghi khớp 100% với bộ lọc chính và trạng thái động c.
        let count_query = cte_base_script + ` SELECT COUNT(DISTINCT c.ma_thiet_bi) as total FROM computed_thiet_bi c `;
        if (where_clauses.length > 0) {
            count_query += ' where ' + where_clauses.join(' and ');
        }

        // Thực thi câu lệnh đếm tổng bản ghi với mảng tham số bộ lọc hiện tại
        const count_result = await pool.query(count_query, query_params);
        const total_records = parseInt(count_result.rows[0].total || 0);
        const total_pages = Math.ceil(total_records / limit_num);

        // Kế thừa mảng tham số để append thêm biến giới hạn Limit / Offset cho câu lệnh select dữ liệu
        query_text += ` order by c.ma_thiet_bi asc LIMIT $${query_params.length + 1} OFFSET $${query_params.length + 2}`;
        query_params.push(limit_num, offset);

        const result = await pool.query(query_text, query_params);

        // Trả gói tin JSON đồng bộ chỉ số hoàn mỹ ra cho phía Frontend
        res.json({
            data: result.rows,
            pagination: {
                totalRecords: total_records,
                totalPages: total_pages,
                currentPage: page_num,
                limit: limit_num
            }
        });
    } catch (err) {
        console.error("❌ Lỗi API /danh-sach:", err.message);
        res.status(500).send('Lỗi hệ thống kết nối danh sách thiết bị');
    }
});

// API 2: Lấy hồ sơ chi tiết (Tự động tính toán trạng thái khi bốc lên Form)
router.get('/chi-tiet/:id', async (req, res) => {
    try {
        const result = await pool.query(`
            select t.ma_thiet_bi, t.ten_thiet_bi, t.hang_san_xuat, t.model, t.serial_number,
                   upper(trim(t.ma_khoa)) as ma_khoa, COALESCE(k.ten_khoa, t.ma_khoa) as ten_khoa, t.gia_tri_mua, t.dien_ap, t.cong_suat,
                   CASE 
                       WHEN t.trang_thai = 'Lỗi' THEN 'Lỗi'
                       WHEN t.ngay_tinh_khau_hao IS NULL THEN COALESCE(t.trang_thai, 'Hoạt động')
                       WHEN t.ngay_tinh_khau_hao < CURRENT_DATE THEN 'Quá kiểm định'
                       WHEN t.ngay_tinh_khau_hao BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days' THEN 'Sắp kiểm định'
                       ELSE 'Hoạt động'
                   END as trang_thai, 
                   t.hinh_anh, t.ma_vach, t.the_tai_san, t.so_luong, t.don_vi_tinh, t.ngay_su_dung, t.ngay_tinh_khau_hao, t.ghi_chu, t.ma_thiet_bi_cha
            from thiet_bi t
            left join khoa_phong k on lower(trim(t.ma_khoa)) = lower(trim(k.ma_khoa))
            where t.ma_thiet_bi = $1
        `, [req.params.id]);
        if (result.rows.length === 0) return res.status(404).send('Không tìm thấy tài sản');
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).send('Lỗi truy vấn hồ sơ thiết bị');
    }
});
// API 3: Thêm mới thiết bị y tế lưu kho
router.post('/them', async (req, res) => {
    const client = await pool.connect();
    try {
        const {
            ma_thiet_bi, ten_thiet_bi, hang_san_xuat, model, serial_number,
            ma_khoa, gia_tri_mua, trang_thai, cong_suat, dien_ap,
            ma_vach, the_tai_san, so_luong, don_vi_tinh, ngay_su_dung, ngay_tinh_khau_hao, ghi_chu,
            danh_sach_con
        } = req.body;

        await client.query('BEGIN');

        const safe_ma_khoa = ma_khoa ? ma_khoa.trim().toUpperCase() : 'KHOA-CHUNG';
        const rfid_auto = `BVBD-VTYT-NEW-${Date.now()}`;

        // 🔥 SỬA LỖI 2: Nếu tạo khoa mới tự động khi chưa có, lấy mã khoa làm tên khoa luôn
        const check_khoa = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE UPPER(TRIM(ma_khoa)) = $1', [safe_ma_khoa]);
        if (check_khoa.rows.length === 0) {
            await client.query('INSERT INTO public.khoa_phong (ma_khoa, ten_khoa) VALUES ($1, $2)', [safe_ma_khoa, safe_ma_khoa]);
        }

        const query_insert = `
            insert into thiet_bi (ma_thiet_bi, ten_thiet_bi, hang_san_xuat, model, serial_number, ma_khoa, gia_tri_mua, trang_thai, cong_suat, dien_ap, ngay_nhap_kho, ma_vach, the_tai_san, so_luong, don_vi_tinh, ngay_su_dung, ngay_tinh_khau_hao, ghi_chu, ma_rfid_chip)
            values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, current_date, $11, $12, $13, $14, $15, $16, $17, $18)
        `;
        await client.query(query_insert, [ma_thiet_bi, ten_thiet_bi, hang_san_xuat, model, serial_number, safe_ma_khoa, gia_tri_mua, trang_thai, cong_suat, dien_ap, ma_vach, the_tai_san, so_luong, don_vi_tinh, ngay_su_dung, ngay_tinh_khau_hao, ghi_chu, rfid_auto]);

        if (danh_sach_con && Array.isArray(danh_sach_con)) {
            for (const con of danh_sach_con) {
                const rfid_con = `BVBD-CHILD-${Date.now()}-${Math.floor(Math.random()*1000)}`;
                const ma_con = `TB-${con.the_tai_san || the_tai_san}-${con.serial_number}`.toUpperCase().replace(/\s+/g, '');
                await client.query(`
                    insert into thiet_bi (ma_thiet_bi, ten_thiet_bi, hang_san_xuat, model, serial_number, ma_khoa, gia_tri_mua, trang_thai, don_vi_tinh, so_luong, ma_thiet_bi_cha, ma_rfid_chip)
                    values ($1, $2, $3, $4, $5, $6, 0, $7, $8, 1, $9, $10)
                `, [ma_con, con.ten_thiet_bi, hang_san_xuat, con.model, con.serial_number, safe_ma_khoa, trang_thai, con.don_vi_tinh || 'chiếc', ma_thiet_bi, rfid_con]);
            }
        }

        await client.query('COMMIT');
        
        if (req.app.get('io')) {
            req.app.get('io').emit('thong_bao_he_thong', { 
                message: `Thiết bị mới [${ten_thiet_bi}] đã được thêm thành công vào khoa [${safe_ma_khoa}]!` 
            });
        }

        res.status(201).send('Thêm mới hồ sơ thiết bị thành công.');
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send('Lỗi hệ thống thêm thiết bị: ' + err.message);
    } finally { client.release(); }
});

// API 5: Chỉnh sửa thông tin bản ghi (Bảo toàn liên kết khóa ngoại và cấu trúc con)
// CẬP NHẬT TRONG FILE: backend/routes/thietbi2.js

// API 6: CẬP NHẬT THÔNG TIN CHỈNH SỬA THIẾT BỊ VÀ DANH SÁCH CON ĐI KÈM (ĐV: BỘ/HỆ THỐNG)
router.put('/sua/:id', async (req, res) => {
    const client = await pool.connect();
    try {
        const ma_thiet_bi = req.params.id;
        const {
            ten_thiet_bi, hang_san_xuat, model, serial_number, ma_khoa,
            cong_suat, dien_ap, trang_thai, gia_tri_mua,
            ma_vach, the_tai_san, so_luong, don_vi_tinh, ngay_su_dung, ngay_tinh_khau_hao, ghi_chu, ma_thiet_bi_cha,
            danh_sach_con_cap_nhat
        } = req.body;

        const safe_ma_khoa = ma_khoa ? ma_khoa.trim().toUpperCase() : null;
        await client.query('BEGIN');

        // Nếu người dùng nhập mã khoa mới trực tiếp trên form sửa, gác cổng kiểm tra
        if (safe_ma_khoa) {
            const check_khoa = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE UPPER(TRIM(ma_khoa)) = $1', [safe_ma_khoa]);
            if (check_khoa.rows.length === 0) {
                await client.query('INSERT INTO public.khoa_phong (ma_khoa, ten_khoa) VALUES ($1, $2)', [safe_ma_khoa, safe_ma_khoa]);
            }
        }



        await client.query(`
            update thiet_bi
            set ten_thiet_bi = $1, hang_san_xuat = $2, model = $3, serial_number = $4, ma_khoa = $5,
                cong_suat = $6, dien_ap = $7, trang_thai = $8, gia_tri_mua = $9,
                ma_vach = $10, the_tai_san = $11, so_luong = $12, don_vi_tinh = $13,
                ngay_su_dung = $14, ngay_tinh_khau_hao = $15, ghi_chu = $16, ma_thiet_bi_cha = $17
            where ma_thiet_bi = $18
        `, [ten_thiet_bi, hang_san_xuat, model, serial_number, safe_ma_khoa, cong_suat, dien_ap, trang_thai, gia_tri_mua, ma_vach, the_tai_san, parseInt(so_luong) || 1, don_vi_tinh, ngay_su_dung, ngay_tinh_khau_hao, ghi_chu, ma_thiet_bi_cha || null, ma_thiet_bi]);

        if (!ma_thiet_bi_cha) {
            await client.query(`
                UPDATE public.thiet_bi 
                SET ngay_su_dung = $1, 
                    ngay_tinh_khau_hao = $2,
                    ma_khoa = $3,
                    trang_thai = $4
                WHERE ma_thiet_bi_cha = $5
            `, [ngay_su_dung, ngay_tinh_khau_hao, safe_ma_khoa, trang_thai, ma_thiet_bi]);
        }

// 2. Tiếp tục luồng dọn dẹp và thêm mới danh sách linh kiện con bên dưới của ông...
        if (!ma_thiet_bi_cha && danh_sach_con_cap_nhat && Array.isArray(danh_sach_con_cap_nhat)) {
            const cac_ma_giu_lai = danh_sach_con_cap_nhat.map(c => c.ma_thiet_bi).filter(id => id);
            if (cac_ma_giu_lai.length > 0) {
                await client.query(`DELETE FROM thiet_bi WHERE ma_thiet_bi_cha = $1 AND ma_thiet_bi NOT IN (${cac_ma_giu_lai.map((_,idx)=>`$${idx+2}`).join(',')})`, [ma_thiet_bi, ...cac_ma_giu_lai]);
            } else {
                await client.query(`DELETE FROM thiet_bi WHERE ma_thiet_bi_cha = $1`, [ma_thiet_bi]);
            }

            for (const con of danh_sach_con_cap_nhat) {
                if (con.ma_thiet_bi) {
                    // Cập nhật linh kiện con sẵn có (Thêm đồng bộ mốc ngày cha vào đây)
                    await client.query(`UPDATE thiet_bi SET ten_thiet_bi = $1, model = $2, serial_number = $3, ma_khoa = $4, trang_thai = $5, ngay_su_dung = $6, ngay_tinh_khau_hao = $7 WHERE ma_thiet_bi = $8`, [con.ten_thiet_bi, con.model, con.serial_number, safe_ma_khoa, trang_thai, ngay_su_dung, ngay_tinh_khau_hao, con.ma_thiet_bi]);
                } else {
                    // Chèn mới hoàn toàn một linh kiện con thủ công từ giao diện Form sửa (Bổ sung ngày sử dụng và ngày kiểm định của cha)
                    const rfid_c = `BVBD-CHILD-${Date.now()}-${Math.floor(Math.random()*1000)}`;
                    const ma_c = `TB-${the_tai_san || 'SUB'}-${con.serial_number}`.toUpperCase().replace(/\s+/g, '');
                    await client.query(`INSERT INTO thiet_bi (ma_thiet_bi, ten_thiet_bi, hang_san_xuat, model, serial_number, ma_khoa, gia_tri_mua, trang_thai, don_vi_tinh, so_luong, ma_thiet_bi_cha, ma_rfid_chip, ngay_su_dung, ngay_tinh_khau_hao) VALUES ($1, $2, $3, $4, $5, $6, 0, $7, 'chiếc', 1, $8, $9, $10, $11)`, [ma_c, con.ten_thiet_bi, hang_san_xuat, con.model, con.serial_number, safe_ma_khoa, trang_thai, ma_thiet_bi, rfid_c, ngay_su_dung, ngay_tinh_khau_hao]);
                }
            }
        }

        await client.query('COMMIT');
        res.status(200).send('Cập nhật dữ liệu thiết bị thành công.');
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("❌ Lỗi tại API sửa thiết bị:", err.message);
        res.status(500).send('Lỗi sửa đổi thông tin: ' + err.message);
    } finally {
        // 🔥 ĐA VÁ LỖI CHÍNH TẢ: Sửa từ 'finaly' thành 'finally' để Node.js không crash
        client.release();
    }
});

// API 4: Cập nhật chuỗi hình ảnh thiết bị y tế
router.put('/cap-nhat-anh/:id', async (req, res) => {
    try {
        await pool.query(`update thiet_bi set hinh_anh = $1 where ma_thiet_bi = $2`, [req.body.hinh_anh, req.params.id]);
        res.status(200).send('Cập nhật hình ảnh thành công.');
    } catch (err) { res.status(500).send('Lỗi hệ thống lưu trữ ảnh.'); }
});

// API 6: Xóa thiết bị khỏi database
// CẬP NHẬT TRONG FILE: backend/routes/thietbi2.js

router.put('/thu-hoi-kho/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { ly_do } = req.body;
        await pool.query(`UPDATE public.thiet_bi SET trang_thai = 'Lưu kho', ngay_thu_hoi_kho = CURRENT_DATE, ly_do_thu_hoi = $1 WHERE ma_thiet_bi = $2 OR ma_thiet_bi_cha = $2`, [ly_do || 'Thu hồi lưu kho', id]);
        res.json({ message: "Đã chuyển đổi trạng thái lưu kho thành công." });
    } catch (err) { res.status(500).send(err.message); }
});

// API 7: Lấy danh sách lịch sử sửa chữa của riêng 1 thiết bị
router.get('/nhat-ky-sua-chua/:id', async (req, res) => {
    try {
        const query = `
            SELECT 
                n.id, 
                TO_CHAR(n.ngay_sua_chua, 'DD/MM/YYYY') as ngay, 
                n.noi_dung_sua, 
                n.ky_thuat_vien, 
                n.chi_phi,
                n.ma_phieu_sua,
                p.loai_xu_ly,
                p.trang_thai_phieu,
                COALESCE(p.nguoi_phu_trach_noi_bo, p.ma_doi_tac) as phu_trach
            FROM public.nhat_ky_sua_chua n
            LEFT JOIN public.phieu_sua_chua p ON n.ma_phieu_sua = p.ma_phieu_sua
            WHERE n.ma_thiet_bi = $1 
            ORDER BY n.ngay_sua_chua DESC
        `;
        const result = await pool.query(query, [req.params.id]);
        res.json(result.rows);
    } catch (err) {
        console.error("Lỗi API nhat-ky-sua-chua nâng cao:", err.message);
        res.status(500).send('Lỗi lấy nhật ký sửa chữa liên thông');
    }
});

// API 8: Lấy danh sách kế hoạch bảo trì của riêng 1 thiết bị
router.get('/lich-bao-tri/:id', async (req, res) => {
    try {
        const query = `
            SELECT 
                l.id, 
                TO_CHAR(l.ngay_bao_tri, 'DD/MM/YYYY') as ngay, 
                l.noi_dung_bao_tri, 
                l.ky_thuat_vien, 
                l.trang_thai,
                l.chi_phi_du_kien,
                l.ma_doi_tac,
                hd.ma_hop_dong,
                hd.ten_hop_dong,
                hd.trang_thai as trang_thai_hop_dong
            FROM public.lich_bao_tri_sua_chua_doi_tac l
            LEFT JOIN public.hop_dong_bao_tri hd ON l.ma_doi_tac = hd.ma_doi_tac 
                AND l.ngay_bao_tri BETWEEN hd.ngay_bat_dau AND hd.ngay_ket_thuc
            WHERE l.ma_thiet_bi = $1 
            ORDER BY l.ngay_bao_tri ASC
        `;
        const result = await pool.query(query, [req.params.id]);
        res.json(result.rows);
    } catch (err) {
        console.error("Lỗi API lich-bao-tri nâng cao:", err.message);
        res.status(500).send('Lỗi lấy lịch trình bảo trì thiết bị liên thông');
    }
});

// API 9: KẾT HỢP LỊCH BẢO TRÌ VÀ NHẬT KÝ SỬA CHỮA (UNION ALL)
router.get('/calendar/tat-ca', async (req, res) => {
    try {
        const sql_combined_query = `
            SELECT l.id, TO_CHAR(l.ngay_bao_tri, 'DD/MM/YYYY') as ngay, TO_CHAR(l.ngay_bao_tri, 'YYYY-MM-DD') as ngay_iso, l.noi_dung_bao_tri as noi_dung, l.ky_thuat_vien, l.trang_thai, 'Bảo trì' as loai, t.ten_thiet_bi, kp.ten_khoa 
            FROM public.lich_bao_tri_sua_chua_doi_tac l
            JOIN public.thiet_bi t ON l.ma_thiet_bi = t.ma_thiet_bi
            LEFT JOIN public.khoa_phong kp ON t.ma_khoa = kp.ma_khoa
            UNION ALL
            SELECT n.id, TO_CHAR(n.ngay_sua_chua, 'DD/MM/YYYY') as ngay, TO_CHAR(n.ngay_sua_chua, 'YYYY-MM-DD') as ngay_iso, n.noi_dung_sua as noi_dung, n.ky_thuat_vien, 'Đã hoàn thành' as trang_thai, 'Sửa chữa' as loai, t.ten_thiet_bi, kp.ten_khoa 
            FROM public.nhat_ky_sua_chua n
            JOIN public.thiet_bi t ON n.ma_thiet_bi = t.ma_thiet_bi
            LEFT JOIN public.khoa_phong kp ON t.ma_khoa = kp.ma_khoa
            ORDER BY ngay_iso ASC;
        `;
        const result = await pool.query(sql_combined_query);
        res.status(200).json(result.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Lỗi máy chủ');
    }
});

// API 10: Lấy chi tiết 1 bản ghi sửa chữa đơn lẻ để sửa form
router.get('/nhat-ky-sua-chua/don-le/:id', async (req, res) => {
    try {
        const result = await pool.query(
            "select id, ma_thiet_bi, to_char(ngay_sua_chua, 'YYYY-MM-DD') as ngay, noi_dung_sua, ky_thuat_vien, chi_phi from nhat_ky_sua_chua where id = $1",
            [req.params.id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).send('Lỗi hệ thống');
    }
});

// API 11: Thêm mới nhật ký sửa chữa
router.post('/nhat-ky-sua-chua/them', async (req, res) => {
    try {
        const { ma_thiet_bi, ngay_sua_chua, noi_dung_sua, ky_thuat_vien, chi_phi } = req.body;
        await pool.query(
            'insert into nhat_ky_sua_chua (ma_thiet_bi, ngay_sua_chua, noi_dung_sua, ky_thuat_vien, chi_phi) values ($1, $2, $3, $4, $5)',
            [ma_thiet_bi, ngay_sua_chua, noi_dung_sua, ky_thuat_vien, chi_phi]
        );
        res.status(201).send('Thêm nhật ký sửa chữa thành công.');
    } catch (err) {
        res.status(500).send('Lỗi thêm dữ liệu');
    }
});

// API 12: Sửa bản ghi nhật ký sửa chữa
router.put('/nhat-ky-sua-chua/sua/:id', async (req, res) => {
    try {
        const { ngay_sua_chua, noi_dung_sua, ky_thuat_vien, chi_phi } = req.body;
        await pool.query(
            'update nhat_ky_sua_chua set ngay_sua_chua = $1, noi_dung_sua = $2, ky_thuat_vien = $3, chi_phi = $4 where id = $5',
            [ngay_sua_chua, noi_dung_sua, ky_thuat_vien, chi_phi, req.params.id]
        );
        res.send('Cập nhật thành công.');
    } catch (err) {
        res.status(500).send('Lỗi cập nhật');
    }
});

// API 13: Xóa bản ghi nhật ký sửa chữa
router.delete('/nhat-ky-sua-chua/xoa/:id', async (req, res) => {
    try {
        await pool.query('delete from nhat_ky_sua_chua where id = $1', [req.params.id]);
        res.send('Xóa thành công.');
    } catch (err) {
        res.status(500).send('Lỗi xóa dữ liệu');
    }
});

// API 14: Lấy chi tiết 1 lịch bảo trì đơn lẻ để sửa form
router.get('/lich-bao-tri/don-le/:id', async (req, res) => {
    try {
        const result = await pool.query(
            "select id, ma_thiet_bi, to_char(ngay_bao_tri, 'YYYY-MM-DD') as ngay, noi_dung_bao_tri, ky_thuat_vien, trang_thai from lich_bao_tri_sua_chua_doi_tac where id = $1",
            [req.params.id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).send('Lỗi hệ thống');
    }
});

// API 15: Thêm mới lịch bảo trì
router.post('/lich-bao-tri/them', async (req, res) => {
    try {
        const { ma_thiet_bi, ngay_bao_tri, noi_dung_bao_tri, ky_thuat_vien, trang_thai } = req.body;
        await pool.query(
            'insert into lich_bao_tri_sua_chua_doi_tac (ma_thiet_bi, ngay_bao_tri, noi_dung_bao_tri, ky_thuat_vien, trang_thai) values ($1, $2, $3, $4, $5)',
            [ma_thiet_bi, ngay_bao_tri, noi_dung_bao_tri, ky_thuat_vien, trang_thai]
        );
        res.status(201).send('Thêm lịch bảo trì thành công.');
    } catch (err) {
        res.status(500).send('Lỗi chèn lịch');
    }
});

// API 16: Sửa thông tin lịch bảo trì
router.put('/lich-bao-tri/sua/:id', async (req, res) => {
    try {
        const { ngay_bao_tri, noi_dung_bao_tri, ky_thuat_vien, trang_thai } = req.body;
        await pool.query(
            'update lich_bao_tri_sua_chua_doi_tac set ngay_bao_tri = $1, noi_dung_bao_tri = $2, ky_thuat_vien = $3, trang_thai = $4 where id = $5',
            [ngay_bao_tri, noi_dung_bao_tri, ky_thuat_vien, trang_thai, req.params.id]
        );
        res.send('Cập nhật lịch bảo trì thành công.');
    } catch (err) {
        res.status(500).send('Lỗi sửa lịch');
    }
});

// API 17: Xóa lịch bảo trì
router.delete('/lich-bao-tri/xoa/:id', async (req, res) => {
    try {
        await pool.query('delete from lich_bao_tri_sua_chua_doi_tac where id = $1', [req.params.id]);
        res.send('Xóa lịch thành công.');
    } catch (err) {
        res.status(500).send('Lỗi xóa lịch');
    }
});

// API 18: PHÂN TÍCH THIẾT BỊ KÉM HIỆU QUẢ KINH TẾ (CSV DATA SOURCE)
router.get('/bao-cao/tai-san-kem-hieu-qua', async (req, res) => {
    try {
        const sql_query = `
            WITH chi_phi_gop AS (
                SELECT ma_thiet_bi, chi_phi AS so_tien, 1 AS luot_sua FROM public.nhat_ky_sua_chua
                UNION ALL
                SELECT ma_thiet_bi, chi_phi_du_kien AS so_tien, 1 AS luot_sua FROM public.lich_bao_tri_sua_chua_doi_tac WHERE LOWER(TRIM(trang_thai)) = 'đã hoàn thành'
            ),
            tong_hop_chi_phi AS (
                SELECT ma_thiet_bi, SUM(luot_sua) AS so_lan_hong, SUM(so_tien) AS tong_tien_sua FROM chi_phi_gop GROUP BY ma_thiet_bi
            )
            SELECT 
                t.ma_thiet_bi, t.ten_thiet_bi, COALESCE(kp.ten_khoa, t.ma_khoa) as ten_khoa, COALESCE(t.gia_tri_mua, 0) AS gia_tri_mua, COALESCE(c.so_lan_hong, 0) AS so_lan_hong, COALESCE(c.tong_tien_sua, 0) AS tong_tien_sua,
                ROUND((COALESCE(c.tong_tien_sua, 0) / NULLIF(t.gia_tri_mua, 0)) * 100, 1) AS ty_le_hao_phi
            FROM public.thiet_bi t
            LEFT JOIN tong_hop_chi_phi c ON t.ma_thiet_bi = c.ma_thiet_bi
            LEFT JOIN public.khoa_phong kp ON LOWER(TRIM(t.ma_khoa)) = LOWER(TRIM(kp.ma_khoa))
            ORDER BY tong_tien_sua DESC, so_lan_hong DESC;
        `;
        const result = await pool.query(sql_query);
        res.status(200).json(result.rows);
    } catch (err) { res.status(500).send('Lỗi xuất báo cáo.'); }
});

// 👉 Đstyle ĐÃ BỔ SUNG: API nạp trạng thái động từ trường dữ liệu thực tế
router.get('/danh-sach-trang-thai', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT DISTINCT LOWER(TRIM(trang_thai)) AS trang_thai 
            FROM public.thiet_bi 
            WHERE trang_thai IS NOT NULL AND TRIM(trang_thai) != '' AND LOWER(TRIM(trang_thai)) != 'lưu kho' 
            ORDER BY LOWER(TRIM(trang_thai)) ASC
        `);
        res.json(result.rows);
    } catch (err) { res.status(500).send('Lỗi nạp trạng thái'); }
});

// 👉 Đstyle ĐÃ BỔ SUNG: API nạp hãng sản xuất động từ trường dữ liệu thực tế
router.get('/danh-sach-hang', async (req, res) => {
    try {
        const result = await pool.query(`SELECT DISTINCT INITCAP(LOWER(TRIM(hang_san_xuat))) AS hang_san_xuat FROM public.thiet_bi WHERE hang_san_xuat IS NOT NULL AND TRIM(hang_san_xuat) != '' ORDER BY INITCAP(LOWER(TRIM(hang_san_xuat))) ASC`);
        res.json(result.rows);
    } catch (err) { res.status(500).send('Lỗi nạp hãng'); }
});


// API độc lập lấy danh sách khoa/phòng để đổ vào Dropdown Form
router.get('/danh-muc-khoa', async (req, res) => {
    try {
        const result = await pool.query(`SELECT DISTINCT UPPER(TRIM(ma_khoa)) AS ma_khoa, TRIM(ten_khoa) AS ten_khoa FROM public.khoa_phong WHERE ma_khoa IS NOT NULL AND TRIM(ma_khoa) != '' ORDER BY ten_khoa ASC`);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: "Không thể tải danh mục" }); }
});

// API độc lập: Cho phép thêm nhanh một Khoa/Phòng mới vào cơ sở dữ liệu
router.post('/them-khoa-nhanh', async (req, res) => {
    try {
        const { ma_khoa, ten_khoa } = req.body;

        // Kiểm tra dữ liệu đầu vào cơ bản
        if (!ma_khoa || !ten_khoa) {
            return res.status(400).json({ error: "Vui lòng nhập đầy đủ mã khoa và tên khoa" });
        }

        // Kiểm tra trùng lặp mã khoa trước khi chèn vào DB
        const check_trung = await pool.query('SELECT ma_khoa FROM public.khoa_phong WHERE LOWER(TRIM(ma_khoa)) = LOWER(TRIM($1))', [ma_khoa]);
        if (check_trung.rows.length > 0) {
            return res.status(400).json({ error: "Mã khoa này đã tồn tại trong hệ thống" });
        }

        // Thực hiện chèn dữ liệu mới vào bảng public.khoa_phong
        const query_insert = `
            INSERT INTO public.khoa_phong (ma_khoa, ten_khoa) 
            VALUES (LOWER(TRIM($1)), TRIM($2)) 
            RETURNING *
        `;
        const result = await pool.query(query_insert, [ma_khoa, ten_khoa]);

        res.status(201).json({ message: "Thêm khoa phòng thành công", data: result.rows[0] });
    } catch (err) {
        console.error("Lỗi API thêm khoa nhanh:", err.message);
        res.status(500).json({ error: "Không thể thêm khoa mới, lỗi hệ thống" });
    }
});

// API MỚI: Chỉ trích xuất dữ liệu danh mục động phục vụ thanh bộ lọc chính ngoài danh sách
router.get('/danh-muc-bo-loc-v2', async (req, res) => {
    try {
        const khoaResult = await pool.query(`
            SELECT DISTINCT TRIM(ma_khoa) AS ma_khoa, TRIM(ten_khoa) AS ten_khoa 
            FROM public.khoa_phong 
            WHERE ma_khoa IS NOT NULL 
            ORDER BY ten_khoa ASC
        `);

        // Xử lý Trạng thái: Chuyển hết về chữ thường để gom nhóm
        const trangThaiResult = await pool.query(`
            SELECT DISTINCT LOWER(TRIM(trang_thai)) AS trang_thai
            FROM public.thiet_bi
            WHERE trang_thai IS NOT NULL AND TRIM(trang_thai) != '' AND LOWER(TRIM(trang_thai)) != 'lưu kho'
            ORDER BY LOWER(TRIM(trang_thai)) ASC
        `);

        // Xử lý Hãng: Viết hoa chữ cái đầu mỗi từ (VD: philips -> Philips, DRÄGER -> Dräger)
        const hangResult = await pool.query(`
            SELECT DISTINCT INITCAP(LOWER(TRIM(hang_san_xuat))) AS hang_san_xuat 
            FROM public.thiet_bi 
            WHERE hang_san_xuat IS NOT NULL AND TRIM(hang_san_xuat) != ''
            ORDER BY INITCAP(LOWER(TRIM(hang_san_xuat))) ASC
        `);

        res.json({
            khoa: khoaResult.rows,
            trangThai: trangThaiResult.rows.map(r => r.trang_thai),
            hang: hangResult.rows.map(r => r.hang_san_xuat)
        });
    } catch (err) {
        console.error("❌ Lỗi API /danh-muc-bo-loc-v2:", err.message);
        res.status(500).json({ error: "Lỗi hệ thống khi trích xuất dữ liệu bộ lọc" });
    }
});

// API: Lấy danh sách thiết bị lỗi hoặc sắp bảo trì phục vụ điều phối sửa chữa
router.get('/can-sua-chua', async (req, res) => {
    try {
        const query_text = `
            SELECT 
                ma_thiet_bi, 
                ten_thiet_bi, 
                TRIM(trang_thai) AS trang_thai,
                ma_khoa
            FROM public.thiet_bi
            WHERE LOWER(TRIM(trang_thai)) IN ('lỗi', 'hỏng', 'đang hỏng', 'sắp bảo trì')
            ORDER BY case when LOWER(TRIM(trang_thai)) = 'lỗi' then 1 else 2 end, id DESC
        `;
        const result = await pool.query(query_text);
        res.json(result.rows);
    } catch (err) {
        console.error("❌ Lỗi API thiết bị cần sửa chữa:", err.message);
        res.status(500).json({ error: "Không thể tải danh sách thiết bị sự cố" });
    }
});

// API CHÍNH THỨC: Khởi tạo phiếu sửa chữa, ghi nhật ký và đổi trạng thái về Hoạt động
router.post('/hoan-thanh-sua-chua', async (req, res) => {
    const client = await pool.connect();
    try {
        // ĐÃ ĐỒNG BỘ: Đổi nguoi_phu_trach thành ky_thuat_vien trực tiếp từ body request
        const { ma_phieu_sua, ma_thiet_bi, noi_dung_sua, loai_xu_ly, ky_thuat_vien, ma_doi_tac, chi_phi } = req.body;

        if (!ma_phieu_sua || !ma_thiet_bi) {
            return res.status(400).json({ error: "Thiếu thông tin bắt buộc để lập phiếu" });
        }

        await client.query('BEGIN');

        // 1. CHÈN VÀO BẢNG CHA: phieu_sua_chua
        const insertPhieuQuery = `
            INSERT INTO public.phieu_sua_chua 
            (ma_phieu_sua, ma_thiet_bi, noi_dung_sua, trang_thai_phieu, ngay_lap_phieu, ngay_hoan_thanh, loai_xu_ly, nguoi_phu_trach_noi_bo, ma_doi_tac)
            VALUES ($1, $2, $3, 'Đã hoàn thành', NOW(), NOW(), $4, $5, $6)
        `;
        const nguoi_noi_bo = loai_xu_ly === 'Nội bộ' ? ky_thuat_vien : null;
        const doi_tac_id = loai_xu_ly === 'Đối tác' ? ma_doi_tac : null;

        await client.query(insertPhieuQuery, [
            ma_phieu_sua, ma_thiet_bi, noi_dung_sua,
            loai_xu_ly, nguoi_noi_bo, doi_tac_id
        ]);

        // 2. CHÈN VÀO BẢNG CON: nhat_ky_sua_chua (Đảm bảo $4 không bao giờ null)
        const insertNhatKyQuery = `
            INSERT INTO public.nhat_ky_sua_chua
            (ma_thiet_bi, ma_phieu_sua, ngay_sua_chua, noi_dung_sua, ky_thuat_vien, chi_phi)
            VALUES ($1, $2, CURRENT_DATE, $3, $4, $5)
        `;
        await client.query(insertNhatKyQuery, [
            ma_thiet_bi,
            ma_phieu_sua,
            noi_dung_sua,
            ky_thuat_vien || 'Kỹ thuật viên hệ thống', // Giá trị dự phòng nếu trống
            chi_phi || 0
        ]);

        // 3. CẬP NHẬT TRẠNG THÁI THIẾT BỊ VỀ HOẠT ĐỘNG
        const updateThietBiQuery = `
            UPDATE public.thiet_bi 
            SET trang_thai = 'Hoạt động' 
            WHERE ma_thiet_bi = $1
        `;
        await client.query(updateThietBiQuery, [ma_thiet_bi]);

        await client.query('COMMIT');
        res.json({ message: "Lập phiếu sửa chữa và lưu nhật ký thành công!" });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("❌ Lỗi luồng hoàn thành sửa chữa:", err.message);
        res.status(500).json({ error: "Lỗi hệ thống: " + err.message });
    } finally {
        client.release();
    }
});

// API ĐỘC LẬP: Trích xuất tên thiết bị phục vụ việc điền tự động bên trang phiếu sửa chữa
router.get('/thong-tin-sua-doc-lap', async (req, res) => {
    try {
        const { ma } = req.query;
        if (!ma) {
            return res.status(400).json({ error: "Thiếu mã thiết bị" });
        }

        const query_text = 'SELECT ten_thiet_bi FROM public.thiet_bi WHERE ma_thiet_bi = $1';
        const result = await pool.query(query_text, [ma.trim()]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Không tìm thấy thiết bị này" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error("❌ Lỗi API thong-tin-sua-doc-lap:", err.message);
        res.status(500).json({ error: "Lỗi hệ thống khi tải tên thiết bị" });
    }
});

// =========================================================================
// API: Trích xuất Báo cáo Hiệu quả Tài sản (Dành cho Sếp)
// =========================================================================
router.get('/bao-cao-hieu-qua', async (req, res) => {
    try {
        // Thuật toán:
        // 1. Lấy thông tin cơ bản thiết bị từ bảng thiet_bi (dùng gia_tri_mua làm nguyên giá)
        // 2. JOIN với bảng nhat_ky_sua_chua để đếm số lần sửa và tính tổng chi phí
        // 3. Tính tỷ lệ hao phí = (Tổng chi phí / Nguyên giá) * 100%

        const query = `
            SELECT 
                t.ma_thiet_bi,
                t.ten_thiet_bi,
                t.hang_san_xuat,
                COALESCE(t.gia_tri_mua, 0) as nguyen_gia_mua,
                COUNT(n.id) as so_lan_sua,
                COALESCE(SUM(n.chi_phi), 0) as tong_chi_phi_sua
            FROM public.thiet_bi t
            LEFT JOIN public.nhat_ky_sua_chua n ON t.ma_thiet_bi = n.ma_thiet_bi
            GROUP BY t.ma_thiet_bi, t.ten_thiet_bi, t.hang_san_xuat, t.gia_tri_mua
            ORDER BY tong_chi_phi_sua DESC, t.ma_thiet_bi ASC
        `;

        const result = await pool.query(query);

        // Tính toán thêm các chỉ số phụ trên server trước khi gửi về
        const processedData = result.rows.map(row => {
            const nguyenGia = parseFloat(row.nguyen_gia_mua);
            const tongSua = parseFloat(row.tong_chi_phi_sua);

            // Tính tỷ lệ hao phí
            let tyLeHaoPhi = 0;
            if (nguyenGia > 0) {
                tyLeHaoPhi = (tongSua / nguyenGia) * 100;
            }

            // Đưa ra khuyến nghị
            let khuyenNghi = "Tiếp tục sử dụng";
            let mauKhuyenNghi = "text-emerald-600 bg-emerald-50 border-emerald-200";

            if (tyLeHaoPhi > 50) {
                khuyenNghi = "Đề xuất thanh lý / Mua mới";
                mauKhuyenNghi = "text-red-600 bg-red-50 border-red-200";
            } else if (tyLeHaoPhi > 30) {
                khuyenNghi = "Cần theo dõi sát / Bảo trì lớn";
                mauKhuyenNghi = "text-amber-600 bg-amber-50 border-amber-200";
            }

            return {
                ...row,
                ty_le_hao_phi: tyLeHaoPhi,
                khuyen_nghi: khuyenNghi,
                mau_khuyen_nghi: mauKhuyenNghi
            };
        });

        res.json(processedData);
    } catch (err) {
        console.error("Lỗi trích xuất báo cáo:", err);
        res.status(500).json({ error: "Lỗi hệ thống khi trích xuất báo cáo" });
    }
});

// THÊM VÀO FILE: backend/routes/thietbi2.js

// =========================================================================
// HÀM TIỆN ÍCH: Chuyển đổi DD/MM/YYYY thành YYYY-MM-DD để nạp vào PostgreSQL
// =========================================================================
function chuan_hoa_ngay_excel(chuoiNgay) {
    if (!chuoiNgay) return null;
    if (chuoiNgay instanceof Date) {
        return chuoiNgay.toISOString().split('T')[0];
    }
    const chuoi_sach = chuoiNgay.toString().trim();
    if (chuoi_sach === "" || chuoi_sach.toLowerCase() === "null") return null;

    const danh_sach_phan_tu = chuoi_sach.split(/[\/\-]/);
    if (danh_sach_phan_tu.length === 3) {
        if (danh_sach_phan_tu[2].length === 4) {
            return `${danh_sach_phan_tu[2]}-${danh_sach_phan_tu[1].padStart(2, '0')}-${danh_sach_phan_tu[0].padStart(2, '0')}`;
        }
        else if (danh_sach_phan_tu[0].length === 4) {
            return `${danh_sach_phan_tu[0]}-${danh_sach_phan_tu[1].padStart(2, '0')}-${danh_sach_phan_tu[2].padStart(2, '0')}`;
        }
    }
    return null;
}
// =========================================================================
// API: IMPORT DỮ LIỆU THIẾT BỊ HÀNG LOẠT (ĐÃ VÁ LỖI BIẾN & NGÀY THÁNG)
// =========================================================================

router.post('/import-excel', async (req, res) => {
    const client = await pool.connect();
    try {
        const { data } = req.body;
        if (!data || !Array.isArray(data)) {
            return res.status(400).json({ error: "Dữ liệu đầu vào không hợp lệ." });
        }

        await client.query('BEGIN');

        // Câu lệnh chèn chuẩn hóa, sử dụng hành vi ON CONFLICT DO NOTHING để chống crash tuyệt đối
        const insert_query = `
            INSERT INTO public.thiet_bi (
                ma_thiet_bi, ten_thiet_bi, hang_san_xuat, model, serial_number, 
                ma_khoa, gia_tri_mua, dien_ap, cong_suat, trang_thai, 
                ngay_nhap_kho, ma_rfid_chip, the_tai_san, ma_vach, don_vi_tinh, 
                ngay_su_dung, ngay_tinh_khau_hao, ghi_chu, so_luong, ma_thiet_bi_cha
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
            ON CONFLICT DO NOTHING;
        `;

        let so_luong_thanh_cong = 0;   // số bản ghi INSERT mới
        let so_luong_di_chuyen = 0;    // số bản ghi UPDATE (thiết bị được điều chuyển khoa)
        let so_luong_trung = 0;        // giữ lại để tương thích ngược (không dùng nữa trong luồng chính)
        const danh_sach_trung = [];
        const danh_sach_di_chuyen = [];

        for (const item of data) {
            const the_tai_san = item.the_tai_san ? item.the_tai_san.trim() : 'UNKNOWN';
            const safe_ma_khoa = item.ma_khoa ? item.ma_khoa.trim().toUpperCase() : 'KHOA-CHUNG';
            const raw_serial = item.serial_number ? item.serial_number.trim() : '';

            // Ngày Sử Dụng là nguồn duy nhất từ Excel, dùng để suy ra các mốc thời gian khác
            const ngay_su_dung_sql = chuan_hoa_ngay_excel(item.ngay_su_dung);
            const ngay_khau_hao_sql = ngay_su_dung_sql;

            // Sinh ma_thiet_bi kiểm tra cho cả nhánh đơn lẻ và bộ tổng (combo).
            // ƯU TIÊN cột "Mã thiết bị" nếu người dùng có điền trong file Excel;
            // nếu để trống thì auto-sinh theo the_tai_san + serial.
            const lines_con = raw_serial.split(/[\n\+]+/).map(s => s.trim()).filter(s => s.length > 0);
            let ma_kiem_tra = '';
            const ma_thiet_bi_input = item.ma_thiet_bi ? String(item.ma_thiet_bi).trim() : '';
            if (ma_thiet_bi_input) {
                ma_kiem_tra = ma_thiet_bi_input.toUpperCase().replace(/\s+/g, '');
            } else if (lines_con.length <= 1) {
                ma_kiem_tra = `TB-${the_tai_san}-${raw_serial}`.toUpperCase().replace(/\s+/g, '');
            } else {
                const phan_tu_dau = lines_con[0].split(':').map(s => s.trim());
                const moc_seri_goc = phan_tu_dau[1] || phan_tu_dau[0] || 'COMBO';
                ma_kiem_tra = `TB-${the_tai_san}-SET-${moc_seri_goc}`.toUpperCase().replace(/\s+/g, '');
            }

            // Đảm bảo khoa/phòng đích tồn tại trước cho cả 2 nhánh
            const check_khoa = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE UPPER(TRIM(ma_khoa)) = $1', [safe_ma_khoa]);
            if (check_khoa.rows.length === 0) {
                await client.query('INSERT INTO public.khoa_phong (ma_khoa, ten_khoa) VALUES ($1, $2)', [safe_ma_khoa, safe_ma_khoa]);
            }

            // ============================================================
            // KIỂM TRA SỰ TỒN TẠI CỦA THIẾT BỊ (theo ma_thiet_bi HOẶC serial_number)
            //   - Nếu ĐÃ TỒN TẠI  → coi như điều chuyển khoa: UPDATE ma_khoa + ngay_su_dung,
            //                        KHÔNG đụng vào ngay_nhap_kho gốc (giữ nguyên lịch sử nhập).
            //   - Nếu CHƯA TỒN TẠI → INSERT mới bình thường: ngay_nhap_kho = ngay_su_dung.
            // ============================================================
            const check_ton_tai = await client.query(
                `SELECT ma_thiet_bi FROM public.thiet_bi
                  WHERE ma_thiet_bi = $1
                     OR (serial_number IS NOT NULL AND serial_number <> '' AND serial_number = $2)
                  LIMIT 1`,
                [ma_kiem_tra, raw_serial]
            );

            if (check_ton_tai.rows.length > 0) {
                // ---- Scenario A: THIẾT BỊ ĐÃ TỒN TẠI → ĐIỀU CHUYỂN KHOA ----
                const ma_thiet_bi_ton_tai = check_ton_tai.rows[0].ma_thiet_bi;
                await client.query(
                    `UPDATE public.thiet_bi
                        SET ma_khoa      = $1,
                            ngay_su_dung = COALESCE($2, ngay_su_dung)
                      WHERE ma_thiet_bi = $3`,
                    [safe_ma_khoa, ngay_su_dung_sql, ma_thiet_bi_ton_tai]
                );
                so_luong_di_chuyen++;
                danh_sach_di_chuyen.push({
                    ma_thiet_bi: ma_thiet_bi_ton_tai,
                    ma_khoa_moi: safe_ma_khoa,
                    ngay_su_dung: ngay_su_dung_sql
                });
                continue; // sang dòng Excel kế tiếp
            }

            // ---- Scenario B: THIẾT BỊ MỚI → GHI NHẬN LẦN ĐẦU ----
            // Cả ngay_nhap_kho lẫn ngay_su_dung đều lấy từ Ngày Sử Dụng trong Excel.
            const ngay_nhap_kho_sql = ngay_su_dung_sql;
            // --------------------------------------------------------------------------

            const seed_ngau_nhien = Math.floor(Math.random() * 1000000);

            if (lines_con.length <= 1) {
                // 1. Gán tham số cho Thiết bị đơn lẻ thông thường
                await client.query(insert_query, [
                    ma_kiem_tra, item.ten_thiet_bi, item.hang_san_xuat || null, item.model || null, raw_serial,
                    safe_ma_khoa, item.gia_tri_mua || 0, item.dien_ap || null, item.cong_suat || null, 'Hoạt động',
                    ngay_nhap_kho_sql, // 🔥 Đã nạp biến Ngày sử dụng lần 2 vào đây thay cho CURRENT_DATE
                    `BVBD-NEW-${Date.now()}-${seed_ngau_nhien}`, the_tai_san, item.ma_vach || null, item.don_vi_tinh || 'chiếc',
                    ngay_su_dung_sql, ngay_khau_hao_sql, item.ghi_chu || null, parseInt(item.so_luong) || 1, null
                ]);
            } else {
                // 2. Gán tham số cho Thiết bị Cha (Bộ tổng/Combo)
                await client.query(insert_query, [
                    ma_kiem_tra, item.ten_thiet_bi + " (Bộ tổng)", item.hang_san_xuat || null, item.model || null, `SET-SN: ${lines_con[0].split(':').map(s => s.trim())[1] || 'COMBO'}`,
                    safe_ma_khoa, item.gia_tri_mua || 0, item.dien_ap || null, item.cong_suat || null, 'Hoạt động',
                    ngay_nhap_kho_sql, // 🔥 Đã nạp biến Ngày sử dụng lần 2 vào đây
                    `BVBD-SET-${Date.now()}-${seed_ngau_nhien}`, the_tai_san, item.ma_vach || null, 'bộ',
                    ngay_su_dung_sql, ngay_khau_hao_sql, item.ghi_chu || null, 1, null
                ]);

                // 3. Vòng lặp ép ngày cho toàn bộ Linh kiện Con đi theo Cha tăm tắp
                for (let i = 0; i < lines_con.length; i++) {
                    const chuoi_con = lines_con[i];
                    const phan_tach_con = chuoi_con.split(':').map(s => s.trim());
                    let model_con = item.model || '';
                    let seri_con_thuc_te = chuoi_con;
                    if (phan_tach_con.length === 2) { model_con = phan_tach_con[0]; seri_con_thuc_te = phan_tach_con[1]; }

                    const seed_con = Math.floor(Math.random() * 1000000);
                    await client.query(insert_query, [
                        `TB-${the_tai_san}-${seri_con_thuc_te}`.toUpperCase().replace(/\s+/g, ''), `${item.ten_thiet_bi} (${model_con})`, item.hang_san_xuat || null,
                        (item.model ? item.model + " - " : "") + model_con, seri_con_thuc_te, safe_ma_khoa, 0, item.dien_ap || null, item.cong_suat || null,
                        'Hoạt động', ngay_nhap_kho_sql, // 🔥 Đã nạp biến Ngày sử dụng lần 2 vào đây
                        `BVBD-CHILD-${Date.now()}-${seed_con}`, the_tai_san, item.ma_vach || null, 'chiếc',
                        ngay_su_dung_sql, ngay_khau_hao_sql, `Linh kiện con thuộc bộ ${ma_kiem_tra}`, 1, ma_kiem_tra
                    ]);
                }
            }
            so_luong_thanh_cong++;
        }

        await client.query('COMMIT');

        // Trả gói tin JSON thống kê chi tiết về cho Frontend hiển thị cảnh báo
        //   - so_luong_thanh_cong : số thiết bị INSERT MỚI
        //   - so_luong_di_chuyen  : số thiết bị đã UPDATE khoa (điều chuyển)
        //   - so_luong_trung      : giữ cho tương thích với UI cũ (luôn = 0 vì đã chuyển sang UPDATE)
        res.status(200).json({
            so_luong_thanh_cong: so_luong_thanh_cong,
            so_luong_di_chuyen:  so_luong_di_chuyen,
            danh_sach_di_chuyen: danh_sach_di_chuyen,
            so_luong_trung:      so_luong_trung,
            danh_sach_trung:     danh_sach_trung
        });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("❌ Lỗi crash luồng xử lý dữ liệu Excel:", err.message);
        res.status(500).json({ error: "Lỗi hệ thống CSDL: " + err.message });
    } finally {
        client.release();
    }
});
// THÊM VÀO FILE: backend/routes/thietbi2.js

// API: Lấy danh sách toàn bộ thiết bị con trực thuộc một mã máy cha (Phục vụ Accordion Tree-view)
router.get('/danh-sach-con/:ma_cha', async (req, res) => {
    try {
        const query = `
            select DISTINCT ON (t.ma_thiet_bi)
                   t.ma_thiet_bi, t.ten_thiet_bi, t.hang_san_xuat, COALESCE(k.ten_khoa, t.ma_khoa) as ten_khoa, t.trang_thai,
                   t.ma_vach, t.the_tai_san, t.don_vi_tinh, t.ngay_su_dung, t.ngay_tinh_khau_hao, t.model, t.serial_number
            from thiet_bi t
            left join khoa_phong k on lower(trim(t.ma_khoa)) = lower(trim(k.ma_khoa))
            where t.ma_thiet_bi_cha = $1
            order by t.ma_thiet_bi asc
        `;
        const result = await pool.query(query, [req.params.ma_cha]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).send("Lỗi trích xuất cây cấu trúc thiết bị con");
    }
});

router.delete('/xoa-vật-ly/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query(`DELETE FROM public.lich_bao_tri_sua_chua_doi_tac WHERE ma_thiet_bi = $1 OR ma_thiet_bi IN (SELECT ma_thiet_bi FROM thiet_bi WHERE ma_thiet_bi_cha = $1)`, [id]);
        await pool.query(`DELETE FROM public.nhat_ky_sua_chua WHERE ma_thiet_bi = $1 OR ma_thiet_bi IN (SELECT ma_thiet_bi FROM thiet_bi WHERE ma_thiet_bi_cha = $1)`, [id]);
        await pool.query(`DELETE FROM public.thiet_bi WHERE ma_thiet_bi_cha = $1`, [id]);
        const result = await pool.query(`DELETE FROM public.thiet_bi WHERE ma_thiet_bi = $1`, [id]);
        if (result.rowCount === 0) return res.status(404).send('Không tìm thấy thiết bị');
        res.status(200).json({ message: "Xóa vĩnh viễn tài sản thành công." });
    } catch (err) { res.status(500).send("Lỗi: " + err.message); }
});

// =========================================================================
// API BỔ SUNG: PHÂN HỆ QUẢN LÝ VẬT TƯ TIÊU HAO ĐI KÈM THIẾT BỊ Y TẾ
// =========================================================================

// 1. Lấy danh sách vật tư đã được cấp phát cho một thiết bị cụ thể
router.get('/vat-tu-lien-ket/:ma_tb', async (req, res) => {
    try {
        const query = `
            select tvt.id, tvt.ma_vat_tu, vt.ten_vat_tu, tvt.so_luong_cap, 
                   vt.so_luong_ton, vt.don_vi_tinh, to_char(tvt.han_su_dung, 'DD/MM/YYYY') as han_su_dung,
                   to_char(tvt.ngay_cap_phat, 'DD/MM/YYYY') as ngay_cap_phat
            from public.thiet_bi_vat_tu tvt
            join public.vat_tu vt on lower(trim(tvt.ma_vat_tu)) = lower(trim(vt.ma_vat_tu))
            where tvt.ma_thiet_bi = $1
            order BY tvt.id DESC
        `;
        const result = await pool.query(query, [req.params.ma_tb]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).send("Lỗi trích xuất danh sách cấp phát vật tư: " + err.message);
    }
});

// 2. Cấp phát (Thêm liên kết) vật tư vào thiết bị (Tự động trừ tồn kho, lấy hạn dùng từ lô nhập và ghi lịch sử xuất)
router.post('/vat-tu-lien-ket/them', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ma_thiet_bi, ma_vat_tu, so_luong_cap, han_su_dung } = req.body;
        if (!ma_thiet_bi || !ma_vat_tu) return res.status(400).send("Thiếu thông tin mã thiết bị hoặc mã vật tư.");

        const qtyToCap = parseInt(so_luong_cap) || 1;
        if (qtyToCap <= 0) return res.status(400).send("Số lượng cấp phát phải lớn hơn 0.");

        await client.query('BEGIN');

        // 1. Kiểm tra tồn kho vật tư trong kho (public.vat_tu)
        const vtRes = await client.query(`SELECT ma_vat_tu, ten_vat_tu, so_luong_ton FROM public.vat_tu WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) FOR UPDATE`, [ma_vat_tu]);
        if (vtRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).send("Không tìm thấy mã vật tư trong kho.");
        }
        const vatTuObj = vtRes.rows[0];
        if (vatTuObj.so_luong_ton < qtyToCap) {
            await client.query('ROLLBACK');
            return res.status(400).send(`Số lượng tồn kho không đủ! (Còn tồn: ${vatTuObj.so_luong_ton}, yêu cầu: ${qtyToCap})`);
        }

        // 2. Tìm mốc hạn sử dụng từ lô nhập kho gần nhất trong public.lich_su_nhap nếu người dùng không chọn
        let finalExpiry = han_su_dung || null;
        if (!finalExpiry) {
            const lotRes = await client.query(
                `SELECT han_su_dung FROM public.lich_su_nhap WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) AND han_su_dung IS NOT NULL ORDER BY han_su_dung ASC, ngay_nhap DESC LIMIT 1`,
                [ma_vat_tu]
            );
            if (lotRes.rows.length > 0 && lotRes.rows[0].han_su_dung) {
                finalExpiry = lotRes.rows[0].han_su_dung;
            }
        }

        // 3. Tìm khoa phòng sử dụng của thiết bị y tế từ public.thiet_bi
        const tbRes = await client.query(`SELECT ma_khoa FROM public.thiet_bi WHERE lower(trim(ma_thiet_bi)) = lower(trim($1))`, [ma_thiet_bi]);
        let maKhoaPhong = (tbRes.rows.length > 0 && tbRes.rows[0].ma_khoa) ? tbRes.rows[0].ma_khoa : null;
        if (maKhoaPhong) {
            const kpCheck = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE lower(trim(ma_khoa)) = lower(trim($1))', [maKhoaPhong]);
            if (kpCheck.rows.length === 0) maKhoaPhong = null;
        }
        if (!maKhoaPhong) {
            const kpDefault = await client.query('SELECT ma_khoa FROM public.khoa_phong LIMIT 1');
            maKhoaPhong = kpDefault.rows.length > 0 ? kpDefault.rows[0].ma_khoa : 'KHOA_MAC_DINH';
        }


        // 4. Trừ số lượng tồn kho trong public.vat_tu
        await client.query(`UPDATE public.vat_tu SET so_luong_ton = so_luong_ton - $1 WHERE lower(trim(ma_vat_tu)) = lower(trim($2))`, [qtyToCap, ma_vat_tu]);

        // 5. Ghi nhật ký xuất kho vào public.lich_su_xuat (Ghi nhận thời gian xuất ngay_xuat = NOW())
        await client.query(
            `INSERT INTO public.lich_su_xuat (ma_vat_tu, so_luong, ma_khoa_phong, ngay_xuat) VALUES ($1, $2, $3, NOW())`,
            [vatTuObj.ma_vat_tu, qtyToCap, maKhoaPhong]
        );

        // 6. Cập nhật hoặc thêm mới thông tin cấp phát vào public.thiet_bi_vat_tu
        const queryTbvt = `
            INSERT INTO public.thiet_bi_vat_tu (ma_thiet_bi, ma_vat_tu, so_luong_cap, han_su_dung, ngay_cap_phat)
            VALUES ($1, $2, $3, $4, CURRENT_DATE)
            ON CONFLICT (ma_thiet_bi, ma_vat_tu) 
            DO UPDATE SET 
                so_luong_cap = thiet_bi_vat_tu.so_luong_cap + EXCLUDED.so_luong_cap,
                han_su_dung = COALESCE(EXCLUDED.han_su_dung, thiet_bi_vat_tu.han_su_dung),
                ngay_cap_phat = CURRENT_DATE
        `;
        await client.query(queryTbvt, [ma_thiet_bi, vatTuObj.ma_vat_tu, qtyToCap, finalExpiry]);

        await client.query('COMMIT');
        res.status(200).send("Đã cấp phát vật tư và tự động trừ kho, ghi lịch sử xuất thành công.");
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi xử lý cấp phát vật tư: " + err.message);
    } finally {
        client.release();
    }
});

// 3. Hủy cấp phát (Xóa liên kết) vật tư ra khỏi máy (Tự động hoàn lại số lượng tồn kho)
router.delete('/vat-tu-lien-ket/xoa/:ma_tb/:ma_vt', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ma_tb, ma_vt } = req.params;
        await client.query('BEGIN');

        // 1. Lấy số lượng đã cấp phát hiện tại
        const tbvtRes = await client.query(
            `SELECT so_luong_cap FROM public.thiet_bi_vat_tu WHERE lower(trim(ma_thiet_bi)) = lower(trim($1)) AND lower(trim(ma_vat_tu)) = lower(trim($2))`,
            [ma_tb, ma_vt]
        );

        if (tbvtRes.rows.length > 0) {
            const qtyAllocated = tbvtRes.rows[0].so_luong_cap || 0;
            // 2. Hoàn lại số lượng tồn kho trong public.vat_tu
            if (qtyAllocated > 0) {
                await client.query(`UPDATE public.vat_tu SET so_luong_ton = so_luong_ton + $1 WHERE lower(trim(ma_vat_tu)) = lower(trim($2))`, [qtyAllocated, ma_vt]);
            }
            // 3. Xóa liên kết trong public.thiet_bi_vat_tu
            await client.query(`DELETE FROM public.thiet_bi_vat_tu WHERE lower(trim(ma_thiet_bi)) = lower(trim($1)) AND lower(trim(ma_vat_tu)) = lower(trim($2))`, [ma_tb, ma_vt]);
        }

        await client.query('COMMIT');
        res.status(200).send("Đã thu hồi vật tư ra khỏi thiết bị và hoàn trả tồn kho thành công.");
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi hủy cấp phát vật tư: " + err.message);
    } finally {
        client.release();
    }
});

// 4. Lấy toàn bộ danh mục vật tư hiện có trong kho phục vụ thanh chọn Dropdown (Kèm mốc hạn dùng lô nhập gần nhất)
router.get('/vat-tu-kho/tat-ca', async (req, res) => {
    try {
        const query = `
            SELECT vt.ma_vat_tu, vt.ten_vat_tu, vt.don_vi_tinh, vt.so_luong_ton,
                   (SELECT to_char(lsn.han_su_dung, 'YYYY-MM-DD') 
                    FROM public.lich_su_nhap lsn 
                    WHERE lower(trim(lsn.ma_vat_tu)) = lower(trim(vt.ma_vat_tu)) AND lsn.han_su_dung IS NOT NULL 
                    ORDER BY lsn.han_su_dung ASC, lsn.ngay_nhap DESC LIMIT 1) as han_su_dung_lo
            FROM public.vat_tu vt 
            ORDER BY vt.ten_vat_tu ASC
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).send("Lỗi tải danh mục kho vật tư.");
    }
});

// 5. Cấp phát lại (Tái cấp phát) một loại vật tư cho thiết bị
router.post('/vat-tu-lien-ket/cap-phat-lai', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ma_thiet_bi, ma_vat_tu } = req.body;
        if (!ma_thiet_bi || !ma_vat_tu) {
            return res.status(400).send("Thiếu thông tin mã thiết bị hoặc mã vật tư.");
        }

        await client.query('BEGIN');

        // 1. Kiểm tra cấu hình cấp phát hiện có để lấy so_luong_cap
        const tbvtRes = await client.query(
            `SELECT so_luong_cap FROM public.thiet_bi_vat_tu WHERE lower(trim(ma_thiet_bi)) = lower(trim($1)) AND lower(trim(ma_vat_tu)) = lower(trim($2))`,
            [ma_thiet_bi, ma_vat_tu]
        );
        if (tbvtRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).send("Vật tư này chưa được liên kết/cấp phát với thiết bị.");
        }
        const qtyToCap = tbvtRes.rows[0].so_luong_cap || 0;
        if (qtyToCap <= 0) {
            await client.query('ROLLBACK');
            return res.status(400).send("Số lượng cấp phát thiết lập hiện tại bằng 0.");
        }

        // 2. Kiểm tra tồn kho vật tư
        const vtRes = await client.query(
            `SELECT so_luong_ton, ten_vat_tu FROM public.vat_tu WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) FOR UPDATE`,
            [ma_vat_tu]
        );
        if (vtRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).send("Không tìm thấy mã vật tư trong kho.");
        }
        const { so_luong_ton, ten_vat_tu } = vtRes.rows[0];
        if (so_luong_ton < qtyToCap) {
            await client.query('ROLLBACK');
            return res.status(400).send(`Số lượng tồn kho không đủ! (Còn tồn: ${so_luong_ton}, yêu cầu cấp phát lại: ${qtyToCap})`);
        }

        // 3. Tìm mốc hạn sử dụng từ lô nhập kho gần nhất
        const lotRes = await client.query(
            `SELECT han_su_dung FROM public.lich_su_nhap WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) AND han_su_dung IS NOT NULL ORDER BY han_su_dung ASC, ngay_nhap DESC LIMIT 1`,
            [ma_vat_tu]
        );
        const finalExpiry = lotRes.rows.length > 0 ? lotRes.rows[0].han_su_dung : null;

        // 4. Tìm khoa phòng sử dụng của thiết bị y tế
        const tbRes = await client.query(`SELECT ma_khoa FROM public.thiet_bi WHERE lower(trim(ma_thiet_bi)) = lower(trim($1))`, [ma_thiet_bi]);
        let maKhoaPhong = (tbRes.rows.length > 0 && tbRes.rows[0].ma_khoa) ? tbRes.rows[0].ma_khoa : null;
        if (maKhoaPhong) {
            const kpCheck = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE lower(trim(ma_khoa)) = lower(trim($1))', [maKhoaPhong]);
            if (kpCheck.rows.length === 0) maKhoaPhong = null;
        }
        if (!maKhoaPhong) {
            const kpDefault = await client.query('SELECT ma_khoa FROM public.khoa_phong LIMIT 1');
            maKhoaPhong = kpDefault.rows.length > 0 ? kpDefault.rows[0].ma_khoa : 'KHOA_MAC_DINH';
        }


        // 5. Trừ số lượng tồn kho trong public.vat_tu
        await client.query(`UPDATE public.vat_tu SET so_luong_ton = so_luong_ton - $1 WHERE lower(trim(ma_vat_tu)) = lower(trim($2))`, [qtyToCap, ma_vat_tu]);

        // 6. Ghi nhật ký xuất kho vào public.lich_su_xuat
        await client.query(
            `INSERT INTO public.lich_su_xuat (ma_vat_tu, so_luong, ma_khoa_phong, ngay_xuat) VALUES ($1, $2, $3, NOW())`,
            [ma_vat_tu, qtyToCap, maKhoaPhong]
        );

        // 7. Cập nhật ngày cấp phát và hạn sử dụng trong public.thiet_bi_vat_tu
        await client.query(
            `UPDATE public.thiet_bi_vat_tu SET ngay_cap_phat = CURRENT_DATE, han_su_dung = $1 WHERE lower(trim(ma_thiet_bi)) = lower(trim($2)) AND lower(trim(ma_vat_tu)) = lower(trim($3))`,
            [finalExpiry, ma_thiet_bi, ma_vat_tu]
        );

        await client.query('COMMIT');
        res.status(200).send("Cấp phát lại vật tư thành công!");
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi xử lý cấp phát lại vật tư: " + err.message);
    } finally {
        client.release();
    }
});

// 6. Cấp phát lại tất cả vật tư đã liên kết của một thiết bị y tế
router.post('/vat-tu-lien-ket/cap-phat-lai-tat-ca', async (req, res) => {
    const client = await pool.connect();
    try {
        const { ma_thiet_bi } = req.body;
        if (!ma_thiet_bi) {
            return res.status(400).send("Thiếu thông tin mã thiết bị.");
        }

        await client.query('BEGIN');

        // 1. Lấy toàn bộ danh sách vật tư đã được cấp phát cho thiết bị này
        const linkedRes = await client.query(
            `SELECT ma_vat_tu, so_luong_cap FROM public.thiet_bi_vat_tu WHERE lower(trim(ma_thiet_bi)) = lower(trim($1))`,
            [ma_thiet_bi]
        );

        if (linkedRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).send("Thiết bị này chưa được liên kết/cấp phát bất kỳ vật tư nào.");
        }

        // 2. Tìm khoa phòng của thiết bị
        const tbRes = await client.query(`SELECT ma_khoa FROM public.thiet_bi WHERE lower(trim(ma_thiet_bi)) = lower(trim($1))`, [ma_thiet_bi]);
        let maKhoaPhong = (tbRes.rows.length > 0 && tbRes.rows[0].ma_khoa) ? tbRes.rows[0].ma_khoa : null;
        if (maKhoaPhong) {
            const kpCheck = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE lower(trim(ma_khoa)) = lower(trim($1))', [maKhoaPhong]);
            if (kpCheck.rows.length === 0) maKhoaPhong = null;
        }
        if (!maKhoaPhong) {
            const kpDefault = await client.query('SELECT ma_khoa FROM public.khoa_phong LIMIT 1');
            maKhoaPhong = kpDefault.rows.length > 0 ? kpDefault.rows[0].ma_khoa : 'KHOA_MAC_DINH';
        }


        // 3. Thực hiện vòng lặp kiểm tra và trừ kho cho từng vật tư
        for (const item of linkedRes.rows) {
            const { ma_vat_tu, so_luong_cap } = item;
            const qtyToCap = so_luong_cap || 0;
            if (qtyToCap <= 0) continue;

            // Kiểm tra tồn kho
            const vtRes = await client.query(
                `SELECT so_luong_ton, ten_vat_tu FROM public.vat_tu WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) FOR UPDATE`,
                [ma_vat_tu]
            );
            if (vtRes.rows.length === 0) {
                await client.query('ROLLBACK');
                return res.status(404).send(`Không tìm thấy mã vật tư [${ma_vat_tu}] trong kho.`);
            }
            const { so_luong_ton, ten_vat_tu } = vtRes.rows[0];
            if (so_luong_ton < qtyToCap) {
                await client.query('ROLLBACK');
                return res.status(400).send(`Vật tư [${ten_vat_tu}] không đủ tồn kho để cấp phát lại! (Còn tồn: ${so_luong_ton}, yêu cầu: ${qtyToCap})`);
            }

            // Tìm mốc hạn sử dụng từ lô nhập kho gần nhất
            const lotRes = await client.query(
                `SELECT han_su_dung FROM public.lich_su_nhap WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) AND han_su_dung IS NOT NULL ORDER BY han_su_dung ASC, ngay_nhap DESC LIMIT 1`,
                [ma_vat_tu]
            );
            const finalExpiry = lotRes.rows.length > 0 ? lotRes.rows[0].han_su_dung : null;

            // Trừ tồn kho
            await client.query(`UPDATE public.vat_tu SET so_luong_ton = so_luong_ton - $1 WHERE lower(trim(ma_vat_tu)) = lower(trim($2))`, [qtyToCap, ma_vat_tu]);

            // Ghi nhật ký xuất kho
            await client.query(
                `INSERT INTO public.lich_su_xuat (ma_vat_tu, so_luong, ma_khoa_phong, ngay_xuat) VALUES ($1, $2, $3, NOW())`,
                [ma_vat_tu, qtyToCap, maKhoaPhong]
            );

            // Cập nhật thiet_bi_vat_tu
            await client.query(
                `UPDATE public.thiet_bi_vat_tu SET ngay_cap_phat = CURRENT_DATE, han_su_dung = $1 WHERE lower(trim(ma_thiet_bi)) = lower(trim($2)) AND lower(trim(ma_vat_tu)) = lower(trim($3))`,
                [finalExpiry, ma_thiet_bi, ma_vat_tu]
            );
        }

        await client.query('COMMIT');
        res.status(200).send("Cấp phát lại tất cả vật tư thành công!");
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).send("Lỗi xử lý cấp phát lại toàn bộ: " + err.message);
    } finally {
        client.release();
    }
});

// Alias: cho phép gọi POST /api/thietbi/import-bulk (spec mới) mà không cần
// đổi frontend. Reuse chính xác handler /import-excel bên trên qua router stack.
router.post('/import-bulk', (req, res, next) => {
    req.url = '/import-excel';
    router.handle(req, res, next);
});

module.exports = router;