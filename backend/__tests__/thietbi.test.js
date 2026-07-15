const express = require('express');
const request = require('supertest');

// `../config/db` is redirected to __mocks__/config-db.js by jest.config.js.
// Grabbing the reference here lets each test stub what the route sees.
const pool = require('../config/db');
const thietBiRouter = require('../routes/thietbi');

const app = express();
app.use(express.json());
app.use('/api/thietbi', thietBiRouter);

// Silence console noise from routes that log on error paths.
let errSpy;
beforeEach(() => {
  errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  errSpy.mockRestore();
});

// -------------------------------------------------------------------------
// Helper: create a fake `pg` client for endpoints that call pool.connect().
// Queue query responses in order; release() is spy for finally-block asserts.
// -------------------------------------------------------------------------
function makeClientWithQueue(...responses) {
  const client = {
    query: jest.fn(),
    release: jest.fn(),
  };
  for (const r of responses) {
    if (r instanceof Error) client.query.mockRejectedValueOnce(r);
    else client.query.mockResolvedValueOnce(r);
  }
  return client;
}

// =========================================================================
// SECTION 1 — KPI + Detail + Departments (single pool.query calls)
// =========================================================================

describe('GET /api/thietbi/thong-ke-kpi', () => {
  test('returns aggregated KPIs with correctly computed ty_le_san_sang', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        tong_thiet_bi: 100,
        tong_gia_tri: '5000000000',
        san_sang: 75,
        canh_bao_kiem_dinh: 10,
        bao_loi: 5,
        qua_han_kiem_dinh: 3,
      }],
    });

    const res = await request(app).get('/api/thietbi/thong-ke-kpi');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      tong_thiet_bi: 100,
      tong_gia_tri: 5000000000,
      san_sang: 75,
      ty_le_san_sang: 75,
      canh_bao_kiem_dinh: 10,
      bao_loi: 5,
      qua_han_kiem_dinh: 3,
    });
  });

  test('returns 500 when the aggregation query rejects', async () => {
    pool.query.mockRejectedValueOnce(new Error('boom'));
    const res = await request(app).get('/api/thietbi/thong-ke-kpi');
    expect(res.status).toBe(500);
    expect(res.body.error).toBeDefined();
  });

  test('handles a zero-device DB gracefully (avoids /0)', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{}] });
    const res = await request(app).get('/api/thietbi/thong-ke-kpi');
    expect(res.status).toBe(200);
    expect(res.body.ty_le_san_sang).toBe(0);
    expect(res.body.tong_thiet_bi).toBe(0);
  });
});

describe('GET /api/thietbi/chi-tiet/:id', () => {
  test('returns the device row when found', async () => {
    const row = { ma_thiet_bi: 'TB-001', ten_thiet_bi: 'Máy siêu âm' };
    pool.query.mockResolvedValueOnce({ rows: [row] });
    const res = await request(app).get('/api/thietbi/chi-tiet/TB-001');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(row);
    expect(pool.query).toHaveBeenCalledWith(expect.any(String), ['TB-001']);
  });

  test('responds 404 when no device matches the id', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });
    const res = await request(app).get('/api/thietbi/chi-tiet/TB-NONE');
    expect(res.status).toBe(404);
    expect(res.text).toBe('Không tìm thấy tài sản');
  });

  test('returns 500 when the detail query throws', async () => {
    pool.query.mockRejectedValueOnce(new Error('db down'));
    const res = await request(app).get('/api/thietbi/chi-tiet/TB-001');
    expect(res.status).toBe(500);
  });
});

describe('GET /api/thietbi/danh-muc-khoa', () => {
  test('returns department list', async () => {
    const rows = [
      { ma_khoa: 'CẤP CỨU', ten_khoa: 'CẤP CỨU' },
      { ma_khoa: 'ICU', ten_khoa: 'Hồi sức tích cực' },
    ];
    pool.query.mockResolvedValueOnce({ rows });
    const res = await request(app).get('/api/thietbi/danh-muc-khoa');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(rows);
  });
});

describe('GET /api/thietbi/danh-sach-trang-thai', () => {
  test('returns distinct trang_thai values', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ trang_thai: 'hoạt động' }, { trang_thai: 'sắp kiểm định' }],
    });
    const res = await request(app).get('/api/thietbi/danh-sach-trang-thai');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

