// HoloNet TV: injected into every page the launcher's web view opens (see WebTvWindow), before the
// page's own scripts run. It only changes how the page looks and is navigated on this screen: a
// TV focus ring, D-pad focus navigation between the page's own links and buttons, and simple
// video controls. It never reads the page's data to store or send anywhere.
//
// The launcher calls window.holonet.press(button) for each controller button and
// window.holonet.status() for the diagnostics bar.
(() => {
    if (window.holonet) {
        return;
    }

    // Marks the focused element (the ring itself is drawn separately, see trackRing).
    const FOCUS_CLASS = 'holonet-focus';
    const SKIP_SECONDS = 10;

    // Things a remote can act on: links, buttons and anything the page itself makes focusable.
    const FOCUSABLE = [
        'a[href]', 'button', 'input', 'select', 'textarea', 'summary',
        '[role="button"]', '[role="link"]', '[role="tab"]', '[role="menuitem"]', '[role="option"]',
        '[role="checkbox"]', '[role="switch"]', '[tabindex]:not([tabindex="-1"])'
    ].join(',');

    // Edges within this many pixels count as the same row or column, as in the launcher's
    // SpatialNavigator, so layout rounding never makes a farther element win.
    const SAME_LINE_TOLERANCE = 1;

    // The focus ring is its own layer over the whole page, following the focused element, rather
    // than an outline on the element: sites put their rows in clipping containers and layer
    // artwork over their tiles, which would cut an outline off or cover it.
    const RING_OFFSET = 6;
    const STYLE = `
        html { scrollbar-width: none !important; }
        ::-webkit-scrollbar { display: none !important; }
        .holonet-focus { outline: none !important; }
        #holonet-ring {
            position: fixed;
            z-index: 2147483647;
            pointer-events: none;
            border: 4px solid #ffffff;
            border-radius: 14px;
            box-shadow: 0 0 0 6px rgba(0, 0, 0, 0.45), 0 14px 40px rgba(0, 0, 0, 0.7);
            transition: left 120ms ease-out, top 120ms ease-out, width 120ms ease-out, height 120ms ease-out;
            display: none;
        }`;

    let current = null;
    let ring = null;
    const drm = {};

    function injectStyle() {
        if (document.getElementById('holonet-tv-style') || !document.head) {
            return;
        }

        const style = document.createElement('style');
        style.id = 'holonet-tv-style';
        style.textContent = STYLE;
        document.head.appendChild(style);
    }

    // Keeps the ring on the focused element every frame, so it follows smooth scrolling and
    // the page's own animations, and hides it when nothing is focused.
    function trackRing() {
        if (!ring || !ring.isConnected) {
            ring = document.getElementById('holonet-ring') ?? document.createElement('div');
            ring.id = 'holonet-ring';
            (document.body ?? document.documentElement).appendChild(ring);
        }

        if (current && current.isConnected) {
            const r = current.getBoundingClientRect();
            ring.style.display = 'block';
            ring.style.left = `${r.left - RING_OFFSET}px`;
            ring.style.top = `${r.top - RING_OFFSET}px`;
            ring.style.width = `${r.width + RING_OFFSET * 2}px`;
            ring.style.height = `${r.height + RING_OFFSET * 2}px`;
        } else {
            ring.style.display = 'none';
        }

        requestAnimationFrame(trackRing);
    }

    function isShown(element) {
        const rect = element.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) {
            return false;
        }

        const style = getComputedStyle(element);
        return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0
            && !element.closest('[aria-hidden="true"], [inert]') && !element.disabled;
    }

    // A tile is often a link wrapping a button of the same size; only the outer one counts.
    function isInnerTwin(element) {
        const outer = element.parentElement?.closest(FOCUSABLE);
        if (!outer) {
            return false;
        }

        const a = element.getBoundingClientRect();
        const b = outer.getBoundingClientRect();
        return Math.abs(a.left - b.left) < 4 && Math.abs(a.top - b.top) < 4
            && Math.abs(a.width - b.width) < 4 && Math.abs(a.height - b.height) < 4;
    }

    function targets() {
        return [...document.querySelectorAll(FOCUSABLE)].filter(e => isShown(e) && !isInnerTwin(e));
    }

    const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

    function isInDirection(from, to, direction) {
        const a = center(from), b = center(to);
        switch (direction) {
            case 'left': return b.x < a.x && to.right <= from.left + SAME_LINE_TOLERANCE;
            case 'right': return b.x > a.x && to.left >= from.right - SAME_LINE_TOLERANCE;
            case 'up': return b.y < a.y && to.bottom <= from.top + SAME_LINE_TOLERANCE;
            default: return b.y > a.y && to.top >= from.bottom - SAME_LINE_TOLERANCE;
        }
    }

    function gap(from, to, direction) {
        switch (direction) {
            case 'left': return from.left - to.right;
            case 'right': return to.left - from.right;
            case 'up': return from.top - to.bottom;
            default: return to.top - from.bottom;
        }
    }

    function crossAxisOffset(from, to, direction) {
        const a = center(from), b = center(to);
        return direction === 'left' || direction === 'right' ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x);
    }

    // The nearest element that way, then the best lined up among those as near: the launcher's
    // SpatialNavigator.FindNext, so moving around a website feels like moving around Home.
    function findNext(from, candidates, direction) {
        const scored = candidates
            .map(element => ({ element, rect: element.getBoundingClientRect() }))
            .filter(c => isInDirection(from, c.rect, direction))
            .map(c => ({ ...c, gap: gap(from, c.rect, direction), offset: crossAxisOffset(from, c.rect, direction) }));
        if (scored.length === 0) {
            return null;
        }

        const nearest = Math.min(...scored.map(c => c.gap));
        return scored
            .filter(c => c.gap - nearest < SAME_LINE_TOLERANCE)
            .reduce((best, c) => (c.offset < best.offset ? c : best))
            .element;
    }

    // With nothing focused yet, start from the element nearest the top-left of the screen.
    function firstTarget(candidates) {
        const onScreen = candidates.filter(e => {
            const r = e.getBoundingClientRect();
            return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
        });
        const pool = onScreen.length > 0 ? onScreen : candidates;
        return pool.reduce((best, e) => {
            const r = e.getBoundingClientRect(), b = best?.getBoundingClientRect();
            return !b || r.top + r.left < b.top + b.left ? e : best;
        }, null);
    }

    function focus(element) {
        if (!element) {
            return false;
        }

        current?.classList.remove(FOCUS_CLASS);
        current = element;
        element.classList.add(FOCUS_CLASS);
        element.focus({ preventScroll: true });
        element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
        return true;
    }

    function hasCurrent() {
        return current !== null && current.isConnected && isShown(current);
    }

    function move(direction) {
        const candidates = targets();
        if (!hasCurrent()) {
            return focus(firstTarget(candidates));
        }

        return focus(findNext(current.getBoundingClientRect(), candidates.filter(e => e !== current), direction));
    }

    // The video filling most of the screen, if one is playing or paused there.
    function mainVideo() {
        const area = innerWidth * innerHeight;
        return [...document.querySelectorAll('video')]
            .filter(v => v.readyState > 0)
            .map(v => ({ v, r: v.getBoundingClientRect() }))
            .filter(({ r }) => r.width * r.height > area * 0.6)
            .map(({ v }) => v)[0] ?? null;
    }

    function activate() {
        if (!hasCurrent()) {
            return move('down');
        }

        if (current.matches('input, textarea, select')) {
            current.focus();
            return true;
        }

        current.click();
        return true;
    }

    // Closes what's open on the page; 'history' asks the launcher to go back a page instead.
    function back() {
        if (document.fullscreenElement) {
            document.exitFullscreen();
            return 'handled';
        }

        const target = document.activeElement ?? document.body;
        const escape = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true };
        const delivered = target.dispatchEvent(new KeyboardEvent('keydown', escape));
        target.dispatchEvent(new KeyboardEvent('keyup', escape));
        const dialogOpen = document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]');
        return !delivered || dialogOpen ? 'handled' : 'history';
    }

    function clearFocus() {
        current?.classList.remove(FOCUS_CLASS);
        current?.blur();
        current = null;
    }

    // While a video fills the screen and nothing else is focused, select plays and pauses and
    // left/right skip, like the launcher's own playback controls. Up and down move focus to the
    // player's own buttons, which then navigate as usual, and back returns to watching.
    function press(button) {
        const video = mainVideo();
        const onPlayerButton = video && hasCurrent() && !current.contains(video) && !video.contains(current);
        if (video && !onPlayerButton) {
            switch (button) {
                case 'confirm':
                    video.paused ? video.play() : video.pause();
                    return 'handled';
                case 'left':
                case 'right':
                    video.currentTime = Math.max(0, video.currentTime + (button === 'left' ? -SKIP_SECONDS : SKIP_SECONDS));
                    return 'handled';
            }
        }

        if (onPlayerButton && button === 'cancel') {
            clearFocus();
            return 'handled';
        }

        switch (button) {
            case 'up':
            case 'down':
            case 'left':
            case 'right':
                move(button);
                return 'handled';
            case 'confirm':
                activate();
                return 'handled';
            case 'cancel':
                return back();
            default:
                return 'ignored';
        }
    }

    async function probe(keySystem, robustness) {
        try {
            await navigator.requestMediaKeySystemAccess(keySystem, [{
                initDataTypes: ['cenc'],
                videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.640028"', robustness }]
            }]);
            return true;
        } catch {
            return false;
        }
    }

    // What copy protection this engine offers the page, which decides whether, and in what
    // quality, streaming services will play.
    async function probeDrm() {
        drm.widevine = await probe('com.widevine.alpha', '');
        drm.playready = await probe('com.microsoft.playready.recommendation', '');
        drm.playreadyHardware = await probe('com.microsoft.playready.recommendation', '3000');
    }

    function status() {
        const video = mainVideo() ?? document.querySelector('video');
        return {
            drm,
            video: video && video.videoWidth > 0 ? { width: video.videoWidth, height: video.videoHeight } : null
        };
    }

    document.addEventListener('DOMContentLoaded', () => {
        injectStyle();
        trackRing();
    });
    injectStyle();
    probeDrm();

    window.holonet = { press, status };
})();
