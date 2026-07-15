const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../config/db');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET || 'biomedical_erp_jwt_secret_key_2024';

// =========================================================================
// CAPTCHA — kho lưu tạm thời để chống bot đăng ký tự động
// -------------------------------------------------------------------------
// Kiểu: Map<string, { answer: string, expiresAt: number }>
// Vòng đời: 5 phút. SINGLE-USE — sau khi verify (đúng hay sai) đều xóa entry
// để chặn brute-force / replay attack trong TTL window.
// Không dùng Redis vì phạm vi hiện tại là single-node dev; muốn scale nhiều
// node thì chuyển state này sang store phân tán.
// =========================================================================
const _captchaStore = new Map();
const CAPTCHA_TTL_MS = 5 * 60 * 1000; // 5 phút

// Sweeper: dọn entry hết hạn mỗi 60 giây để Map không phình vô hạn.
// .unref() → không giữ event loop mở khi shutdown.
setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of _captchaStore.entries()) {
        if (entry.expiresAt <= now) _captchaStore.delete(id);
    }
}, 60 * 1000).unref();

/** Sinh 1 phép tính đơn giản: +/-/×. Kết quả luôn ≥ 0 và ≤ 25 cho dễ tính. */
function _sinh_captcha_moi() {
    const a = Math.floor(Math.random() * 9) + 1;   // 1..9
    const b = Math.floor(Math.random() * 9) + 1;   // 1..9
    const ops = ['+', '-', '×'];
    const op = ops[Math.floor(Math.random() * ops.length)];

    let question, answer;
    if (op === '+') {
        question = `${a} + ${b}`;
        answer = a + b;
    } else if (op === '-') {
        // Luôn ép a ≥ b để không sinh kết quả âm
        const [x, y] = a >= b ? [a, b] : [b, a];
        question = `${x} - ${y}`;
        answer = x - y;
    } else {
        // Giới hạn phép nhân trong 1..5 để kết quả max = 25 (không cần bấm máy)
        const x = Math.min(a, 5);
        const y = Math.min(b, 5);
        question = `${x} × ${y}`;
        answer = x * y;
    }
    return { question, answer: String(answer) };
}

/**
 * Verify 1 lượt captcha. LUÔN xóa entry sau khi lookup (single-use pattern) —
 * kể cả khi trả lời sai — để chặn brute-force 1 mã tồn tại nhiều lần.
 * Trả { ok: true } hoặc { ok: false, reason: '...' }.
 */
function _verify_captcha(captchaId, captchaAnswer) {
    if (!captchaId || captchaAnswer == null) {
        return { ok: false, reason: 'missing' };
    }
    const entry = _captchaStore.get(captchaId);
    if (!entry) {
        return { ok: false, reason: 'expired_or_invalid' };
    }
    // Xóa NGAY — trước cả kiểm tra đáp án — để đảm bảo single-use tuyệt đối.
    _captchaStore.delete(captchaId);

    if (entry.expiresAt < Date.now()) return { ok: false, reason: 'expired_or_invalid' };
    if (String(captchaAnswer).trim() !== entry.answer) return { ok: false, reason: 'wrong' };
    return { ok: true };
}

// API: PHÁT MÃ CAPTCHA MỚI (public — không cần token)
router.get('/captcha', (_req, res) => {
    const { question, answer } = _sinh_captcha_moi();
    const captchaId = crypto.randomUUID();
    _captchaStore.set(captchaId, {
        answer,
        expiresAt: Date.now() + CAPTCHA_TTL_MS
    });
    return res.json({ captchaId, question, ttlMs: CAPTCHA_TTL_MS });
});


// Truy vấn quyền hạn hợp nhất (bool_or) trên tất cả vai trò của một tài khoản.
// Gộp vai trò chính (quyen_han) và các vai trò phụ trong bảng nguoi_dung_vai_tro.
async function layQuyenHopNhat(userId, primaryRole) {
    // Sử dụng Prisma $queryRaw để tối ưu các truy vấn phức tạp / ghép bảng đặc thù
    return await prisma.$queryRaw`
        SELECT ma_chuc_nang,
               bool_or(xem)   AS xem,
               bool_or(ghi)   AS ghi,
               bool_or(duyet) AS duyet
        FROM public.phan_quyen
        WHERE vai_tro IN (
            SELECT vai_tro FROM public.nguoi_dung_vai_tro WHERE "nguoi_dung_id" = ${userId}
            UNION SELECT ${primaryRole}
        )
        GROUP BY ma_chuc_nang
    `;
}