describe('GET /api/thietbi/danh-sach-hang', () => {
  test('returns manufacturer list', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ hang_san_xuat: 'Philips' }, { hang_san_xuat: 'Dräger' }],
    });
    const res = await request(app).get('/api/thietbi/danh-sach-hang');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

describe('GET /api/thietbi/danh-muc-bo-loc-v2', () => {
  test('returns combined khoa/trangThai/hang filter payload', async () => {
    // The route fires 3 sequential SELECTs — one per dropdown.
    pool.query
      .mockResolvedValueOnce({ rows: [{ ma_khoa: 'ICU', ten_khoa: 'ICU' }] })
      .mockResolvedValueOnce({ rows: [{ trang_thai: 'hoạt động' }] })
      .mockResolvedValueOnce({ rows: [{ hang_san_xuat: 'Philips' }] });

    const res = await request(app).get('/api/thietbi/danh-muc-bo-loc-v2');

    expect(res.status).toBe(200);
    expect(res.body.khoa).toEqual([{ ma_khoa: 'ICU', ten_khoa: 'ICU' }]);
    expect(res.body.trangThai).toEqual(['hoạt động']);
    expect(res.body.hang).toEqual(['Philips']);
    expect(pool.query).toHaveBeenCalledTimes(3);
  });
});

describe('GET /api/thietbi/can-sua-chua', () => {
  test('returns broken devices list', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ ma_thiet_bi: 'TB-1', ten_thiet_bi: 'X', trang_thai: 'lỗi', ma_khoa: 'ICU' }],
    });
    const res = await request(app).get('/api/thietbi/can-sua-chua');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('GET /api/thietbi/bao-cao/tai-san-kem-hieu-qua', () => {
  test('returns cost-efficiency report rows', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ ma_thiet_bi: 'TB-1', ten_thiet_bi: 'A', tong_tien_sua: 1000000, ty_le_hao_phi: 5.2 }],
    });
    const res = await request(app).get('/api/thietbi/bao-cao/tai-san-kem-hieu-qua');
    expect(res.status).toBe(200);
    expect(res.body[0].ma_thiet_bi).toBe('TB-1');
  });
});

// =========================================================================
// SECTION 2 — Danh sách (paginated) + related lookups
// =========================================================================

describe('GET /api/thietbi/danh-sach', () => {
  test('returns paginated data with default filters', async () => {
    // The route runs 2 queries: count first, then paged rows.
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '42' }] })
      .mockResolvedValueOnce({
        rows: [
          { ma_thiet_bi: 'TB-1', ten_thiet_bi: 'A', trang_thai: 'Hoạt động' },
          { ma_thiet_bi: 'TB-2', ten_thiet_bi: 'B', trang_thai: 'Hoạt động' },
        ],
      });

    const res = await request(app).get('/api/thietbi/danh-sach?page=1&limit=10');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination).toEqual({
      totalRecords: 42,
      totalPages: 5,
      currentPage: 1,
      limit: 10,
    });
  });

  test('applies search + trangThai filters as parameterized SQL', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '3' }] })
      .mockResolvedValueOnce({ rows: [] });

    await request(app).get(
      '/api/thietbi/danh-sach?trangThai=Hoạt%20động&search=siêu%20âm&page=1&limit=10'
    );

    // Second call should include search term (folded) and 'Hoạt động' in params.
    const secondCallParams = pool.query.mock.calls[1][1];
    expect(secondCallParams).toEqual(
      expect.arrayContaining(['Hoạt động', expect.stringContaining('sieu am')])
    );
  });
});

describe('GET /api/thietbi/danh-sach-con/:ma_cha', () => {
  test('returns children of a parent device', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ ma_thiet_bi: 'TB-CON-1', ten_thiet_bi: 'Linh kiện 1' }],
    });
    const res = await request(app).get('/api/thietbi/danh-sach-con/TB-PARENT');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(pool.query).toHaveBeenCalledWith(expect.any(String), ['TB-PARENT']);
  });
});

