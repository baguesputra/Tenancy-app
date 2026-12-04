import { useEffect, useId, useRef } from 'react';
import { IconX } from '@/Components/Icons';
import { lockBodyScroll } from '@/utils/bodyScrollLock';

export default function SlideOver({ open, onClose, title, subtitle, icon, children, footer, maxWidth = 'max-w-xl' }) {
    const titleId = useId();
    const panelRef = useRef(null);
    const prevFocusRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!open) return undefined;

        prevFocusRef.current = document.activeElement;
        const unlockScroll = lockBodyScroll();

        const focusTimer = setTimeout(() => {
            const node = panelRef.current;
            if (!node) return;
            const auto = node.querySelector('[autofocus], [data-autofocus]');
            if (auto instanceof HTMLElement) {
                auto.focus({ preventScroll: true });
            } else {
                const first = node.querySelector('input, select, textarea, button:not([disabled]), a[href]');
                if (first instanceof HTMLElement) first.focus({ preventScroll: true });
                else node.focus({ preventScroll: true });
            }
        }, 20);

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onCloseRef.current?.();
                return;
            }
            if (e.key !== 'Tab' || !panelRef.current) return;

            const focusables = Array.from(
                panelRef.current.querySelectorAll(
                    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                ),
            );
            if (focusables.length === 0) return;

            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('keydown', handleKeyDown);
            unlockScroll();
            const previous = prevFocusRef.current;
            prevFocusRef.current = null;
            if (previous && document.contains(previous)) {
                previous.focus?.({ preventScroll: true });
            }
        };
    }, [open]);

    return (
        <div
            aria-hidden={!open}
            className={`fixed inset-0 z-50 transition-[visibility] duration-200 ${open ? 'visible' : 'invisible pointer-events-none'}`}
        >
            <div
                onClick={onClose}
                className={`absolute inset-0 bg-[#0F1E36]/35 backdrop-blur-[1.5px] transition-opacity duration-200 ${
                    open ? 'opacity-100' : 'opacity-0'
                }`}
                aria-hidden="true"
            />

            <div
                ref={panelRef}
                role={open ? 'dialog' : undefined}
                aria-modal={open ? 'true' : undefined}
                aria-labelledby={open && title ? titleId : undefined}
                tabIndex={-1}
                className={`absolute inset-y-0 right-0 w-full ${maxWidth} bg-white border-l border-[#E2E5EA] shadow-2xl flex flex-col
                    transition-transform duration-200 ease-out focus:outline-none
                    ${open ? 'translate-x-0' : 'translate-x-full'}`}
            >
                <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E5EA] bg-white shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {icon && (
                            <div className="w-8 h-8 rounded-lg bg-[#0F1E36] text-white flex items-center justify-center shrink-0 [&_svg]:w-4 [&_svg]:h-4" aria-hidden="true">
                                {icon}
                            </div>
                        )}
                        <div className="min-w-0">
                            <h2 id={titleId} className="text-sm font-semibold text-slate-900 line-clamp-2">{title}</h2>
                            {subtitle && <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{subtitle}</p>}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F1E36]"
                        aria-label="Tutup"
                    >
                        <IconX className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>

                <div data-scroll-lock-scrollable className="flex-1 overflow-y-auto overscroll-contain p-5 bg-slate-50">
                    {children}
                </div>

                {footer && (
                    <div className="shrink-0 border-t border-[#E2E5EA] bg-white px-5 py-4">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
