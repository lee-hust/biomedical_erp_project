import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import pool = require('./config/db');
import cron from 'node-cron';
import http from 'http';
import { Server } from 'socket.io';

const app = express();
const port = process.env.PORT || 3000;

// Tạo HTTP Server bọc Express app
const server = http.createServer(app);

// Khởi tạo Socket.io Server
const io = new Server(server, {
    cors: {
        origin: "*", // Cho phép mọi nguồn gốc kết nối (trong dev)
        methods: ["GET", "POST"]
    }
});

// Lưu trữ đối tượng io vào Express app để các router khác gọi được
app.set('io', io);

io.on('connection', (socket) => {
    console.log(`🔌 [SOCKET.IO] Có người dùng kết nối: ${socket.id}`);
    
    // Gửi lời chào khi kết nối thành công
    socket.emit('thong_bao_he_thong', { message: 'Kết nối thành công với Máy chủ Real-time ERP!' });

    socket.on('disconnect', () => {
        console.log(`❌ [SOCKET.IO] Người dùng ngắt kết nối: ${socket.id}`);
    });
});

// Thiết lập tiến trình tự động quét CSDL vào lúc 00:00 hàng đêm
cron.schedule('0 0 * * *', async () => {
    console.log("⏰ [CRON JOB] Đang thực thi quét tự động cập nhật trạng thái kiểm định thiết bị y tế...");
    try {
        await pool.query('CALL public.sp_quet_trang_thai_kiem_dinh_hang_ngay()');
        console.log("✅ [CRON JOB] Đã cập nhật trạng thái kiểm định ngày mới thành công!");
    } catch (err: any) {
        console.error("❌ [CRON JOB] Lỗi thực thi quét trạng thái tự động:", err.message);
    }
});

// Thiết lập tiến trình tự động cấp phát lại vật tư tiêu hao đi kèm thiết bị vào 00:00 ngày đầu tiên mỗi tháng
cron.schedule('0 0 1 * *', async () => {
    console.log("⏰ [CRON JOB] Đang tự động cấp phát lại vật tư tiêu hao định kỳ hàng tháng...");
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Lấy toàn bộ danh sách liên kết vật tư thiết bị
        const resLinked = await client.query('SELECT ma_thiet_bi, ma_vat_tu, so_luong_cap FROM public.thiet_bi_vat_tu');

        for (const row of resLinked.rows) {
            const { ma_thiet_bi, ma_vat_tu, so_luong_cap } = row;
            const qtyToCap = so_luong_cap || 0;
            if (qtyToCap <= 0) continue;

            // Kiểm tra tồn kho của vật tư
            const vtRes = await client.query(
                `SELECT so_luong_ton, ten_vat_tu FROM public.vat_tu WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) FOR UPDATE`,
                [ma_vat_tu]
            );
            if (vtRes.rows.length > 0) {
                const { so_luong_ton, ten_vat_tu } = vtRes.rows[0];
                if (so_luong_ton >= qtyToCap) {
                    // Tìm mốc hạn sử dụng từ lô nhập kho gần nhất
                    const lotRes = await client.query(
                        `SELECT han_su_dung FROM public.lich_su_nhap WHERE lower(trim(ma_vat_tu)) = lower(trim($1)) AND han_su_dung IS NOT NULL ORDER BY han_su_dung ASC, ngay_nhap DESC LIMIT 1`,
                        [ma_vat_tu]
                    );
                    const finalExpiry = lotRes.rows.length > 0 ? lotRes.rows[0].han_su_dung : null;

                    // Tìm khoa phòng thiết bị
                    const tbRes = await client.query(`SELECT ma_khoa FROM public.thiet_bi WHERE lower(trim(ma_thiet_bi)) = lower(trim($1))`, [ma_thiet_bi]);
                    let maKhoa = (tbRes.rows.length > 0 && tbRes.rows[0].ma_khoa) ? tbRes.rows[0].ma_khoa : null;
                    if (maKhoa) {
                        const kpCheck = await client.query('SELECT ma_khoa FROM public.khoa_phong WHERE lower(trim(ma_khoa)) = lower(trim($1))', [maKhoa]);
                        if (kpCheck.rows.length === 0) maKhoa = null;
                    }
                    if (!maKhoa) {
                        const kpDefault = await client.query('SELECT ma_khoa FROM public.khoa_phong LIMIT 1');
                        maKhoa = kpDefault.rows.length > 0 ? kpDefault.rows[0].ma_khoa : 'KHOA_MAC_DINH';
                    }

                    // Trừ tồn kho
                    await client.query(`UPDATE public.vat_tu SET so_luong_ton = so_luong_ton - $1 WHERE lower(trim(ma_vat_tu)) = lower(trim($2))`, [qtyToCap, ma_vat_tu]);

                    // Ghi lịch sử xuất
                    await client.query(
                        `INSERT INTO public.lich_su_xuat (ma_vat_tu, so_luong, ma_khoa_phong, ngay_xuat) VALUES ($1, $2, $3, NOW())`,
                        [ma_vat_tu, qtyToCap, maKhoa]
                    );

                    // Cập nhật ngày cấp phát mới và hạn sử dụng
                    await client.query(
                        `UPDATE public.thiet_bi_vat_tu SET ngay_cap_phat = CURRENT_DATE, han_su_dung = $1 WHERE lower(trim(ma_thiet_bi)) = lower(trim($2)) AND lower(trim(ma_vat_tu)) = lower(trim($3))`,
                        [finalExpiry, ma_thiet_bi, ma_vat_tu]
                    );
                    console.log(`✅ [CRON] Tự động cấp phát lại thành công: Thiết bị ${ma_thiet_bi}, Vật tư ${ma_vat_tu}, SL: ${qtyToCap}`);
                } else {
                    console.warn(`⚠️ [CRON] Không đủ tồn kho để tự động cấp phát lại: Thiết bị ${ma_thiet_bi}, Vật tư [${ten_vat_tu}] (Yêu cầu: ${qtyToCap}, Tồn: ${so_luong_ton})`);
                }
            } else {
                console.warn(`⚠️ [CRON] Không tìm thấy vật tư [${ma_vat_tu}] trong kho khi tự động cấp phát lại.`);
            }
        }
        await client.query('COMMIT');
        console.log("✅ [CRON JOB] Đã hoàn thành tự động cấp phát lại vật tư hàng tháng!");
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error("❌ [CRON JOB] Lỗi tự động cấp phát lại vật tư:", err.message);
    } finally {
        client.release();
    }
});