// API: ĐĂNG NHẬP HỆ THỐNG
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        // 1. Kiểm tra tài khoản có tồn tại không (Sử dụng Prisma ORM)
        const user = await prisma.nguoi_dung.findUnique({
            where: { ten_dang_nhap: username.trim() }
        });
        if (!user) {
            return res.status(401).json({ error: "Tên đăng nhập hoặc mật khẩu không chính xác!" });
        }

        // 2. So sánh mật khẩu băm (Bcrypt)
        const checkPassword = await bcrypt.compare(password, user.mat_khau);
        if (!checkPassword) {
            return res.status(401).json({ error: "Tên đăng nhập hoặc mật khẩu không chính xác!" });
        }

        // 3. Khởi tạo mã Token JWT chứa thông tin quyền hạn (Hạn dùng 8 tiếng)
        const token = jwt.sign(
            { id: user.id, username: user.ten_dang_nhap, quyen: user.quyen_han },
            JWT_SECRET,
            { expiresIn: '8h' }
        );

        // Lấy danh sách quyền hạn HỢP NHẤT trên tất cả vai trò của tài khoản
        const permRes = { rows: await layQuyenHopNhat(user.id, user.quyen_han) };

        // 4. Trả về thành công cho Frontend lưu trữ
        res.status(200).json({
            message: "Đăng nhập thành công!",
            token: token,
            user: {
                ho_ten: user.ho_ten,
                chuc_vu: user.chuc_vu,
                quyen: user.quyen_han,
                ma_khoa: user.ma_khoa
            },
            permissions: permRes.rows
        });

    } catch (err) {
        console.error("Lỗi đăng nhập:", err);
        res.status(500).json({ error: "Lỗi máy chủ xử lý đăng nhập." });
    }
});

