/* ============================================================
 * BIOMEDICAL ERP — LIVE BREAKING-NEWS TICKER
 * Hydrates .ticker-track with pre-formatted alert strings.
 * Endpoint: GET /api/dashboard/live-ticker-alerts → string[]
 * ============================================================ */

(function () {
    'use strict';

    const BASE = window.API_BASE_URL || 'http://localhost:3000';
    const ENDPOINT = `${BASE}/api/dashboard/live-ticker-alerts`;
    const REFRESH_MS = 120_000;       // 2 min — refetch while user is on the page
    const SCROLL_SPEED_PX_PER_SEC = 90; // cinematic pace; scales duration to content width
    const MIN_DURATION_SEC = 30;      // cap for very short content

    // Map the leading emoji tag → tone class for colour differentiation.
    const TONE_MAP = [
        { re: /^\[🚨/, tone: 'tone-critical' },
        { re: /^\[🔥/, tone: 'tone-critical' },
        { re: /^\[❌/, tone: 'tone-fault' },
        { re: /^\[⚠️/, tone: 'tone-warning' },
        { re: /^\[⏳/, tone: 'tone-warning' },
        { re: /^\[📦/, tone: 'tone-warning' },
        { re: /^\[✅/, tone: 'tone-info'    },
    ];

    // Phân loại cảnh báo theo NHÓM PHÂN HỆ dựa vào emoji-tag dẫn đầu.
    // Trang Thiết bị chỉ hiển thị cảnh báo thiết bị; trang Vật tư chỉ hiển thị
    // cảnh báo vật tư; Dashboard hiển thị tất cả. Bảng danh mục:
    //   Thiết bị:  🚨 Quá kiểm định | ❌ Sự cố    | ⚠️ Sắp kiểm định
    //   Vật tư:    🔥 Hết hạn      | 📦 Tồn kho thấp | ⏳ Sắp hết hạn
    const SCOPE_RULES = {
        thietbi: [/^\[🚨/, /^\[❌/, /^\[⚠️/],
        vattu:   [/^\[🔥/, /^\[📦/, /^\[⏳/],
        all:     null   // không lọc
    };

    // Câu fallback "an toàn" hiển thị khi không còn cảnh báo nào trong phạm vi.
    const SCOPE_EMPTY_MESSAGE = {
        thietbi: '[✅ AN TOÀN] Không phát hiện cảnh báo thiết bị nào cần xử lý.',
        vattu:   '[✅ AN TOÀN] Không phát hiện cảnh báo vật tư nào cần xử lý.',
        all:     '[✅ AN TOÀN] Không phát hiện cảnh báo tồn dư nào trên hệ thống.'
    };

    let lastFingerprint = null;
    let refreshTimer = null;

    function toneOf(str) {
        const hit = TONE_MAP.find(m => m.re.test(str));
        return hit ? hit.tone : 'tone-info';
    }

    /** Đọc scope từ <div class="ticker-bar" data-scope="..."> — mặc định 'all'. */
    function currentScope() {
        const bar = document.querySelector('.ticker-bar');
        const raw = bar && bar.dataset ? bar.dataset.scope : null;
        return SCOPE_RULES.hasOwnProperty(raw) ? raw : 'all';
    }

    /** Lọc danh sách cảnh báo theo scope. Emoji ✅ (an toàn) luôn được giữ. */
    function filterByScope(items, scope) {
        const rules = SCOPE_RULES[scope];
        if (!rules) return items;
        return items.filter(t => rules.some(re => re.test(t)) || /^\[✅/.test(t));
    }

    function escapeHtml(s) {
        if (s == null) return '';
        return String(s).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    // Wrap the "[XX ...]" tag in <strong> so CSS can highlight it.
    function formatItem(raw) {
        const escaped = escapeHtml(raw);
        return escaped.replace(/^(\[[^\]]+\])/, '<strong>$1</strong>');
    }

    function itemsHtml(items) {
        return items
            .map(t => `<span class="ticker-item ${toneOf(t)}">${formatItem(t)}</span>`)
            .join('<span class="ticker-sep">◆</span>');
    }

    function render(items, scope) {
        const track = document.querySelector('.ticker-track');
        if (!track) return;

        if (!items || items.length === 0) {
            items = [SCOPE_EMPTY_MESSAGE[scope] || SCOPE_EMPTY_MESSAGE.all];
        }

        const oneLoop = itemsHtml(items);
        // Duplicate the content so translateX(-50%) produces a perfectly
        // seamless loop with no visible jump between iterations.
        track.innerHTML = oneLoop + '<span class="ticker-sep">◆</span>' + oneLoop;

        // Reset animation so a fresh render starts from the right edge.
        track.style.animation = 'none';
        // Force reflow — read a layout property so the animation restart takes effect.
        void track.offsetWidth;

        // Content width of ONE copy (track.scrollWidth is the doubled width).
        const oneCopyPx = track.scrollWidth / 2;
        const duration  = Math.max(MIN_DURATION_SEC, Math.round(oneCopyPx / SCROLL_SPEED_PX_PER_SEC));
        track.style.animation = `marquee-scroll ${duration}s linear infinite`;
    }

    async function load() {
        const scope = currentScope();
        try {
            const res = await fetch(ENDPOINT, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const raw = await res.json();
            const items = filterByScope(Array.isArray(raw) ? raw : [], scope);
            // Fingerprint bao gồm cả scope để nếu người dùng đổi scope runtime
            // (hiếm) hoặc dữ liệu đổi thì đều re-render.
            const fp = scope + '|' + items.join('|');
            if (fp !== lastFingerprint) {
                lastFingerprint = fp;
                render(items, scope);
            }
        } catch (err) {
            console.warn('Ticker: không tải được dữ liệu cảnh báo:', err);
            if (lastFingerprint === null) {
                render(['[⏳ ĐANG KẾT NỐI] Hệ thống đang đồng bộ nguồn dữ liệu cảnh báo trực tuyến...'], scope);
            }
        }
    }

    // Pause polling while the tab is hidden to save cycles; resume on focus.
    function handleVisibility() {
        if (document.hidden) {
            if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
        } else {
            load();
            if (!refreshTimer) refreshTimer = setInterval(load, REFRESH_MS);
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        if (!document.querySelector('.ticker-track')) return;
        load();
        refreshTimer = setInterval(load, REFRESH_MS);
        document.addEventListener('visibilitychange', handleVisibility);
    });

    // Manual reload hook for future refresh buttons.
    window.tickerReload = () => { lastFingerprint = null; load(); };
})();
