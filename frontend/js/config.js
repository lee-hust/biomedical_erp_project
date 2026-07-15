window.API_BASE_URL = 'http://localhost:3000';

/**
 * Animate a number from 0 to target with ease-out.
 * @param {HTMLElement} el
 * @param {number} target
 * @param {{ duration?: number, decimals?: number, format?: (v: number) => string }} opts
 */
window.animateCounter = function (el, target, opts) {
    if (!el) return;
    opts = opts || {};
    const duration = opts.duration || 1200; // Increased default duration to run slower and feel more premium
    const decimals = opts.decimals ?? 0;
    const format = typeof opts.format === 'function' ? opts.format : null;

    const targetNum = Number(target) || 0;

    // Apply smooth hardware-accelerated slide-in animation from left to right
    el.style.display = 'inline-block';
    el.style.opacity = '0';
    el.style.transform = 'translateX(-24px)';
    el.style.transition = `transform ${duration}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${duration}ms ease-out`;

    // Force repaint to register initial transition state
    void el.offsetHeight;

    el.style.opacity = '1';
    el.style.transform = 'translateX(0)';

    if (targetNum <= 0) {
        el.innerHTML = format ? format(0)
            : decimals > 0 ? '0,' + '0'.repeat(decimals) : '0';
        return;
    }

    const start = performance.now();

    function tick(now) {
        const p = Math.min((now - start) / duration, 1);
        const eased = 1 - (1 - p) * (1 - p); // Ease-out
        const current = targetNum * eased;

        if (format) {
            el.innerHTML = format(current);
        } else if (decimals > 0) {
            el.innerHTML = current.toFixed(decimals).replace('.', ',');
        } else {
            el.innerHTML = Math.round(current).toLocaleString('vi-VN');
        }

        if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
};
