export default function FormSection({ title, description, children, action = null, collapsible = false, expanded = true, onToggle, variant }) {
    const drawer = variant === 'drawer';
    return (
        <div className={drawer ? 'pb-5 mb-5 border-b border-[#ECECEF] last:border-b-0 last:pb-0 last:mb-0' : 'rounded-lg surface-card p-5 sm:p-6 mb-5'}>
            {title || description || collapsible ? (
                <div className={drawer ? 'flex items-center justify-between gap-2 mb-3' : 'flex items-center justify-between mb-4 pb-3 border-b border-[#ECECEF]'}>
                    <div className="min-w-0">
                        {title && (
                            <h2 className={drawer ? 'text-sm font-semibold text-slate-900' : 'text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2'}>
                                {title}
                            </h2>
                        )}
                        {description && <p className={drawer ? 'text-xs text-slate-500 mt-0.5' : 'text-sm text-slate-500 mt-0.5'}>{description}</p>}
                    </div>
                    {collapsible && (
                        <button
                            type="button"
                            onClick={onToggle}
                            aria-expanded={expanded}
                            className={`p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-zinc-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]
                                     ${expanded ? 'text-slate-600' : 'text-slate-400'}`}
                            aria-label={expanded ? 'Ciutkan bagian' : 'Bentangkan bagian'}
                        >
                            <svg className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                                xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>
                    )}
                    {action && (
                        <div className="shrink-0 ml-3">
                            {action}
                        </div>
                    )}
                </div>
            ) : null}

            {!collapsible || expanded ? (
                <div className="mt-2">
                    {children}
                </div>
            ) : null}
        </div>
    );
}
