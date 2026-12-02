export default function FilterBar({ children }) {
    return (
        <div className="rounded-lg surface-toolbar p-3 mb-4">
            {children}
        </div>
    );
}

export function FilterReset({ onClick, label = 'Reset' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-600 hover:text-[#1B365D] rounded-lg hover:bg-[#F2F6FC] transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] shrink-0"
        >
            {label}
        </button>
    );
}