// =========================================================================
// SECTION 3 — Calendar + repair history + maintenance schedule
// =========================================================================

describe('GET /api/thietbi/nhat-ky-sua-chua/:id', () => {
  test('returns repair history for a device', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, ngay: '01/07/2026', noi_dung_sua: 'Sửa mạch', chi_phi: 500000 }],
    });
    const res = await request(app).get('/api/thietbi/nhat-ky-sua-chua/TB-1');
    expect(res.status).toBe(200);
    expect(res.body[0].id).toBe(1);
  });
});

describe('GET /api/thietbi/nhat-ky-sua-chua/don-le/:id', () => {
  test('returns single repair record', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 5, noi_dung_sua: 'Thay bo mạch' }],
    });
    const res = await request(app).get('/api/thietbi/nhat-ky-sua-chua/don-le/5');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(5);
  });
});

describe('GET /api/thietbi/lich-bao-tri/:id', () => {
  test('returns maintenance schedule for a device', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 3, ngay: '15/08/2026', noi_dung_bao_tri: 'Bảo trì quý', trang_thai: 'Lên lịch' }],
    });
    const res = await request(app).get('/api/thietbi/lich-bao-tri/TB-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('GET /api/thietbi/lich-bao-tri/don-le/:id', () => {
  test('returns single maintenance record', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, noi_dung_bao_tri: 'Vệ sinh máy' }],
    });
    const res = await request(app).get('/api/thietbi/lich-bao-tri/don-le/7');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(7);
  });
});

describe('GET /api/thietbi/calendar/tat-ca', () => {
  test('returns unified calendar events (bảo trì + sửa chữa)', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        { id: 1, loai: 'Bảo trì', ngay_iso: '2026-07-15', noi_dung: 'Bảo trì quý' },
        { id: 2, loai: 'Sửa chữa', ngay_iso: '2026-07-10', noi_dung: 'Sửa lỗi' },
      ],
    });
    const res = await request(app).get('/api/thietbi/calendar/tat-ca');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });
});

// =========================================================================
// SECTION 4 — CRUD nhật ký sửa chữa + lịch bảo trì (simple pool.query mutations)
// =========================================================================

describe('POST /api/thietbi/nhat-ky-sua-chua/them', () => {
  test('inserts a new repair record', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app)
      .post('/api/thietbi/nhat-ky-sua-chua/them')
      .send({
        ma_thiet_bi: 'TB-1',
        ngay_sua_chua: '2026-07-01',
        noi_dung_sua: 'Sửa mạch nguồn',
        ky_thuat_vien: 'Nguyễn A',
        chi_phi: 500000,
      });
    expect(res.status).toBe(201);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringMatching(/insert into nhat_ky_sua_chua/i),
      ['TB-1', '2026-07-01', 'Sửa mạch nguồn', 'Nguyễn A', 500000],
    );
  });
});

describe('PUT /api/thietbi/nhat-ky-sua-chua/sua/:id', () => {
  test('updates an existing repair record', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app)
      .put('/api/thietbi/nhat-ky-sua-chua/sua/10')
      .send({
        ngay_sua_chua: '2026-07-02',
        noi_dung_sua: 'Cập nhật nội dung',
        ky_thuat_vien: 'Nguyễn B',
        chi_phi: 700000,
      });
    expect(res.status).toBe(200);
    // The id must be the last parameter for the WHERE clause.
    const lastParam = pool.query.mock.calls[0][1].at(-1);
    expect(lastParam).toBe('10');
  });
});

describe('DELETE /api/thietbi/nhat-ky-sua-chua/xoa/:id', () => {
  test('deletes a repair record', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app).delete('/api/thietbi/nhat-ky-sua-chua/xoa/12');
    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(expect.any(String), ['12']);
  });
});

describe('POST /api/thietbi/lich-bao-tri/them', () => {
  test('inserts a new maintenance schedule entry', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app)
      .post('/api/thietbi/lich-bao-tri/them')
      .send({
        ma_thiet_bi: 'TB-1',
        ngay_bao_tri: '2026-08-01',
        noi_dung_bao_tri: 'Bảo trì quý 3',
        ky_thuat_vien: 'Trần C',
        trang_thai: 'Lên lịch',
      });
    expect(res.status).toBe(201);
  });
});

