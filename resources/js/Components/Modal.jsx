import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { IconX } from '@/Components/Icons';
import { lockBodyScroll } from '@/utils/bodyScrollLock';

export default function Modal({ open, onClose, title, icon, children, maxWidth = 'max-w-lg' }) {
    const titleId = useId();
    const dialogRef = useRef(null);
    const prevFocusRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!open) return undefined;

        prevFocusRef.current = document.activeElement;
        const unlockScroll = lockBodyScroll();

        const focusTimer = setTimeout(() => {
            const node = dialogRef.current;
            if (!node) return;
            const auto = node.querySelector('[autofocus], [data-autofocus]');
            if (auto instanceof HTMLElement) {
                auto.focus({ preventScroll: true });
            } else {
                const first = node.querySelector('input, select, textarea, button:not([disabled]), a[href]');
                if (first instanceof HTMLElement) first.focus({ preventScroll: true });
                else node.focus({ preventScroll: true });
            }
        }, 10);

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onCloseRef.current?.();
                return;
            }
            if (e.key !== 'Tab' || !dialogRef.current) return;

            const focusables = Array.from(
                dialogRef.current.querySelectorAll(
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

    if (!open || typeof document === 'undefined') return null;

    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                onClick={onClose}
                className="absolute inset-0 bg-[#1B365D]/35 backdrop-blur-[1.5px] transition-opacity duration-200"
                aria-hidden="true"
            />

            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                tabIndex={-1}
                className={`relative w-full ${maxWidth} bg-white rounded-lg border border-[#D8E1EC] shadow-2xl animate-[scaleIn_140ms_ease-out] focus:outline-none`}
            >
                <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E4EAF2]">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {icon && (
                            <div className="w-8 h-8 rounded-lg bg-[#1B365D]/5 flex items-center justify-center shrink-0" aria-hidden="true">
                                {icon}
                            </div>
                        )}
                        <h2 id={titleId} className="text-sm font-semibold text-slate-900 truncate">{title}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        aria-label="Tutup"
                    >
                        <IconX className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>

                <div data-scroll-lock-scrollable className="p-5 max-h-[75vh] overflow-y-auto overscroll-contain">
                    {children}
                </div>
            </div>
        </div>,
        document.body
    );
}