app.get('/favicon.ico', (req: Request, res: Response) => {
    res.status(204).end();
});

app.use(cors());

// Tăng giới hạn dung lượng tiếp nhận gói tin JSON chứa chuỗi ảnh Base64 lên 50MB
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.use(express.static(path.join(process.cwd(), '../frontend')));

// 1. NẠP CÁC BỘ ĐỊNH TUYẾN (ROUTERS) PHÂN TÁCH VÀO HỆ THỐNG
const thietBiRouter = require('./routes/thietbi');
const vattuRouter = require('./routes/vattu');
const dashboardRouter = require('./routes/dashboard');
const vattuTieuHaoRouter = require('./routes/vattu_tieuhao');
const baotriRouter = require('./routes/baotri');
const sinhMaRouter = require('./routes/sinhmavattu');
const qrcodeRoute = require('./routes/qrcode');
const authModule = require('./routes/auth');
const phauthuatRouter = require('./routes/phauthuat');

// 2. GẮN TIỀN TỐ ĐƯỜNG DẪN (PREFIX URL) CHO TỪNG NHÓM
app.use('/api/thietbi', thietBiRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/vattu', vattuRouter);
app.use('/api/vattu', vattuTieuHaoRouter);
app.use('/api/baotri', baotriRouter);
app.use('/api/sinhma', sinhMaRouter);
app.use('/api/qrcode', qrcodeRoute);
app.use('/api/auth', authModule.router);
app.use('/api/phauthuat', phauthuatRouter);

// tuyến đường gốc chuyển hướng tự động vào trang tổng quan
app.get('/', (req: Request, res: Response) => {
    res.sendFile(path.join(process.cwd(), '../frontend/index.html'));
});

server.listen(port, () => {
    console.log(`[erp system] máy chủ dữ liệu đã bật thành công tại cổng: http://localhost:${port}`);
});

// truy cập trực tiếp file HTML mà không cần gõ .html
app.get('/:page', (req: Request, res: Response) => {
    const page = req.params.page;
    res.sendFile(path.join(process.cwd(), `../frontend/pages/${page}.html`));
});
