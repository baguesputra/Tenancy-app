export default function SelectInput({ error, className = '', loading = false, ...props }) {
    return (
        <div className="relative min-w-0">
            <select
                className={`w-full pl-3.5 ${loading ? 'pr-10' : 'pr-9'} py-2.5 text-sm text-slate-900 bg-white
                    border rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-0
                    transition-colors duration-150
                    appearance-none
                    bg-[url('data:image/svg+xml;charset=UTF-8,%3csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2364748b%27 stroke-width=%272%27%3e%3cpolyline points=%276 9 12 15 18 9%27/%3e%3c/svg%3e')]
                    bg-no-repeat bg-[right_0.75rem_center] bg-[length:1rem]
                    ${error
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-slate-300 focus:border-[#0F1E36] focus:ring-[#0F1E36]/10'
                    }
                    ${loading ? 'opacity-70' : ''}
                    ${className}`}
                {...props}
            />

            {loading && (
                <div className="absolute right-8 top-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center pointer-events-none">
                    <svg className="animate-spin h-3.5 w-3.5 text-slate-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                </div>
            )}
        </div>
    );
}
