let lockCount = 0;
let lockedX = 0;
let lockedY = 0;
let lastTouchY = 0;
let cleanupListeners = null;

const SCROLL_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'PageUp',
    'PageDown',
    'Home',
    'End',
    ' ',
]);

function findScrollableContainer(target) {
    if (!(target instanceof Element)) return null;
    return target.closest('[data-scroll-lock-scrollable]');
}

function canContainerScroll(el, deltaY) {
    if (!el) return false;
    if (el.scrollHeight <= el.clientHeight + 1) return false;
    if (deltaY < 0 && el.scrollTop <= 0) return false;
    if (deltaY > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return false;
    return true;
}

function isEditableTarget(target) {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Mengunci scroll halaman latar belakang TANPA menyentuh `overflow` atau
 * `paddingRight` pada `html`/`body`. Scrollbar kanan tetap utuh sehingga
 * nol pergeseran layout (0px shift) saat modal/drawer dibuka maupun ditutup.
 */
export function lockBodyScroll() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return () => {};
    }

    if (lockCount === 0) {
        lockedX = window.scrollX;
        lockedY = window.scrollY;

        const onWheel = (e) => {
            const container = findScrollableContainer(e.target);
            if (!canContainerScroll(container, e.deltaY)) {
                e.preventDefault();
            }
        };

        const onTouchStart = (e) => {
            if (e.touches.length === 1) {
                lastTouchY = e.touches[0].clientY;
            }
        };

        const onTouchMove = (e) => {
            if (e.touches.length !== 1) return;
            const currentY = e.touches[0].clientY;
            const deltaY = lastTouchY - currentY;
            lastTouchY = currentY;
            const container = findScrollableContainer(e.target);
            if (!canContainerScroll(container, deltaY)) {
                e.preventDefault();
            }
        };

        const onKeyDown = (e) => {
            if (!SCROLL_KEYS.has(e.key)) return;
            if (isEditableTarget(e.target)) return;
            const container = findScrollableContainer(e.target);
            if (!container || container.scrollHeight <= container.clientHeight + 1) {
                e.preventDefault();
            }
        };

        const onWindowScroll = () => {
            if (window.scrollX !== lockedX || window.scrollY !== lockedY) {
                window.scrollTo(lockedX, lockedY);
            }
        };

        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchmove', onTouchMove, { passive: false });
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('scroll', onWindowScroll, { passive: true });

        cleanupListeners = () => {
            window.removeEventListener('wheel', onWheel);
            window.removeEventListener('touchstart', onTouchStart);
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('scroll', onWindowScroll);
        };
    }

    lockCount += 1;
    let released = false;

    return () => {
        if (released) return;
        released = true;
        lockCount = Math.max(0, lockCount - 1);

        if (lockCount === 0 && cleanupListeners) {
            cleanupListeners();
            cleanupListeners = null;
        }
    };
}
