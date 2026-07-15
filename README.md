# 🏥 Biomedical ERP — Hospital Equipment Management System

> Full-stack ERP for managing biomedical equipment, consumables, maintenance schedules, and inspection compliance in hospitals. Built as a real-world learning project simulating operations of **Bệnh viện Đa khoa Quốc tế Bưu Điện**.

[![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind](https://img.shields.io/badge/Tailwind-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Jest](https://img.shields.io/badge/Jest-30-C21325?logo=jest&logoColor=white)](https://jestjs.io/)
![Coverage](https://img.shields.io/badge/coverage-63%25-yellow)

---

## 📋 Table of Contents

- [About](#-about)
- [Features](#-features)
- [Architecture](#-architecture)
- [Tech Stack](#-tech-stack)
- [Quick Start](#-quick-start)
- [Project Structure](#-project-structure)
- [Testing](#-testing)
- [Roadmap](#-roadmap)
- [Author](#-author)

---

## 🎯 About

**Vietnamese**: Hệ thống quản lý thiết bị y tế, vật tư tiêu hao, lịch bảo trì và kiểm định cho bệnh viện. Bao gồm dashboard theo dõi thời gian thực, cảnh báo quá hạn kiểm định, nhật ký sửa chữa, và báo cáo hiệu quả sử dụng tài sản.

**English**: An ERP system for hospital biomedical equipment lifecycle management — from procurement (Excel import), day-to-day tracking (department assignment, status), preventive maintenance scheduling, inspection compliance monitoring, to end-of-life recall. Consumables are linked to specific machines with auto-issue on monthly cron and stock reconciliation.

This is a **learning project** to practice production-grade fullstack: TypeScript across the stack, containerization, real-time WebSockets, ORM migrations, testing, and CI-ready structure.

---

## ✨ Features

### 📊 Dashboard — real-time KPIs
- 10 KPI cards with animated counters (total assets, ready-to-use, warnings, overdue inspection, cost tracking)
- Top-5 most-repaired equipment and top-5 fastest-consumed supplies
- Incident density chart per department (custom SVG bars)
- 2D department health map with color-coded status
- Live incident queue with real-time updates via Socket.IO

### 🔬 Equipment Module (Thiết bị) — full CRUD
- Paginated list with 4 filters: department, status, inspection deadline bracket, full-text search
- **Full detail modal with 4 sub-tabs**: general info, repair history, maintenance schedule, allocated consumables
- **Parent-child device hierarchy** — expand a set to see its components inline
- **Excel import** (SheetJS client-side parse → JSON upload) + downloadable template
- **Calendar view** — month grid showing maintenance + repair events, click a day to see all events
- **Consumable re-issue** — single item or bulk re-allocation with stock check + rollback safety
- Soft-delete via "recall to warehouse" with mandatory reason capture

### 📦 Consumables (Vật tư)
- Stock levels with min-threshold warnings (red when below reorder point)
- Expiry date tracking with 60-day early warning
- Filter by group / manufacturer / date range

### 🔧 Maintenance (Bảo trì)
- Inspection due-date list with status badges
- Partner (đối tác bảo trì) directory with ratings
- Contract linking to maintenance events

### 🎨 UI/UX
- Full dark/light mode with persistence
- Toast notification system
- Modal + ConfirmModal reusable primitives
- Font Awesome icons + Inter font + Tailwind v4

---

## 🏗️ Architecture

```mermaid
graph LR
    subgraph "Browser"
        A[React SPA<br/>frontend_react/dist]
    end

    subgraph "Docker Network"
        B[nginx:alpine<br/>:8080]
        C[Node.js Backend<br/>Express + Socket.IO<br/>:3000]
    end

    subgraph "Host Machine"
        D[(PostgreSQL 16<br/>:5432)]
    end

    A -->|HTTP / WebSocket| B
    B -->|reverse proxy /api/*| C
    B -->|serve static / SPA fallback| A
    C -->|Prisma ORM| D
    C -.->|host.docker.internal| D
```

**Design decisions**:
- **PostgreSQL on host** (not in Docker) — matches production deployment reality where DB is managed separately
- **nginx SPA fallback** (`try_files $uri /index.html`) — React Router deep-links work on refresh
- **Backend built with TypeScript**, deployed as compiled JS via multi-stage Dockerfile
- **Frontend built as static assets** — nginx serves the pre-built `dist/` directly (no dev server in prod)

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 · TypeScript · Vite · React Router v7 · Tailwind CSS v4 · Axios · Socket.IO Client · SheetJS (xlsx) · Font Awesome |
| **Backend** | Node.js 20 · TypeScript · Express 5 · Socket.IO 4 · Prisma 5 · JWT · bcrypt · Multer · node-cron |
| **Database** | PostgreSQL 16 (with stored procedures for daily status scans) |
| **DevOps** | Docker · docker-compose · nginx:alpine · Multi-stage Dockerfile |
| **Testing** | Jest 30 · Supertest (53 tests, 63% coverage on `routes/thietbi.js`) |
| **Extra** | Tesseract.js (OCR for inspection PDFs) · mammoth (DOCX parsing) · pdf-lib · SheetJS |

---

## 🚀 Quick Start

### Prerequisites
- Docker Desktop
- PostgreSQL 16 running on host (`localhost:5432`) with a `yte` database
- Port `8080` and `3000` free on host

### Setup

```bash
# 1. Clone
git clone https://github.com/lee-hust/biomedical_erp_project.git
cd biomedical_erp_project

# 2. Configure environment (adjust password if not using dev defaults)
cp .env.example backend/.env

# 3. Build the React frontend once so nginx has something to serve
cd frontend_react
npm install
npm run build
cd ..

# 4. Fire up the stack
docker-compose up -d --build

# 5. Verify
docker ps
# Should show 3 containers: backend, frontend, db (or only 2 if using host Postgres)
```

Open [http://localhost:8080](http://localhost:8080) and log in.

### Troubleshooting

| Issue | Fix |
|---|---|
| Port 80 taken on Windows | Already resolved — nginx binds `8080:80` in [docker-compose.yml](docker-compose.yml) |
| `Environment variable not found: DATABASE_URL` | Set `DATABASE_URL` in docker-compose.yml `environment:` block |
| Frontend loads but API returns 500 with `PrismaClientInitializationError` | Check PostgreSQL is reachable at `host.docker.internal:5432` from the backend container |
| React Router 404 on refresh | Confirm [nginx.conf](nginx.conf) has `try_files $uri /index.html;` |

---

## 📁 Project Structure

```
biomedical_erp_project/
├── backend/                       # Node.js + Express + Prisma
│   ├── routes/                    # Express routers (thietbi.js is 2400+ lines)
│   ├── prisma/schema.prisma       # DB schema
│   ├── config/db.ts               # PostgreSQL pool
│   ├── __tests__/                 # Jest + Supertest (53 tests)
│   ├── __mocks__/                 # DB mock (bypasses real Postgres in unit tests)
│   ├── server.ts                  # App entry + cron jobs + Socket.IO
│   └── Dockerfile                 # Multi-stage build
├── frontend_react/                # React 19 + Vite + Tailwind v4
│   ├── src/
│   │   ├── api/                   # Typed API clients (thietbi.ts, vattu.ts, ...)
│   │   ├── components/
│   │   │   ├── layout/            # Sidebar, Header, AppLayout
│   │   │   ├── dashboard/         # KpiCard, TopList, MapCells, ...
│   │   │   ├── thietbi/           # FormModal, DetailModal, ConsumableTab
│   │   │   └── ui/                # Modal, ConfirmModal, Toast, StatusBadge
│   │   ├── context/               # AuthContext, ThemeContext
│   │   ├── pages/                 # Login, Dashboard, ThietBi, VatTu, ...
│   │   └── App.tsx                # Router
│   └── vite.config.ts
├── frontend/                      # Legacy vanilla HTML/JS (being phased out)
├── docker-compose.yml             # Backend + frontend orchestration
├── nginx.conf                     # SPA fallback + reverse proxy config
└── README.md
```

---

## 🧪 Testing

```bash
cd backend
npm test                # Run all tests once
npm run test:watch      # Watch mode
npm run test:coverage   # Generate coverage report → coverage/lcov-report/index.html
```

**Current coverage** on `routes/thietbi.js`:

| Metric | Coverage |
|---|---|
| Statements | **62.74%** |
| Branches | **41.49%** |
| Functions | **74.07%** |
| Lines | **64.46%** |

**Test patterns demonstrated**:
- Module-level DB mocking via Jest `moduleNameMapper` — no real PostgreSQL needed
- Transaction endpoint testing with sequenced `client.query` mock responses (BEGIN → ... → COMMIT / ROLLBACK)
- Parameter-binding assertions to guard against SQL injection regressions
- Error-path testing (404s, 400s, 500s) alongside happy paths

---

## 📈 Roadmap

### ✅ Done
- Docker containerization (backend + frontend served through nginx)
- Backend migrated to TypeScript
- Prisma ORM adopted
- Real-time notifications with Socket.IO
- React + Vite frontend rewrite of legacy `frontend/`
- Full CRUD + Excel I/O + Calendar for Equipment module
- 53 unit tests with 63% coverage on core routes
- Public repo with `.gitignore` + CI-ready structure

### 🚧 In Progress
- Port remaining modules (Phẫu thuật, Bản đồ 2D, QR scanner, Cài đặt)
- Increase test coverage to 80%+
- GitHub Actions CI (test + build on every push)

### 🔮 Planned
- Migrate JWT storage from `localStorage` to httpOnly cookies (security hardening)
- Sentry integration for FE + BE error tracking
- Migrate frontend data fetching to TanStack Query (React Query)
- User management + role-based access control (RBAC)
- OpenAPI/Swagger spec generation

---

## 👤 Author

Built by **[@lee-hust](https://github.com/lee-hust)** — a full-stack learner from Hanoi University of Science and Technology (HUST).

This project is a personal learning artifact — not affiliated with any real hospital. Domain terms and screenshots are based on publicly available information.

---

## 📄 License

MIT — feel free to fork and learn from it.
