/* ============================================================
 * BIOMEDICAL ERP — DASHBOARD MODULE
 * Sections:  0. Config  |  1. API  |  2. Renderers
 *            3. Chart   |  4. Sidebar UI  |  5. Mount
 * Data contract preserved from prior implementation — every
 * response field, DOM id, and endpoint kept intact so the
 * PostgreSQL layer (public.thiet_bi, public.vat_tu,
 * public.khoa_phong) remains fully backwards-compatible.
 * ============================================================ */

(function () {
    'use strict';

    // ---------- 0. CONFIG ----------
    const API = (window.API_BASE_URL || 'http://localhost:3000') + '/api/dashboard';
    const ENDPOINTS = {
        stats:          `${API}/stats`,
        suCo:           `${API}/su-co`,
        topVatTu:       `${API}/top-vat-tu`,
        topThietBiHong: `${API}/top-thiet-bi-hong`,
        suCoTheoKhoa:   `${API}/su-co-theo-khoa`,
        tinhTrangTheoKhoa: `${API}/tinh-trang-theo-khoa`,
    };

    const fmtVN = (n) => Number(n || 0).toLocaleString('vi-VN');
    const stripUnit = (s, unit) => (s == null ? '0,00' : s.toString().replace(unit, '').trim());
    const $ = (id) => document.getElementById(id);
    const setText = (id, txt) => { const el = $(id); if (el) el.innerText = txt; };

    // ---------- 1. API LAYER ----------
    async function fetchJSON(url) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
        return res.json();
    }

    // ---------- 2. RENDERERS ----------

    /** Apply a "critical-state" halo + pulse to a KPI card when its value crosses a threshold. */
    function applyKpiFocalPoint(kpiKey, isCritical, isWarning) {
        const card = document.querySelector(`[data-kpi="${kpiKey}"]`);
        if (!card) return;
        card.classList.toggle('glow-danger',  !!isCritical);
        card.classList.toggle('pulse-critical', !!isCritical);
        card.classList.toggle('glow-warning',  !isCritical && !!isWarning);
    }

    function renderStats(stats) {
        const s = stats || {};
        const nums = {
            'stat-tong-thiet-bi':          s.tong_thiet_bi,
            'stat-tong-vat-tu':            s.tong_vat_tu,
            'stat-thiet-bi-hoat-dong':     s.thiet_bi_hoat_dong,
            'stat-thiet-bi-loi':           s.thiet_bi_loi,
            'stat-thiet-bi-sap-kiem-dinh': s.sap_kiem_dinh,
            'stat-thiet-bi-qua-kiem-dinh': s.qua_kiem_dinh,
            'stat-ton-kho-thap':           s.ton_kho_thap,
        };
        Object.entries(nums).forEach(([id, v]) => {
            const el = $(id);
            if (el) animateCounter(el, v);
        });

        ['stat-tong-gia-tri-tai-san', 'stat-chi-phi-bao-tri-nam'].forEach(id => {
            const el = $(id);
            if (el) {
                const raw = stripUnit(s[id === 'stat-tong-gia-tri-tai-san' ? 'tong_gia_tri_tai_san' : 'chi_phi_bao_tri_nam'], ' tỷ');
                animateCounter(el, parseFloat(raw.replace(',', '.')), {
                    decimals: 2,
                    format: v => v.toFixed(2).replace('.', ',')
                });
            }
        });

        const elSua = $('stat-chi-phi-sua-chua-thang');
        if (elSua) {
            const raw = stripUnit(s.chi_phi_sua_chua_thang, ' triệu');
            const target = parseFloat(String(raw).replace(/\./g, '').replace(',', '.'));
            animateCounter(elSua, isNaN(target) ? 0 : target, {
                format: v => Math.round(v).toLocaleString('vi-VN')
            });
        }

        const lbl = $('stat-label-vattu-thap');
        if (lbl) lbl.innerText = `${fmtVN(s.ton_kho_thap)} mặt hàng hụt định mức`;

        // -- FOCAL POINTS: highlight urgent KPI cards --
        applyKpiFocalPoint('thiet-bi-loi',           Number(s.thiet_bi_loi)      > 0, false);
        applyKpiFocalPoint('thiet-bi-qua-kiem-dinh', Number(s.qua_kiem_dinh)     > 0, false);
        applyKpiFocalPoint('thiet-bi-sap-kiem-dinh', false, Number(s.sap_kiem_dinh) > 0);
        applyKpiFocalPoint('ton-kho-thap',           false, Number(s.ton_kho_thap) > 0);
    }

    function renderIncidents(list) {
        const box = $('bang-su-co-body');
        if (!box) return;
        if (!Array.isArray(list) || list.length === 0) {
            box.innerHTML = `<div class="dash-empty py-6">Không có sự cố cần xử lý ngay.</div>`;
            return;
        }
        box.innerHTML = list.map(sc => `
            <div class="incident-row glow-purple pulse-purple-critical animate-fade-in">
                <div>
                    <p class="font-bold text-gray-900 dark:text-gray-100">${escapeHtml(sc.ten_thiet_bi)}</p>
                    <p class="text-[11px] text-gray-400 font-medium mt-0.5">Khoa: ${escapeHtml(sc.ten_khoa)} • Lỗi: ${escapeHtml(sc.noi_dung_loi)}</p>
                </div>
                <span class="text-[10px] font-bold text-purple-600 bg-purple-100/80 dark:bg-purple-500/10 dark:text-purple-400 px-2 py-0.5 rounded-md shrink-0 ml-2">Vừa xong</span>
            </div>`).join('');
    }

    function renderTopVatTu(list) {
        const box = $('top-vat-tu-container');
        if (!box) return;
        if (!Array.isArray(list) || list.length === 0) {
            box.innerHTML = `<p class="text-center italic text-gray-400 py-4">Chưa có ghi nhận cấp phát vật tư nào.</p>`;
            return;
        }
        const max = Math.max(...list.map(v => parseInt(v.luong_cap_phat) || 1));
        const palette = ['bg-emerald-600', 'bg-emerald-500', 'bg-teal-500', 'bg-teal-400', 'bg-cyan-500'];
        box.innerHTML = list.map((vt, i) => {
            const val = parseInt(vt.luong_cap_phat) || 0;
            const pct = Math.max(Math.round((val / max) * 100), 15);
            const color = palette[i] || 'bg-teal-500';
            return `
                <div class="topn-row space-y-1">
                    <div class="flex justify-between text-gray-700 dark:text-slate-300">
                        <span class="truncate pr-2 text-gray-950 dark:text-slate-200 font-medium">${escapeHtml(vt.ten_vat_tu)}</span>
                        <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">${fmtVN(val)} đv</span>
                    </div>
                    <div class="topn-track">
                        <div class="topn-fill ${color}" style="width: ${pct}%"></div>
                    </div>
                </div>`;
        }).join('');
    }

    function renderTopThietBiHong(list) {
        const box = $('top-thiet-bi-container');
        if (!box) return;
        if (!Array.isArray(list) || list.length === 0) {
            box.innerHTML = `<p class="text-center italic text-gray-400 py-4">Chưa có ghi nhận thiết bị hỏng hóc nào.</p>`;
            return;
        }
        const max = Math.max(...list.map(t => parseInt(t.so_lan_sua) || 1));
        const palette = ['bg-blue-600', 'bg-blue-500', 'bg-blue-400', 'bg-sky-400', 'bg-cyan-400'];
        box.innerHTML = list.map((tb, i) => {
            const val = parseInt(tb.so_lan_sua) || 0;
            const pct = Math.max(Math.round((val / max) * 100), 15);
            const color = palette[i] || 'bg-blue-500';
            // First row (worst offender) gets a subtle danger glow to draw the eye.
            const glow = i === 0 ? 'glow-danger' : '';
            return `
                <div class="topn-row space-y-1 rounded-lg p-2 -mx-2 ${glow}">
                    <div class="flex justify-between text-gray-700 dark:text-slate-300">
                        <span class="truncate pr-2 font-medium text-gray-900 dark:text-slate-200" title="${escapeHtml(tb.ten_thiet_bi)}">${escapeHtml(tb.ten_thiet_bi)}</span>
                        <span class="shrink-0 font-mono font-bold text-red-500 dark:text-red-400">${val} lần</span>
                    </div>
                    <div class="topn-track">
                        <div class="topn-fill ${color}" style="width: ${pct}%"></div>
                    </div>
                </div>`;
        }).join('');
    }

    // Basic HTML escape to keep injected API text safe.
    function escapeHtml(s) {
        if (s == null) return '';
        return String(s).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    // ---------- 3. CHART: SỰ CỐ THEO KHOA ----------
    let _chartSuCoTheoKhoa = null;

    async function renderDepartmentIncidentChart() {
        const canvas = $('chart-su-co-theo-khoa');
        const empty  = $('chart-su-co-theo-khoa-empty');
        if (!canvas || typeof Chart === 'undefined') return;

        let data;
        try {
            data = await fetchJSON(ENDPOINTS.suCoTheoKhoa);
        } catch (err) {
            console.error('Lỗi tải dữ liệu sự cố theo khoa:', err);
            if (empty) {
                empty.classList.remove('hidden');
                empty.textContent = 'Không tải được dữ liệu sự cố';
                empty.classList.add('text-red-500');
            }
            return;
        }

        if (!data || data.length === 0) {
            if (empty) { empty.classList.remove('hidden'); empty.textContent = 'Chưa có sự cố nào đang mở'; }
            if (_chartSuCoTheoKhoa) { _chartSuCoTheoKhoa.destroy(); _chartSuCoTheoKhoa = null; }
            return;
        }
        if (empty) empty.classList.add('hidden');

        const ctx = canvas.getContext('2d');
        const buildGradient = () => {
            const g = ctx.createLinearGradient(0, 0, canvas.clientWidth, 0);
            g.addColorStop(0,   'rgba(139, 92,  246, 0.35)');
            g.addColorStop(0.5, 'rgba(139, 92,  246, 0.75)');
            g.addColorStop(1,   'rgba(109, 40,  217, 0.95)');
            return g;
        };

        const labels = data.map(r => r.ten_khoa);
        const values = data.map(r => r.so_luong_su_co);
        const maxVal = Math.max(...values, 1);
        const borderColors = values.map(v => v === maxVal ? 'rgba(139, 92, 246, 1)' : 'rgba(139, 92, 246, 0.55)');

        const isDark = document.documentElement.classList.contains('dark');
        const tickColor = isDark ? 'rgba(226, 232, 240, 0.85)' : 'rgba(51, 65, 85, 0.85)';
        const gridColor = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(100, 116, 139, 0.12)';

        if (_chartSuCoTheoKhoa) _chartSuCoTheoKhoa.destroy();

        _chartSuCoTheoKhoa = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Số thiết bị sự cố',
                    data: values,
                    backgroundColor: buildGradient(),
                    borderColor: borderColors,
                    borderWidth: 1.5,
                    borderRadius: 8,
                    borderSkipped: false,
                    barThickness: 'flex',
                    maxBarThickness: 22
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 900, easing: 'easeOutQuart' },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        titleColor: '#fff', bodyColor: '#fff', padding: 10,
                        callbacks: { label: (c) => ` ${c.parsed.x} thiết bị đang sự cố` }
                    }
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        ticks: { color: tickColor, precision: 0, font: { size: 10, weight: '600' } },
                        grid:  { color: gridColor, drawBorder: false }
                    },
                    y: {
                        ticks: { color: tickColor, font: { size: 11, weight: '700' } },
                        grid:  { display: false, drawBorder: false }
                    }
                }
            }
        });
    }

    function renderMapCells(data) {
        const grid = document.getElementById('tinh-trang-theo-khoa-grid');
        if (!grid) return;
        if (!data || data.length === 0) {
            grid.innerHTML = '<div class="col-span-3 text-center text-xs text-gray-400 py-6">Không có dữ liệu</div>';
            return;
        }
        grid.innerHTML = data.map(khoa => {
            const pct = khoa.ty_le;
            let statusClass = 'status-ok';
            let colorClass = 'text-blue-600 dark:text-blue-400';
            let subColor = 'text-gray-400';
            let subWeight = 'font-medium';
            if (pct < 50) {
                statusClass = 'status-crit';
                colorClass = 'text-purple-600 dark:text-purple-400';
                subColor = 'text-purple-500';
                subWeight = 'font-bold';
            } else if (pct < 80) {
                statusClass = 'status-warn';
                colorClass = 'text-teal-600 dark:text-teal-400';
                subColor = 'text-teal-500';
                subWeight = 'font-bold';
            }
            return `<div class="map-cell ${statusClass}">
                <p class="text-xs font-bold ${colorClass}">${khoa.ten_khoa}</p>
                <p class="text-[10px] ${subWeight} ${subColor} mt-1">Vận hành: ${pct}% (${khoa.so_hoat_dong}/${khoa.tong_so})</p>
            </div>`;
        }).join('');
    }

    // ---------- 4. SIDEBAR UI ----------
    function toggleStorageMenu() {
        const dropdown = $('storage-dropdown');
        const arrow = $('storage-arrow');
        if (dropdown) dropdown.classList.toggle('hidden');
        if (arrow)    arrow.classList.toggle('rotate-180');
    }
    window.toggleStorageMenu = toggleStorageMenu; // expose for inline onclick

    function collapseStorageMenuOnDashboard() {
        const p = window.location.pathname;
        if (p.includes('dashboard.html') || p.endsWith('/')) {
            $('storage-dropdown')?.classList.add('hidden');
            $('storage-arrow')?.classList.add('rotate-180');
        }
    }

    // ---------- 5. MOUNT ----------
    async function syncDashboard() {
        // Fire independent requests in parallel — noticeably faster first paint.
        const results = await Promise.allSettled([
            fetchJSON(ENDPOINTS.stats),
            fetchJSON(ENDPOINTS.suCo),
            fetchJSON(ENDPOINTS.topVatTu),
            fetchJSON(ENDPOINTS.topThietBiHong),
            fetchJSON(ENDPOINTS.tinhTrangTheoKhoa),
        ]);

        const [statsR, suCoR, topVtR, topTbR, tinhTrangR] = results;
        if (statsR.status === 'fulfilled') renderStats(statsR.value);
        else console.error('Không tải được thống kê:', statsR.reason);

        if (suCoR.status === 'fulfilled') renderIncidents(suCoR.value);
        if (topVtR.status === 'fulfilled') renderTopVatTu(topVtR.value);
        if (topTbR.status === 'fulfilled') renderTopThietBiHong(topTbR.value);
        if (tinhTrangR.status === 'fulfilled') renderMapCells(tinhTrangR.value);
        else console.error('Không tải được tình trạng theo khoa:', tinhTrangR.reason);

        // Update the "Cập nhật" chip label.
        const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        setText('live-refresh-label', `Cập nhật lúc ${now}`);
    }

    window.addEventListener('DOMContentLoaded', () => {
        collapseStorageMenuOnDashboard();
        syncDashboard();
        renderDepartmentIncidentChart();
    });

    // Expose a manual refresh hook for future refresh buttons / polling.
    window.dashboardRefresh = () => { syncDashboard(); renderDepartmentIncidentChart(); };
})();
