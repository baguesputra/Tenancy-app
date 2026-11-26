export default function FilterBar({ children }) {
    return (
        <div className="bg-white rounded-lg border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,30,54,0.04)] p-3 mb-4">
            {children}
        </div>
    );
}

export function FilterReset({ onClick, label = 'Reset' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="px-3 py-2 min-h-[44px] text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F1E36] shrink-0"
        >
            {label}
        </button>
    );
}