// =========================================================================
// API: ĐĂNG KÝ TÀI KHOẢN CÔNG KHAI (Self-registration)
// KHÔNG cần token. Bất kỳ ai vào trang login đều có thể tự tạo tài khoản.
// SECURITY-CRITICAL: Vai trò MẶC ĐỊNH bị KHOÁ CỨNG = 'NhanSu_BenhVien' — vai
// trò yếu nhất trong ma trận phân quyền, chỉ có quyền XEM cơ bản, KHÔNG có
// bất kỳ quyền GHI/DUYỆT nào. Client KHÔNG được phép chọn vai trò khi đăng
// ký — mọi field 'role' / 'quyen_han' / 'quyen' trong body đều bị bỏ qua.
// Muốn nâng cấp quyền phải qua Admin (endpoint /users/update-role).
// =========================================================================
router.post('/register', async (req, res) => {
    const client = await pool.connect();
    try {
        const { username, fullname, title, password, confirmPassword, captchaId, captchaAnswer } = req.body || {};

        // -------- CAPTCHA (chống bot) --------
        // Verify TRƯỚC mọi bước khác — kể cả validate — để tránh tiêu tốn CPU
        // (bcrypt.hash rất nặng) cho bot spam.
        const cap = _verify_captcha(captchaId, captchaAnswer);
        if (!cap.ok) {
            const msg = cap.reason === 'wrong'
                ? "Mã xác thực không đúng. Vui lòng thử lại với mã mới."
                : (cap.reason === 'missing'
                    ? "Vui lòng nhập mã xác thực (captcha)!"
                    : "Mã xác thực đã hết hạn hoặc không hợp lệ. Vui lòng lấy mã mới.");
            return res.status(400).json({ error: msg, captchaFailed: true });
        }

        // -------- VALIDATION --------
        const uname = (username || '').trim().toLowerCase();
        const fname = (fullname || '').trim();
        const cvu   = (title    || 'Nhân viên bệnh viện').trim();
        const pwd   = String(password || '');
        const pwd2  = String(confirmPassword || '');

        // Username: 3-30 ký tự, chỉ chữ thường / số / dấu chấm / gạch dưới
        if (!/^[a-z0-9._]{3,30}$/.test(uname)) {
            return res.status(400).json({ error: "Tên đăng nhập phải 3–30 ký tự, chỉ gồm chữ thường, số, dấu chấm hoặc gạch dưới!" });
        }
        if (fname.length < 2 || fname.length > 100) {
            return res.status(400).json({ error: "Họ và tên phải từ 2–100 ký tự!" });
        }
        if (pwd.length < 6) {
            return res.status(400).json({ error: "Mật khẩu phải có tối thiểu 6 ký tự!" });
        }
        if (pwd !== pwd2) {
            return res.status(400).json({ error: "Nhập lại mật khẩu không khớp!" });
        }
        if (cvu.length > 150) {
            return res.status(400).json({ error: "Chức vụ vượt quá độ dài cho phép!" });
        }

        // -------- KIỂM TRA TRÙNG --------
        const exists = await client.query(
            'SELECT id FROM public.nguoi_dung WHERE ten_dang_nhap = $1',
            [uname]
        );
        if (exists.rows.length > 0) {
            return res.status(409).json({ error: "Tên đăng nhập đã tồn tại. Vui lòng chọn tên khác!" });
        }

        // -------- KHOÁ CỨNG VAI TRÒ (KHÔNG lấy từ body) --------
        const QUYEN_HAN_MAC_DINH = 'NhanSu_BenhVien';

        // -------- INSERT (transaction để đồng bộ 2 bảng) --------
        await client.query('BEGIN');
        const hashPassword = await bcrypt.hash(pwd, 10);
        const insertRes = await client.query(
            `INSERT INTO public.nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, chuc_vu, quyen_han)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [uname, hashPassword, fname, cvu, QUYEN_HAN_MAC_DINH]
        );
        await client.query(
            `INSERT INTO public.nguoi_dung_vai_tro (nguoi_dung_id, vai_tro)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [insertRes.rows[0].id, QUYEN_HAN_MAC_DINH]
        );
        await client.query('COMMIT');

        return res.status(201).json({
            message: "Đăng ký tài khoản thành công! Bạn có thể đăng nhập ngay bây giờ.",
            username: uname,
            quyen_han: QUYEN_HAN_MAC_DINH
        });
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error("Lỗi self-register:", err);
        return res.status(500).json({ error: "Lỗi máy chủ xử lý đăng ký. Vui lòng thử lại sau." });
    } finally {
        client.release();
    }
});

// ==========================================
// THƯ VIỆN ĐỆM (MIDDLEWARE) BẢO VỆ CÁC API KHÁC
// ==========================================
function kiem_tra_token(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Lấy chuỗi sau chữ 'Bearer '

    if (!token) return res.status(401).json({ error: "Bạn chưa đăng nhập hệ thống!" });

    jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
        if (err) return res.status(403).json({ error: "Phiên làm việc hết hạn, vui lòng đăng nhập lại!" });
        req.user = decodedUser; // Đính dữ liệu user vào request
        next();
    });
}

// Middleware chặn quyền truy cập API
function chan_quyen_api(arrQuyenChoPhep) {
    return (req, res, next) => {
        if (!req.user || !arrQuyenChoPhep.includes(req.user.quyen)) {
            return res.status(403).json({ error: "Tài khoản của bạn không có thẩm quyền thực hiện thao tác này!" });
        }
        next();
    };
}

