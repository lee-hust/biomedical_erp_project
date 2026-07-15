const pool = require('./db');
const bcrypt = require('bcryptjs');

async function runMigration() {
    console.log("🚀 Bắt đầu thực thi migration dữ liệu phân quyền theo từng Bộ phận chức năng...");
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Tạo bảng Danh mục Chức năng (12 Phân hệ)
        console.log("- Kiểm tra/Tạo bảng public.chuc_nang...");
        await client.query(`
            CREATE TABLE IF NOT EXISTS public.chuc_nang (
                ma_chuc_nang VARCHAR(50) PRIMARY KEY,
                ten_chuc_nang VARCHAR(100) NOT NULL
            );
        `);

        // 2. Tạo bảng Ma trận Phân quyền
        console.log("- Kiểm tra/Tạo bảng public.phan_quyen...");
        await client.query(`
            CREATE TABLE IF NOT EXISTS public.phan_quyen (
                vai_tro VARCHAR(50) NOT NULL,
                ma_chuc_nang VARCHAR(50) REFERENCES public.chuc_nang(ma_chuc_nang) ON DELETE CASCADE,
                xem BOOLEAN DEFAULT FALSE,
                ghi BOOLEAN DEFAULT FALSE,
                duyet BOOLEAN DEFAULT FALSE,
                PRIMARY KEY (vai_tro, ma_chuc_nang)
            );
        `);

        // 2b. Tạo bảng Người dùng (nếu chưa có)
        console.log("- Kiểm tra/Tạo bảng public.nguoi_dung...");
        await client.query(`
            CREATE TABLE IF NOT EXISTS public.nguoi_dung (
                id SERIAL PRIMARY KEY,
                ten_dang_nhap VARCHAR(100) UNIQUE NOT NULL,
                mat_khau VARCHAR(255) NOT NULL,
                ho_ten VARCHAR(200) NOT NULL,
                chuc_vu VARCHAR(200),
                quyen_han VARCHAR(50) NOT NULL DEFAULT 'NV_ThietBi',
                ma_khoa VARCHAR(50)
            );
        `);

        // 2c. Tạo bảng ghép Người dùng ↔ Vai trò (Hỗ trợ 1 user đảm nhiệm nhiều vai trò)
        console.log("- Kiểm tra/Tạo bảng public.nguoi_dung_vai_tro...");
        await client.query(`
            CREATE TABLE IF NOT EXISTS public.nguoi_dung_vai_tro (
                nguoi_dung_id INTEGER NOT NULL REFERENCES public.nguoi_dung(id) ON DELETE CASCADE,
                vai_tro VARCHAR(50) NOT NULL,
                PRIMARY KEY (nguoi_dung_id, vai_tro)
            );
        `);

        // 3. Chèn/Cập nhật danh sách 12 chức năng
        console.log("- Đồng bộ 12 phân hệ chức năng hệ thống...");
        const chucNangs = [
            ['DANG_NHAP', 'Đăng nhập & Xác thực'],
            ['DASHBOARD', 'Tổng quan & Dashboard'],
            ['DANH_SACH_TB', 'Danh sách Thiết bị'],
            ['CHI_TIET_TB', 'Hồ sơ Chi tiết thiết bị & Vật tư máy'],
            ['LICH_BAO_TRI', 'Lịch bảo trì Calendar'],
            ['NHA_CUNG_CAP', 'Đánh giá Nhà cung cấp'],
            ['THUE_NGOAI', 'Thuê ngoài sửa chữa'],
            ['GIAM_SAT_KD', 'Giám sát & Kiểm định'],
            ['TAI_OCR', 'Tải tệp kiểm định (OCR)'],
            ['NHAP_EXCEL', 'Nhập dữ liệu từ Excel'],
            ['BAN_DO_2D', 'Bản đồ Định vị 2D'],
            ['PHAU_THUAT', 'Điều phối Ca Phẫu thuật'],
            ['QR_CODE', 'Tra cứu Mã QR thiết bị']
        ];

        for (const [ma, ten] of chucNangs) {
            await client.query(`
                INSERT INTO public.chuc_nang (ma_chuc_nang, ten_chuc_nang)
                VALUES ($1, $2)
                ON CONFLICT (ma_chuc_nang) DO UPDATE SET ten_chuc_nang = $2;
            `, [ma, ten]);
        }

        // 4. Reset cấu hình phân quyền cũ
        console.log("- Thiết lập cấu hình quyền mặc định cho 9 nhóm vai trò bộ phận...");
        await client.query(`DELETE FROM public.phan_quyen;`);

        // Ma trận quyền mặc định
        const defaultPermissions = [];

        // Helper để thiết lập nhanh quyền cho một vai trò đối với 12 chức năng
        // schema: { feature: [xem, ghi, duyet] }
        const defineRolePerms = (role, schema) => {
            chucNangs.forEach(([ma]) => {
                const [r, w, a] = schema[ma] || [false, false, false];
                defaultPermissions.push([role, ma, r, w, a]);
            });
        };

        // A. ADMIN: Toàn quyền mọi phân hệ
        defineRolePerms('Admin', {
            DANG_NHAP: [true, true, true], DASHBOARD: [true, true, true], DANH_SACH_TB: [true, true, true],
            CHI_TIET_TB: [true, true, true], LICH_BAO_TRI: [true, true, true], NHA_CUNG_CAP: [true, true, true],
            THUE_NGOAI: [true, true, true], GIAM_SAT_KD: [true, true, true], TAI_OCR: [true, true, true],
            NHAP_EXCEL: [true, true, true], BAN_DO_2D: [true, true, true], PHAU_THUAT: [true, true, true],
            QR_CODE: [true, true, true]
        });

        // B. BAN LÃNH ĐẠO (LanhDao): Chỉ xem & duyệt (báo cáo, KPI, phê duyệt ngân sách...)
        defineRolePerms('LanhDao', {
            DANG_NHAP: [true, false, false], DASHBOARD: [true, false, true], DANH_SACH_TB: [true, false, false],
            CHI_TIET_TB: [true, false, true], LICH_BAO_TRI: [true, false, false], NHA_CUNG_CAP: [true, false, true],
            THUE_NGOAI: [true, false, true], GIAM_SAT_KD: [true, false, false], TAI_OCR: [true, false, false],
            NHAP_EXCEL: [true, false, false], BAN_DO_2D: [true, false, false], PHAU_THUAT: [true, false, true],
            QR_CODE: [true, false, false]
        });

        // C. BỘ PHẬN THIẾT BỊ
        // - Quản lý bộ phận Thiết bị (QL_ThietBi): Xem/Ghi/Duyệt Thiết bị & Bản đồ
        defineRolePerms('QL_ThietBi', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, true],
            DANH_SACH_TB: [true, true, true], BAN_DO_2D: [true, true, true],
            QR_CODE: [true, false, false]
        });
        // - Nhân viên bộ phận Thiết bị (NV_ThietBi): Xem/Ghi Thiết bị & Bản đồ
        defineRolePerms('NV_ThietBi', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, false],
            DANH_SACH_TB: [true, true, false], BAN_DO_2D: [true, true, false],
            QR_CODE: [true, false, false]
        });

        // D. BỘ PHẬN VẬT TƯ
        // - Quản lý bộ phận Vật tư (QL_VatTu): Xem/Ghi/Duyệt Vật tư & Nhập Excel
        defineRolePerms('QL_VatTu', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, true],
            CHI_TIET_TB: [true, true, true], NHAP_EXCEL: [true, true, true],
            QR_CODE: [true, false, false]
        });
        // - Nhân viên bộ phận Vật tư (NV_VatTu): Xem/Ghi Vật tư & Nhập Excel
        defineRolePerms('NV_VatTu', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, false],
            CHI_TIET_TB: [true, true, false], NHAP_EXCEL: [true, true, false],
            QR_CODE: [true, false, false]
        });

        // E. BỘ PHẬN BẢO TRÌ
        // - Quản lý bộ phận Bảo trì (QL_BaoTri): Xem/Ghi/Duyệt Bảo trì, Đối tác, Thuê ngoài, Kiểm định, OCR
        defineRolePerms('QL_BaoTri', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, true],
            LICH_BAO_TRI: [true, true, true], NHA_CUNG_CAP: [true, true, true],
            THUE_NGOAI: [true, true, true], GIAM_SAT_KD: [true, true, true], TAI_OCR: [true, true, true],
            QR_CODE: [true, false, false]
        });
        // - Nhân viên bộ phận Bảo trì (NV_BaoTri): Xem/Ghi Bảo trì, Đối tác, Thuê ngoài, Kiểm định, OCR
        defineRolePerms('NV_BaoTri', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, false],
            LICH_BAO_TRI: [true, true, false], NHA_CUNG_CAP: [true, true, false],
            THUE_NGOAI: [true, true, false], GIAM_SAT_KD: [true, true, false], TAI_OCR: [true, true, false],
            QR_CODE: [true, false, false]
        });

        // F. BỘ PHẬN PHẪU THUẬT
        // - Quản lý phòng Phẫu thuật (QL_PhauThuat): Xem/Ghi/Duyệt Phẫu thuật
        defineRolePerms('QL_PhauThuat', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, true],
            PHAU_THUAT: [true, true, true],
            QR_CODE: [true, false, false]
        });
        // - Nhân viên phòng Phẫu thuật (NV_PhauThuat): Xem/Ghi Phẫu thuật
        defineRolePerms('NV_PhauThuat', {
            DANG_NHAP: [true, true, false], DASHBOARD: [true, true, false],
            PHAU_THUAT: [true, true, false],
            QR_CODE: [true, false, false]
        });

        // G. NHÂN SỰ BỆNH VIỆN (NhanSu_BenhVien): CHỈ được tra cứu Mã QR — không truy cập chức năng khác
        defineRolePerms('NhanSu_BenhVien', {
            DANG_NHAP: [true, false, false],
            QR_CODE: [true, false, false]
        });

        for (const [role, ma, r, w, a] of defaultPermissions) {
            await client.query(`
                INSERT INTO public.phan_quyen (vai_tro, ma_chuc_nang, xem, ghi, duyet)
                VALUES ($1, $2, $3, $4, $5);
            `, [role, ma, r, w, a]);
        }

        // 5. Làm sạch bảng người dùng và cấp tài khoản mẫu chuẩn (Bảo đảm chỉ duy nhất 1 tài khoản Admin)
        console.log("- Bơm 10 tài khoản mẫu phân bổ đều các bộ phận...");
        await client.query(`DELETE FROM public.nguoi_dung;`);

        const hashPassword = await bcrypt.hash('123456', 10);
        await client.query(`
            INSERT INTO public.nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, chuc_vu, quyen_han)
            VALUES 
            ('an.nguyen', $1, 'Nguyễn Văn An', 'Quản trị viên hệ thống', 'Admin'),
            ('lanhdao.nguyen', $1, 'Nguyễn Thế Anh', 'Giám đốc bệnh viện', 'LanhDao'),
            
            -- Bộ phận Thiết bị (Tab Thiết bị & Bản đồ)
            ('quanly.thietbi', $1, 'Trần Quang Thiết', 'Trưởng bộ phận Thiết bị', 'QL_ThietBi'),
            ('nhanvien.thietbi', $1, 'Nguyễn Văn Bị', 'Kỹ thuật viên Thiết bị', 'NV_ThietBi'),
            
            -- Bộ phận Vật tư (Tab Vật tư & Sinh mã)
            ('quanly.vattu', $1, 'Lê Hoàng Kho', 'Trưởng bộ phận Vật tư', 'QL_VatTu'),
            ('nhanvien.vattu', $1, 'Phạm Văn Kho', 'Thủ kho Vật tư', 'NV_VatTu'),
            
            -- Bộ phận Bảo trì (Tab Bảo trì & Kiểm định & OCR)
            ('quanly.baotri', $1, 'Vũ Văn Trì', 'Trưởng nhóm Bảo trì TTB', 'QL_BaoTri'),
            ('nhanvien.baotri', $1, 'Đỗ Văn Trì', 'Kỹ sư Bảo trì y sinh', 'NV_BaoTri'),
            
            -- Bộ phận Phẫu thuật (Tab Phẫu thuật)
            ('quanly.phauthuat', $1, 'Nguyễn Văn Mổ', 'Trưởng phòng Phẫu thuật', 'QL_PhauThuat'),
            ('nhanvien.phauthuat', $1, 'Lê Thị Mổ', 'Điều dưỡng Phòng mổ', 'NV_PhauThuat'),

            -- Nhân sự bệnh viện (Chỉ tra cứu Mã QR)
            ('nhansu.benhvien', $1, 'Trần Thị Nhân', 'Chuyên viên Nhân sự bệnh viện', 'NhanSu_BenhVien')
        `, [hashPassword]);

        // 6. Đồng bộ bảng ghép: mỗi user tối thiểu có vai trò chính (quyen_han) trong bảng nguoi_dung_vai_tro
        console.log("- Đồng bộ vai trò chính vào bảng ghép Người dùng ↔ Vai trò...");
        await client.query(`
            INSERT INTO public.nguoi_dung_vai_tro (nguoi_dung_id, vai_tro)
            SELECT id, quyen_han FROM public.nguoi_dung
            ON CONFLICT DO NOTHING;
        `);

        await client.query('COMMIT');
        console.log("✅ Hoàn thành Migration phân quyền theo Bộ phận chức năng!");
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("❌ Lỗi Migration:", err);
    } finally {
        client.release();
    }
}

runMigration().then(() => pool.end());