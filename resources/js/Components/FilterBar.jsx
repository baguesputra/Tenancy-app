export default function FilterBar({ children }) {
    return (
        <div className="rounded-xl surface-toolbar p-2.5 sm:p-3 mb-4">
            {children}
        </div>
    );
}

export function FilterReset({ onClick, label = 'Reset' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-600 hover:text-[#0F1E36] rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F1E36] shrink-0"
        >
            {label}
        </button>
    );
}
