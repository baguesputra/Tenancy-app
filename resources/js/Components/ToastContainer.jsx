import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';

export default function ToastContainer() {
    const { flash } = usePage().props;
    const [toasts, setToasts] = useState([]);

    useEffect(() => {
        const next = [];
        if (flash?.success) {
            next.push({ id: `success-${Date.now()}-${Math.random()}`, type: 'success', message: flash.success });
        }
        if (flash?.error) {
            next.push({ id: `error-${Date.now()}-${Math.random()}`, type: 'error', message: flash.error });
        }
        if (next.length === 0) return;

        setToasts((prev) => [...prev, ...next]);

        const timers = next
            .filter((t) => t.type === 'success')
            .map((t) =>
                setTimeout(() => {
                    setToasts((prev) => prev.filter((item) => item.id !== t.id));
                }, 4500)
            );

        return () => timers.forEach(clearTimeout);
    }, [flash?.success, flash?.error]);

    const dismiss = (id) => setToasts((prev) => prev.filter((item) => item.id !== id));

    if (toasts.length === 0) return null;

    return (
        <div
            className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[372px] max-w-[calc(100vw-2rem)] pointer-events-none print:hidden"
            aria-live="polite"
        >
            {toasts.map((toast) => {
                const isError = toast.type === 'error';
                return (
                    <div
                        key={toast.id}
                        role={isError ? 'alert' : 'status'}
                        className={`pointer-events-auto relative overflow-hidden rounded-xl border bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18),0_2px_8px_-2px_rgba(15,23,42,0.06)] animate-[slideUp_180ms_ease-out] ${
                            isError ? 'border-rose-200/90' : 'border-slate-200/90'
                        }`}
                    >
                        <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 w-[3.5px] ${isError ? 'bg-[#DC3A2B]' : 'bg-emerald-500'}`}
                        />

                        <div className="flex items-start gap-3 pl-4 pr-3 py-3">
                            <span
                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                                    isError
                                        ? 'bg-rose-50 text-[#DC3A2B] border-rose-200/80'
                                        : 'bg-emerald-50 text-emerald-600 border-emerald-200/80'
                                }`}
                                aria-hidden="true"
                            >
                                {isError ? (
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.1}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                                    </svg>
                                ) : (
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.3}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                    </svg>
                                )}
                            </span>

                            <div className="flex-1 min-w-0">
                                <p className={`text-[11px] font-bold uppercase tracking-wider ${isError ? 'text-[#DC3A2B]' : 'text-emerald-700'}`}>
                                    {isError ? 'Perhatian' : 'Berhasil'}
                                </p>
                                <p className="mt-0.5 text-xs sm:text-[13px] leading-snug whitespace-pre-line font-medium text-slate-700">
                                    {toast.message}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => dismiss(toast.id)}
                                aria-label="Tutup notifikasi"
                                className="shrink-0 h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        {!isError && (
                            <span
                                aria-hidden="true"
                                className="block h-[2px] w-full origin-left bg-emerald-500/70 animate-[toastShrink_4500ms_linear_forwards]"
                            />
                        )}
                    </div>
                );
            })}
        </div>
    );
}