describe('PUT /api/thietbi/lich-bao-tri/sua/:id', () => {
  test('updates an existing maintenance entry', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app)
      .put('/api/thietbi/lich-bao-tri/sua/22')
      .send({
        ngay_bao_tri: '2026-08-02',
        noi_dung_bao_tri: 'Đã điều chỉnh',
        ky_thuat_vien: 'Lê D',
        trang_thai: 'Đang tiến hành',
      });
    expect(res.status).toBe(200);
  });
});

describe('DELETE /api/thietbi/lich-bao-tri/xoa/:id', () => {
  test('deletes a maintenance schedule entry', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app).delete('/api/thietbi/lich-bao-tri/xoa/33');
    expect(res.status).toBe(200);
  });
});

// =========================================================================
// SECTION 5 — thu-hoi-kho + upload ảnh + them-khoa-nhanh + thong-tin-doc-lap
// =========================================================================

describe('PUT /api/thietbi/thu-hoi-kho/:id', () => {
  test('updates status to "Lưu kho" with caller-supplied reason', async () => {
    pool.query.mockResolvedValueOnce({ rowCount: 1 });
    const res = await request(app)
      .put('/api/thietbi/thu-hoi-kho/TB-001')
      .send({ ly_do: 'Hư hỏng nặng không sửa được' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Đã chuyển đổi trạng thái lưu kho thành công.' });
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringMatching(/UPDATE public\.thiet_bi[\s\S]+trang_thai = 'Lưu kho'/),
      ['Hư hỏng nặng không sửa được', 'TB-001'],
    );
  });

  test('falls back to default reason when body is empty', async () => {
    pool.query.mockResolvedValueOnce({ rowCount: 1 });
    const res = await request(app).put('/api/thietbi/thu-hoi-kho/TB-001').send({});
    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(
      expect.any(String),
      ['Thu hồi lưu kho', 'TB-001'],
    );
  });
});

describe('PUT /api/thietbi/cap-nhat-anh/:id', () => {
  test('updates hinh_anh column', async () => {
    pool.query.mockResolvedValueOnce({});
    const res = await request(app)
      .put('/api/thietbi/cap-nhat-anh/TB-1')
      .send({ hinh_anh: 'data:image/png;base64,xxx' });
    expect(res.status).toBe(200);
  });
});

describe('POST /api/thietbi/them-khoa-nhanh', () => {
  test('rejects missing ma_khoa/ten_khoa with 400', async () => {
    const res = await request(app).post('/api/thietbi/them-khoa-nhanh').send({ ma_khoa: 'X' });
    expect(res.status).toBe(400);
  });

  test('rejects duplicate ma_khoa with 400', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ ma_khoa: 'ICU' }] });
    const res = await request(app)
      .post('/api/thietbi/them-khoa-nhanh')
      .send({ ma_khoa: 'ICU', ten_khoa: 'Hồi sức tích cực' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/đã tồn tại/);
  });

  test('inserts a new department when valid + unique', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })  // check_trung
      .mockResolvedValueOnce({ rows: [{ ma_khoa: 'new', ten_khoa: 'Mới' }] });
    const res = await request(app)
      .post('/api/thietbi/them-khoa-nhanh')
      .send({ ma_khoa: 'NEW', ten_khoa: 'Mới' });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/thành công/);
  });
});

describe('GET /api/thietbi/thong-tin-sua-doc-lap', () => {
  test('rejects request without ma query param', async () => {
    const res = await request(app).get('/api/thietbi/thong-tin-sua-doc-lap');
    expect(res.status).toBe(400);
  });

  test('responds 404 when device does not exist', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });
    const res = await request(app).get('/api/thietbi/thong-tin-sua-doc-lap?ma=TB-NONE');
    expect(res.status).toBe(404);
  });

  test('returns ten_thiet_bi on happy path', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ ten_thiet_bi: 'Máy X' }] });
    const res = await request(app).get('/api/thietbi/thong-tin-sua-doc-lap?ma=TB-1');
    expect(res.status).toBe(200);
    expect(res.body.ten_thiet_bi).toBe('Máy X');
  });
});

