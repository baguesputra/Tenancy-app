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

    const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

    if (toasts.length === 0) return null;

    return (
        <div
            className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[360px] max-w-[calc(100vw-2rem)] pointer-events-none print:hidden"
            aria-live="polite"
        >
            {toasts.map((toast) => {
                const isError = toast.type === 'error';
                return (
                    <div
                        key={toast.id}
                        role={isError ? 'alert' : 'status'}
                        className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-lg bg-white text-sm transition-all ${
                            isError ? 'border-red-200 text-red-700' : 'border-emerald-200 text-slate-800'
                        }`}
                    >
                        <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                                isError ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'
                            }`}
                            aria-hidden="true"
                        >
                            {isError ? (
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                                </svg>
                            ) : (
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                            )}
                        </span>
                        <p className="flex-1 min-w-0 text-xs sm:text-[13px] leading-snug whitespace-pre-line font-medium">
                            {toast.message}
                        </p>
                        <button
                            type="button"
                            onClick={() => dismiss(toast.id)}
                            aria-label="Tutup notifikasi"
                            className="shrink-0 p-0.5 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F1E36]"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
