/* ============================================================
 * BIOMEDICAL ERP — THEME CONTROLLER
 * Bulletproof light/dark switcher with:
 *   • Anti-flicker inline boot (see snippet in <head>)
 *   • toggleTheme() + toggleDarkMode() (backwards-compat alias)
 *   • color-scheme sync for native form controls
 *   • OS-level prefers-color-scheme reactivity
 *   • Cross-tab sync via storage event
 *   • Sidebar storage-menu + flatpickr helpers preserved
 *
 * FLICKER-FREE LOADING — paste this snippet as the FIRST thing
 * inside <head> on every page, BEFORE any CSS or content:
 *
 *   <script>
 *   (function(){
 *     try {
 *       var t = localStorage.getItem('theme');
 *       var dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
 *       var el = document.documentElement;
 *       if (dark) el.classList.add('dark');
 *       el.style.colorScheme = dark ? 'dark' : 'light';
 *     } catch (_) {}
 *   })();
 *   </script>
 * ============================================================ */

(function () {
    'use strict';

    const COLLAPSE_KEY = 'sidebar-collapsed';
    try {
        if (localStorage.getItem(COLLAPSE_KEY) === 'true') {
            document.documentElement.classList.add('sidebar-collapsed');
        }
    } catch (_) {}

    const STORAGE_KEY = 'theme';
    const DARK_QUERY  = '(prefers-color-scheme: dark)';

    function isDark() {
        return document.documentElement.classList.contains('dark');
    }

    function resolveTheme(pref) {
        if (pref === 'dark' || pref === 'light') return pref;
        return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
    }

    /**
     * Apply a theme choice ('dark' | 'light' | 'system').
     * Idempotent — safe to call on load, on toggle, on OS-pref change.
     */
    function applyTheme(pref) {
        const resolved = resolveTheme(pref);
        const html = document.documentElement;
        const wasDark = html.classList.contains('dark');
        const nowDark = resolved === 'dark';

        html.classList.toggle('dark', nowDark);
        html.style.colorScheme = resolved;   // native controls follow (scrollbars, date pickers)
        html.dataset.theme = resolved;       // css hook if you prefer [data-theme] over .dark

        if (wasDark !== nowDark) {
            html.dispatchEvent(new CustomEvent('themechange', { detail: { theme: resolved } }));
        }
        syncIcons(nowDark);
    }

    /** Update every icon element that participates in the theme toggle. */
    function syncIcons(dark) {
        document.querySelectorAll('#dark-mode-icon, [data-theme-icon]').forEach(el => {
            el.className = dark
                ? 'fa-solid fa-moon text-sm text-blue-400'
                : 'fa-solid fa-sun text-sm text-amber-500';
        });
    }

    /**
     * User-initiated flip. Writes the choice to localStorage so it
     * survives reloads. Icon + native controls update smoothly because
     * CSS handles the actual colour transitions.
     */
    function toggleTheme() {
        const next = isDark() ? 'light' : 'dark';
        try { localStorage.setItem(STORAGE_KEY, next); } catch (_) {}
        applyTheme(next);
    }

    // Public surface (backwards-compat alias for existing onclick handlers)
    window.toggleTheme     = toggleTheme;
    window.toggleDarkMode  = toggleTheme;
    window.applyTheme      = applyTheme;

    // OS-level preference change — only auto-follow if user hasn't picked one.
    try {
        window.matchMedia(DARK_QUERY).addEventListener('change', () => {
            if (!localStorage.getItem(STORAGE_KEY)) applyTheme('system');
        });
    } catch (_) { /* Safari <14 fallback: no listener; user can still toggle */ }

    // Cross-tab sync — a toggle in another tab propagates here.
    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
            applyTheme(e.newValue);
        }
    });

    // On DOM ready, just make sure the icons match the theme the inline
    // boot snippet already applied. The .dark class is already correct
    // from the boot, so we do NOT re-apply theme here — that would flicker.
    function onReady(fn) {
        if (document.readyState !== 'loading') fn();
        else document.addEventListener('DOMContentLoaded', fn);
    }

    onReady(() => {
        syncIcons(isDark());
        autoSyncSidebarStorageMenu();
        initSidebarCollapse();
        setTimeout(initGlobalDateFormat, 200);
    });

    /* =========================================================
     * SIDEBAR STORAGE-MENU HELPERS (preserved from prior theme.js)
     * ========================================================= */

    function toggleStorageMenu() {
        const dropdown = document.getElementById('storage-dropdown');
        const arrow    = document.getElementById('storage-arrow');
        if (dropdown) dropdown.classList.toggle('hidden');
        if (arrow)    arrow.classList.toggle('rotate-180');
    }
    window.toggleStorageMenu = toggleStorageMenu;

    function autoSyncSidebarStorageMenu() {
        const dropdown = document.getElementById('storage-dropdown');
        const arrow    = document.getElementById('storage-arrow');
        if (!dropdown) return;
        const path = window.location.pathname.toLowerCase();
        const isKho = path.includes('thietbi') || path.includes('vattu') || path.includes('sinhmavattu');
        dropdown.classList.toggle('hidden', !isKho);
        if (arrow) arrow.classList.toggle('rotate-180', isKho);
    }

    /* =========================================================
     * GLOBAL DATE-FORMAT (flatpickr) — normalise Vietnamese DD/MM/YYYY
     * ========================================================= */

    function initGlobalDateFormat() {
        if (typeof flatpickr === 'undefined') return;
        flatpickr('input[type=date]', {
            dateFormat: 'Y-m-d',
            altInput: true,
            altFormat: 'd/m/Y',
            locale: (typeof flatpickr.l10ns !== 'undefined' && flatpickr.l10ns.vn) ? flatpickr.l10ns.vn : 'default',
            onChange: function (_dates, _str, inst) {
                inst.element.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });
    }

    /* =========================================================
     * SIDEBAR COLLAPSE CONTROLLER (FULL CLOSE)
     * ========================================================= */

    function initSidebarCollapse() {
        const aside = document.querySelector('aside');
        if (!aside) return;

        // 1. Inject hamburger button into the header
        const header = document.querySelector('header');
        if (header) {
            let headerToggle = header.querySelector('.sidebar-toggle-btn-header');
            if (!headerToggle) {
                headerToggle = document.createElement('button');
                headerToggle.className = 'p-2 mr-4 bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 rounded-xl hover:bg-gray-200 dark:hover:bg-slate-700 transition shadow-sm cursor-pointer flex items-center justify-center w-9 h-9 sidebar-toggle-btn-header';
                headerToggle.innerHTML = '<i class="fa-solid fa-bars text-sm"></i>';
                headerToggle.title = 'Ẩn/Hiện thanh menu';

                // Insert at the very beginning of the header
                if (header.firstElementChild) {
                    header.insertBefore(headerToggle, header.firstElementChild);
                } else {
                    header.appendChild(headerToggle);
                }
            }

            // Bind click to header button
            headerToggle.addEventListener('click', toggleSidebar);
        }

        // 2. Also bind to the existing "Thu gọn menu" button in the sidebar if it exists
        const sidebarToggle = aside.querySelector('button.sidebar-toggle-btn') || 
                              Array.from(aside.querySelectorAll('button')).find(btn => btn.textContent.includes('Thu gọn'));
        if (sidebarToggle) {
            sidebarToggle.classList.add('sidebar-toggle-btn');
            sidebarToggle.addEventListener('click', toggleSidebar);
        }

        function toggleSidebar() {
            const isCollapsed = document.documentElement.classList.toggle('sidebar-collapsed');
            try {
                localStorage.setItem(COLLAPSE_KEY, isCollapsed);
            } catch (_) {}
        }
    }

    // ========== KHỞI TẠO SOCKET.IO CLIENT & TOAST REAL-TIME ==========
    function setupSocketConnection() {
        // @ts-ignore
        if (typeof io === 'undefined') return;
        const baseUrl = window.API_BASE_URL || 'http://localhost:3000';
        // @ts-ignore
        const socket = io(baseUrl);
        
        socket.on('thong_bao_he_thong', (data) => {
            showRealtimeToast(data.message);
        });
    }

    function showRealtimeToast(msg) {
        // Tạo thẻ toast ngoài màn hình
        const toast = document.createElement('div');
        toast.className = "fixed top-5 right-5 z-[9999] bg-[#0c2340]/95 dark:bg-slate-900/95 border border-blue-500/30 text-white px-5 py-4 rounded-2xl shadow-2xl flex items-center space-x-3.5 max-w-sm transform translate-y-[-24px] opacity-0 transition-all duration-300 pointer-events-none backdrop-blur-md";
        
        toast.innerHTML = `
            <div class="bg-blue-600 text-white p-2.5 rounded-xl flex items-center justify-center w-9 h-9 shadow-md">
                <i class="fa-solid fa-bell text-sm"></i>
            </div>
            <div class="flex-1 min-w-[200px]">
                <span class="text-[9px] font-black uppercase text-blue-400 block tracking-wider">Thông báo hệ thống</span>
                <p class="text-xs font-bold text-gray-100 dark:text-slate-200 mt-0.5">${msg}</p>
            </div>
            <button class="text-gray-400 hover:text-white transition cursor-pointer text-xs" onclick="this.parentElement.remove()">
                <i class="fa-solid fa-xmark"></i>
            </button>
        `;
        
        document.body.appendChild(toast);
        
        // Kích hoạt animation slide-in
        setTimeout(() => {
            toast.classList.remove('translate-y-[-24px]', 'opacity-0', 'pointer-events-none');
        }, 100);
        
        // Tự động đóng sau 6 giây
        setTimeout(() => {
            toast.classList.add('translate-y-[-24px]', 'opacity-0', 'pointer-events-none');
            setTimeout(() => toast.remove(), 300);
        }, 6000);
    }

    // Tự động tải nạp thư viện Socket.io từ CDN nếu chưa có
    document.addEventListener("DOMContentLoaded", () => {
        // @ts-ignore
        if (typeof io === 'undefined') {
            const script = document.createElement('script');
            script.src = "https://cdn.socket.io/4.7.4/socket.io.min.js";
            script.onload = () => {
                setupSocketConnection();
            };
            document.head.appendChild(script);
        } else {
            setupSocketConnection();
        }
    });
})();
