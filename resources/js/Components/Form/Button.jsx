const variants = {
    primary: 'bg-[#1B365D] text-white shadow-2xs hover:bg-[#152B4A] disabled:bg-slate-300 focus-visible:outline-[#1B365D]',
    success: 'bg-[#1FA24C] text-white hover:bg-[#178a3f] disabled:bg-slate-300 focus-visible:outline-[#1FA24C]',
    danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-slate-300 focus-visible:outline-red-600',
    warning: 'bg-[#F59E0B] text-white hover:bg-[#d97706] disabled:bg-slate-300 focus-visible:outline-[#F59E0B]',
    secondary: 'bg-white text-slate-700 border border-slate-300 shadow-2xs hover:bg-slate-50 hover:border-slate-400 hover:text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-[#1B365D]',
    ghost: 'text-[#1B365D] hover:bg-[#1B365D]/8 disabled:text-slate-400 focus-visible:outline-[#1B365D]',
};

const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2.5 text-sm min-h-[40px]',
    lg: 'px-5 py-3 text-sm min-h-[44px]',
};

export default function Button({
    variant = 'primary',
    size = 'md',
    className = '',
    children,
    loading = false,
    iconLeft = null,
    iconRight = null,
    ...props
}) {
    const isLightSurface = variant === 'secondary' || variant === 'ghost';

    return (
        <button
            className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium
                transition-colors duration-150
                focus-visible:outline-2 focus-visible:outline-offset-2
                disabled:cursor-not-allowed
                ${sizes[size] || sizes.md}
                ${variants[variant] || variants.primary}
                ${className}`}
            {...props}
            disabled={loading || props.disabled}
        >
            {iconLeft && !loading && (
                <span className="h-4 w-4 shrink-0" aria-hidden="true">{iconLeft}</span>
            )}
            {loading ? (
                <>
                    <span className="flex h-4 w-4 items-center justify-center shrink-0" aria-hidden="true">
                        <svg
                            className={`animate-spin h-3.5 w-3.5 ${isLightSurface ? 'text-[#1B365D]' : 'text-white'}`}
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                        >
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                    </span>
                    {children}
                </>
            ) : (
                <>
                    {children}
                    {iconRight && (
                        <span className="h-4 w-4 shrink-0" aria-hidden="true">{iconRight}</span>
                    )}
                </>
            )}
        </button>
    );
}