// API: LẤY MA TRẬN PHÂN QUYỀN (Yêu cầu quyền Admin)
router.get('/permissions', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM public.phan_quyen ORDER BY vai_tro, ma_chuc_nang');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// API: CẬP NHẬT MA TRẬN PHÂN QUYỀN (Yêu cầu quyền Admin)
router.post('/permissions', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { permissions } = req.body; // Mảng: [{ vai_tro, ma_chuc_nang, xem, ghi, duyet }, ...]

        if (!Array.isArray(permissions)) {
            return res.status(400).json({ error: "Dữ liệu phân quyền không hợp lệ!" });
        }

        // Phòng chống lỗi FK: upsert mọi mã chức năng do frontend gửi vào bảng master
        // chuc_nang trước khi ghi bảng phan_quyen (tránh vi phạm phan_quyen_ma_chuc_nang_fkey).
        const uniqueCodes = [...new Set(permissions.map(p => p.ma_chuc_nang).filter(Boolean))];
        for (const ma of uniqueCodes) {
            await client.query(
                `INSERT INTO public.chuc_nang (ma_chuc_nang, ten_chuc_nang)
                 VALUES ($1, $1)
                 ON CONFLICT (ma_chuc_nang) DO NOTHING`,
                [ma]
            );
        }

        // Xóa sạch cấu hình phân quyền cũ
        await client.query('DELETE FROM public.phan_quyen');

        // Bơm các bản ghi mới vào
        for (const p of permissions) {
            await client.query(
                `INSERT INTO public.phan_quyen (vai_tro, ma_chuc_nang, xem, ghi, duyet)
                 VALUES ($1, $2, $3, $4, $5)`,
                [p.vai_tro, p.ma_chuc_nang, p.xem, p.ghi, p.duyet]
            );
        }

        await client.query('COMMIT');
        res.json({ message: "Cập nhật ma trận phân quyền thành công!" });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Lỗi cập nhật phân quyền:", err);
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// API: LẤY DANH SÁCH TÀI KHOẢN NGƯỜI DÙNG (Yêu cầu quyền Admin)
// Trả kèm mảng vai_tros[] gộp cả vai trò chính + phụ để giao diện "Tài khoản đặc biệt" hiển thị đủ.
router.get('/users', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT u.id, u.ten_dang_nhap, u.ho_ten, u.chuc_vu, u.quyen_han,
                   COALESCE(
                       ARRAY(
                           SELECT DISTINCT v.vai_tro
                           FROM public.nguoi_dung_vai_tro v
                           WHERE v.nguoi_dung_id = u.id
                           UNION SELECT u.quyen_han
                       ),
                       ARRAY[u.quyen_han]
                   ) AS vai_tros
            FROM public.nguoi_dung u
            ORDER BY u.id
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// API: THAY ĐỔI VAI TRÒ CHÍNH CỦA NGƯỜI DÙNG (Yêu cầu quyền Admin)
router.post('/users/update-role', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { userId, role } = req.body;
        await client.query('UPDATE public.nguoi_dung SET quyen_han = $1 WHERE id = $2', [role, userId]);
        // Đảm bảo vai trò chính luôn có mặt trong bảng ghép
        await client.query(
            `INSERT INTO public.nguoi_dung_vai_tro (nguoi_dung_id, vai_tro)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [userId, role]
        );
        await client.query('COMMIT');
        res.json({ message: "Cập nhật vai trò người dùng thành công!" });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// API: LẤY DANH SÁCH VAI TRÒ CỦA MỘT TÀI KHOẢN (Yêu cầu quyền Admin)
router.get('/users/:id/roles', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    try {
        const userId = parseInt(req.params.id, 10);
        const userRes = await pool.query('SELECT id, quyen_han FROM public.nguoi_dung WHERE id = $1', [userId]);
        if (userRes.rows.length === 0) return res.status(404).json({ error: "Không tìm thấy tài khoản!" });
        const rolesRes = await pool.query(
            'SELECT vai_tro FROM public.nguoi_dung_vai_tro WHERE nguoi_dung_id = $1 ORDER BY vai_tro',
            [userId]
        );
        res.json({
            quyen_han: userRes.rows[0].quyen_han,
            vai_tros: rolesRes.rows.map(r => r.vai_tro)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// API: THIẾT LẬP DANH SÁCH VAI TRÒ CỦA MỘT TÀI KHOẢN (Tài khoản đặc biệt: 1 user ↔ nhiều vai trò)
router.post('/users/:id/roles', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const userId = parseInt(req.params.id, 10);
        const { roles } = req.body; // Mảng vai trò

        if (!Array.isArray(roles) || roles.length === 0) {
            return res.status(400).json({ error: "Danh sách vai trò không hợp lệ!" });
        }

        const userRes = await client.query('SELECT quyen_han FROM public.nguoi_dung WHERE id = $1', [userId]);
        if (userRes.rows.length === 0) return res.status(404).json({ error: "Không tìm thấy tài khoản!" });
        const primary = userRes.rows[0].quyen_han;

        // Vai trò chính luôn có mặt trong danh sách
        const uniqueRoles = [...new Set([primary, ...roles])];

        await client.query('DELETE FROM public.nguoi_dung_vai_tro WHERE nguoi_dung_id = $1', [userId]);
        for (const vai_tro of uniqueRoles) {
            await client.query(
                `INSERT INTO public.nguoi_dung_vai_tro (nguoi_dung_id, vai_tro) VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
                [userId, vai_tro]
            );
        }

        await client.query('COMMIT');
        res.json({ message: "Cập nhật danh sách vai trò tài khoản đặc biệt thành công!", vai_tros: uniqueRoles });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Lỗi cập nhật đa vai trò:", err);
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// API: TẠO TÀI KHOẢN NHÂN VIÊN MỚI (Yêu cầu quyền Admin)
router.post('/users/create', kiem_tra_token, chan_quyen_api(['Admin']), async (req, res) => {
    try {
        const { username, fullname, title, role, password } = req.body;

        if (!username || !fullname || !title || !role || !password) {
            return res.status(400).json({ error: "Vui lòng nhập đầy đủ thông tin!" });
        }

        const hashPassword = await bcrypt.hash(password, 10);

        // Kiểm tra xem tên đăng nhập đã được sử dụng chưa
        const exists = await pool.query('SELECT id FROM public.nguoi_dung WHERE ten_dang_nhap = $1', [username.trim()]);
        if (exists.rows.length > 0) {
            return res.status(400).json({ error: "Tên đăng nhập đã tồn tại!" });
        }

        const insertRes = await pool.query(
            `INSERT INTO public.nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, chuc_vu, quyen_han)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [username.trim(), hashPassword, fullname.trim(), title.trim(), role]
        );
        // Đồng bộ vai trò chính vào bảng ghép để hỗ trợ đa vai trò về sau
        await pool.query(
            `INSERT INTO public.nguoi_dung_vai_tro (nguoi_dung_id, vai_tro) VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [insertRes.rows[0].id, role]
        );
        res.json({ message: "Thêm tài khoản mới thành công!" });
    } catch (err) {
        console.error("Lỗi tạo tài khoản:", err);
        res.status(500).json({ error: err.message });
    }
});

// API: LẤY DANH SÁCH QUYỀN HẠN CỦA TÀI KHOẢN ĐANG ĐĂNG NHẬP (gộp mọi vai trò được gán)
router.get('/my-permissions', kiem_tra_token, async (req, res) => {
    try {
        const rows = await layQuyenHopNhat(req.user.id, req.user.quyen);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/setup-account', async (req, res) => {
    try {
        // Tự động băm mật khẩu '123456' bằng môi trường gốc của máy bạn
        const hashPassword = await bcrypt.hash('123456', 10);

        // Làm sạch bảng người dùng trước khi tạo mới
        await pool.query('DELETE FROM public.nguoi_dung');

        // Bơm 3 tài khoản chuẩn vào Database với mật khẩu vừa băm
        await pool.query(`
            INSERT INTO public.nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, chuc_vu, quyen_han)
            VALUES 
            ('an.nguyen', $1, 'Nguyễn Văn An', 'Quản trị viên hệ thống', 'Admin'),
            ('lanhdao.nguyen', $1, 'Nguyễn Thế Anh', 'Giám đốc bệnh viện', 'LanhDao'),
            ('binh.le', $1, 'Lê Hoàng Bình', 'Kỹ sư Thiết bị y tế', 'NhanVien')
        `, [hashPassword]);

        res.send("<h2 style='color: green; font-family: sans-serif; text-align: center; margin-top: 50px;'>✅ TẠO TÀI KHOẢN THÀNH CÔNG!<br>Hãy quay lại trang đăng nhập và dùng pass: 123456</h2>");
    } catch (err) {
        console.error("Lỗi setup:", err);
        res.status(500).send("Lỗi: " + err.message);
    }
});

module.exports = { router, kiem_tra_token, chan_quyen_api };