// =========================================================================
// SECTION 6 — Vật tư liên kết (GET simple, mutations with transactions)
// =========================================================================

describe('GET /api/thietbi/vat-tu-lien-ket/:ma_tb', () => {
  test('returns consumables allocated to a device', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, ma_vat_tu: 'VT-1', ten_vat_tu: 'Bơm tiêm', so_luong_cap: 10 }],
    });
    const res = await request(app).get('/api/thietbi/vat-tu-lien-ket/TB-1');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('GET /api/thietbi/vat-tu-kho/tat-ca', () => {
  test('returns full consumable catalogue with lot expiry', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ ma_vat_tu: 'VT-1', ten_vat_tu: 'Bơm tiêm', so_luong_ton: 100, han_su_dung_lo: '2027-01-01' }],
    });
    const res = await request(app).get('/api/thietbi/vat-tu-kho/tat-ca');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

// =========================================================================
// SECTION 7 — Transaction endpoints (pool.connect + BEGIN/COMMIT)
// =========================================================================

describe('POST /api/thietbi/them (create device, transactional)', () => {
  test('inserts device + auto-creates missing department + commits', async () => {
    // Sequence: BEGIN → SELECT khoa check (empty) → INSERT khoa → INSERT thiet_bi → COMMIT
    const client = makeClientWithQueue(
      {},                       // BEGIN
      { rows: [] },             // check_khoa
      {},                       // INSERT khoa_phong
      {},                       // INSERT thiet_bi
      {},                       // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .post('/api/thietbi/them')
      .send({
        ma_thiet_bi: 'TB-NEW-001',
        ten_thiet_bi: 'Máy mới',
        hang_san_xuat: 'Philips',
        model: 'M1',
        serial_number: 'SN-1',
        ma_khoa: 'ICU',
        gia_tri_mua: 100000000,
        trang_thai: 'Hoạt động',
        so_luong: 1,
        don_vi_tinh: 'chiếc',
      });

    expect(res.status).toBe(201);
    expect(client.query).toHaveBeenCalledWith('BEGIN');
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  test('rolls back and returns 500 when INSERT throws', async () => {
    const client = makeClientWithQueue(
      {},                                 // BEGIN
      { rows: [{ ma_khoa: 'ICU' }] },     // check_khoa found
      new Error('duplicate key'),         // INSERT throws
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .post('/api/thietbi/them')
      .send({
        ma_thiet_bi: 'TB-DUP',
        ten_thiet_bi: 'X',
        ma_khoa: 'ICU',
        trang_thai: 'Hoạt động',
        so_luong: 1,
      });

    expect(res.status).toBe(500);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });
});

describe('POST /api/thietbi/hoan-thanh-sua-chua', () => {
  test('rejects payload missing required fields', async () => {
    pool.connect.mockResolvedValueOnce(makeClientWithQueue());
    const res = await request(app).post('/api/thietbi/hoan-thanh-sua-chua').send({});
    expect(res.status).toBe(400);
  });

  test('inserts phiếu + nhật ký + updates trang_thai + commits', async () => {
    const client = makeClientWithQueue(
      {},  // BEGIN
      {},  // INSERT phieu_sua_chua
      {},  // INSERT nhat_ky_sua_chua
      {},  // UPDATE thiet_bi
      {},  // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .post('/api/thietbi/hoan-thanh-sua-chua')
      .send({
        ma_phieu_sua: 'PS-001',
        ma_thiet_bi: 'TB-1',
        noi_dung_sua: 'Sửa mạch chính',
        loai_xu_ly: 'Nội bộ',
        ky_thuat_vien: 'Nguyễn A',
        chi_phi: 500000,
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/thành công/);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
  });
});

describe('POST /api/thietbi/vat-tu-lien-ket/them', () => {
  test('rejects missing mã thiết bị/vật tư with 400', async () => {
    pool.connect.mockResolvedValueOnce(makeClientWithQueue());
    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/them')
      .send({});
    expect(res.status).toBe(400);
  });

  test('rolls back with 404 when vật tư not found', async () => {
    const client = makeClientWithQueue(
      {},               // BEGIN
      { rows: [] },     // vtRes: not found
      {},               // ROLLBACK
    );
    pool.connect.mockResolvedValueOnce(client);
    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/them')
      .send({ ma_thiet_bi: 'TB-1', ma_vat_tu: 'VT-MISSING', so_luong_cap: 5 });
    expect(res.status).toBe(404);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  test('rolls back with 400 when tồn kho insufficient', async () => {
    const client = makeClientWithQueue(
      {},                                                    // BEGIN
      { rows: [{ ma_vat_tu: 'VT-1', ten_vat_tu: 'X', so_luong_ton: 2 }] },  // vtRes
      {},                                                    // ROLLBACK
    );
    pool.connect.mockResolvedValueOnce(client);
    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/them')
      .send({ ma_thiet_bi: 'TB-1', ma_vat_tu: 'VT-1', so_luong_cap: 10 });
    expect(res.status).toBe(400);
    expect(res.text).toMatch(/Số lượng tồn kho không đủ/);
  });
});

describe('PUT /api/thietbi/sua/:id (update device, transactional)', () => {
  test('updates device + syncs children ngày sử dụng + commits', async () => {
    // Sequence: BEGIN → SELECT khoa check (found) → UPDATE thiet_bi →
    // UPDATE children (WHERE ma_thiet_bi_cha) → COMMIT.
    // No danh_sach_con_cap_nhat and no ma_thiet_bi_cha keeps this the
    // "simple parent update" path.
    const client = makeClientWithQueue(
      {},                                                    // BEGIN
      { rows: [{ ma_khoa: 'ICU' }] },                        // check_khoa (found)
      {},                                                    // UPDATE thiet_bi
      {},                                                    // UPDATE children
      {},                                                    // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .put('/api/thietbi/sua/TB-1')
      .send({
        ten_thiet_bi: 'Máy cập nhật',
        hang_san_xuat: 'Philips',
        model: 'M2',
        serial_number: 'SN-1',
        ma_khoa: 'ICU',
        cong_suat: '500W',
        dien_ap: '220V',
        trang_thai: 'Hoạt động',
        gia_tri_mua: 100000000,
        ma_vach: null,
        the_tai_san: '001',
        so_luong: 1,
        don_vi_tinh: 'chiếc',
        ngay_su_dung: '2026-01-01',
        ngay_tinh_khau_hao: '2027-01-01',
        ghi_chu: null,
      });

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/thành công/);
    expect(client.query).toHaveBeenCalledWith('BEGIN');
    expect(client.query).toHaveBeenCalledWith('COMMIT');
  });
});

describe('POST /api/thietbi/vat-tu-lien-ket/them (happy path)', () => {
  test('allocates consumable, decrements stock, logs xuất kho, upserts link', async () => {
    // han_su_dung supplied by caller → lotRes lookup is skipped.
    // tbRes finds ma_khoa → kpCheck runs and confirms existence.
    const client = makeClientWithQueue(
      {},                                                                    // BEGIN
      { rows: [{ ma_vat_tu: 'VT-1', ten_vat_tu: 'Bơm tiêm', so_luong_ton: 100 }] },  // vtRes
      { rows: [{ ma_khoa: 'ICU' }] },                                        // tbRes
      { rows: [{ ma_khoa: 'ICU' }] },                                        // kpCheck
      {},                                                                    // UPDATE vat_tu
      {},                                                                    // INSERT lich_su_xuat
      {},                                                                    // INSERT thiet_bi_vat_tu (ON CONFLICT DO UPDATE)
      {},                                                                    // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/them')
      .send({
        ma_thiet_bi: 'TB-1',
        ma_vat_tu: 'VT-1',
        so_luong_cap: 5,
        han_su_dung: '2028-01-01',
      });

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/thành công/);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });
});

describe('DELETE /api/thietbi/vat-tu-lien-ket/xoa/:ma_tb/:ma_vt', () => {
  test('returns tồn kho and removes link when allocation exists', async () => {
    const client = makeClientWithQueue(
      {},                                       // BEGIN
      { rows: [{ so_luong_cap: 5 }] },          // tbvtRes: allocation found
      {},                                       // UPDATE vat_tu (hoàn tồn)
      {},                                       // DELETE from thiet_bi_vat_tu
      {},                                       // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app).delete('/api/thietbi/vat-tu-lien-ket/xoa/TB-1/VT-1');

    expect(res.status).toBe(200);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
  });

  test('commits without side effects when no allocation exists', async () => {
    const client = makeClientWithQueue(
      {},                     // BEGIN
      { rows: [] },           // tbvtRes: no allocation
      {},                     // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app).delete('/api/thietbi/vat-tu-lien-ket/xoa/TB-1/VT-MISSING');

    expect(res.status).toBe(200);
    // Only 3 queries (BEGIN + SELECT + COMMIT) — no UPDATE, no DELETE.
    expect(client.query).toHaveBeenCalledTimes(3);
  });
});

describe('POST /api/thietbi/vat-tu-lien-ket/cap-phat-lai (single item)', () => {
  test('rejects missing ma_thiet_bi/ma_vat_tu with 400', async () => {
    pool.connect.mockResolvedValueOnce(makeClientWithQueue());
    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/cap-phat-lai')
      .send({});
    expect(res.status).toBe(400);
  });

  test('rolls back with 404 when link does not exist', async () => {
    const client = makeClientWithQueue(
      {},                     // BEGIN
      { rows: [] },           // tbvtRes: not linked
      {},                     // ROLLBACK
    );
    pool.connect.mockResolvedValueOnce(client);
    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/cap-phat-lai')
      .send({ ma_thiet_bi: 'TB-1', ma_vat_tu: 'VT-1' });
    expect(res.status).toBe(404);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  test('re-issues single consumable and commits', async () => {
    // Sequence: BEGIN → tbvtRes → vtRes → lotRes → tbRes → kpCheck →
    // UPDATE vat_tu → INSERT lich_su_xuat → UPDATE thiet_bi_vat_tu → COMMIT
    const client = makeClientWithQueue(
      {},                                                              // BEGIN
      { rows: [{ so_luong_cap: 5 }] },                                 // tbvtRes
      { rows: [{ so_luong_ton: 100, ten_vat_tu: 'Bơm tiêm' }] },       // vtRes
      { rows: [{ han_su_dung: '2028-01-01' }] },                       // lotRes
      { rows: [{ ma_khoa: 'ICU' }] },                                  // tbRes
      { rows: [{ ma_khoa: 'ICU' }] },                                  // kpCheck
      {},                                                              // UPDATE vat_tu
      {},                                                              // INSERT lich_su_xuat
      {},                                                              // UPDATE thiet_bi_vat_tu
      {},                                                              // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/cap-phat-lai')
      .send({ ma_thiet_bi: 'TB-1', ma_vat_tu: 'VT-1' });

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/thành công/);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
  });
});

describe('POST /api/thietbi/vat-tu-lien-ket/cap-phat-lai-tat-ca', () => {
  test('rejects missing ma_thiet_bi with 400', async () => {
    pool.connect.mockResolvedValueOnce(makeClientWithQueue());
    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/cap-phat-lai-tat-ca')
      .send({});
    expect(res.status).toBe(400);
  });

  test('re-issues all linked consumables and commits', async () => {
    const client = makeClientWithQueue(
      {},                                                                // BEGIN
      { rows: [{ ma_vat_tu: 'VT-1', so_luong_cap: 5 }] },                // linkedRes
      { rows: [{ ma_khoa: 'ICU' }] },                                    // tbRes
      { rows: [{ ma_khoa: 'ICU' }] },                                    // kpCheck
      { rows: [{ so_luong_ton: 100, ten_vat_tu: 'Bơm tiêm' }] },         // vtRes for VT-1
      { rows: [{ han_su_dung: '2028-01-01' }] },                         // lotRes
      {},                                                                // UPDATE vat_tu
      {},                                                                // INSERT lich_su_xuat
      {},                                                                // UPDATE thiet_bi_vat_tu
      {},                                                                // COMMIT
    );
    pool.connect.mockResolvedValueOnce(client);

    const res = await request(app)
      .post('/api/thietbi/vat-tu-lien-ket/cap-phat-lai-tat-ca')
      .send({ ma_thiet_bi: 'TB-1' });

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/thành công/);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });
});
