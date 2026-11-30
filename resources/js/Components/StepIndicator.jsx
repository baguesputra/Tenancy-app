import { IconCheck } from '@/Components/Icons';

export default function StepIndicator({ steps, currentStep, onSelect = null, hint = null }) {
    return (
        <div className="surface-card rounded-xl px-4 py-3.5 sm:px-5 sm:py-4 mb-5">
            <p className="sr-only" aria-live="polite">
                Langkah {currentStep} dari {steps.length}: {steps[currentStep - 1]}
            </p>

            <div className="mb-2.5 flex items-center justify-between gap-2 sm:hidden">
                <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500">
                    Langkah {currentStep}/{steps.length}
                </span>
                <span className="truncate text-xs font-semibold text-slate-900">
                    {steps[currentStep - 1]}
                </span>
            </div>

            <ol aria-label="Langkah pengisian" className="flex items-start">
                {steps.map((label, idx) => {
                    const stepNum = idx + 1;
                    const isCompleted = stepNum < currentStep;
                    const isActive = stepNum === currentStep;
                    const clickable = !!onSelect && stepNum !== currentStep;

                    const badge = (
                        <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums transition-colors duration-200 motion-reduce:transition-none ${
                                isActive
                                    ? 'bg-[#0F1E36] text-white ring-4 ring-[#0F1E36]/10'
                                    : isCompleted
                                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                    : 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200'
                            }`}
                        >
                            {isCompleted ? (
                                <IconCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                                stepNum
                            )}
                        </span>
                    );

                    const caption = (
                        <span
                            className={`mt-1.5 hidden whitespace-nowrap text-[11px] sm:block ${
                                isActive
                                    ? 'font-semibold text-slate-900'
                                    : isCompleted
                                    ? 'font-medium text-slate-700'
                                    : 'text-slate-400'
                            }`}
                        >
                            {label}
                        </span>
                    );

                    return (
                        <li key={label} className={`flex items-start ${idx < steps.length - 1 ? 'flex-1' : ''}`}>
                            {clickable ? (
                                <button
                                    type="button"
                                    onClick={() => onSelect(stepNum)}
                                    aria-label={`Ke langkah ${stepNum}: ${label}`}
                                    className="flex shrink-0 flex-col items-center rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F1E36]"
                                >
                                    {badge}
                                    {caption}
                                </button>
                            ) : (
                                <div className="flex shrink-0 flex-col items-center" aria-current={isActive ? 'step' : undefined}>
                                    {badge}
                                    {caption}
                                </div>
                            )}
                            {idx < steps.length - 1 && (
                                <div
                                    aria-hidden="true"
                                    className={`mt-4 mx-2 h-0.5 flex-1 transition-colors duration-300 motion-reduce:transition-none ${
                                        isCompleted ? 'bg-emerald-400/70' : 'bg-slate-200'
                                    }`}
                                />
                            )}
                        </li>
                    );
                })}
            </ol>

            {hint && (
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                    {hint}
                </p>
            )}
        </div>
    );
}
