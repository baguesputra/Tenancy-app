import { useState, useEffect } from 'react';
import { IconX } from '@/Components/Icons';

export default function TextInput({
    error,
    className = '',
    loading = false,
    clearable = false,
    leadingIcon = null,
    inputMask = null,
    debounceMs,
    type = 'text',
    value: controlledValue,
    onChange: externalOnChange,
    ...props
}) {
    const [uncontrolledValue, setUncontrolledValue] = useState(controlledValue ?? '');

    useEffect(() => {
        if (controlledValue !== undefined) {
            setUncontrolledValue(controlledValue ?? '');
        }
    }, [controlledValue]);

    const handleChange = (e) => {
        let inputValue = e.target.value;

        if (inputMask) {
            const cleaned = inputValue.replace(/\D/g, '');
            if (inputMask === 'phone') {
                let formatted = cleaned;
                if (cleaned.length > 0) formatted = `(${cleaned.slice(0, 3)}`;
                if (cleaned.length > 4) formatted = `${cleaned.slice(0, 5)} ${cleaned.slice(3, 6)}`;
                if (cleaned.length > 8) formatted = `${cleaned.slice(0, 9)}-${cleaned.slice(9, 13)}`;
                inputValue = formatted;
            } else if (inputMask === 'currency') {
                if (cleaned.length > 0) {
                    const num = parseInt(cleaned, 10);
                    if (!Number.isNaN(num)) {
                        inputValue = `Rp ${num.toLocaleString('id-ID')}`;
                    }
                }
            }
        }

        if (controlledValue === undefined) {
            setUncontrolledValue(inputValue);
        }
        if (externalOnChange) externalOnChange(e);
    };

    const handleClear = () => {
        if (controlledValue === undefined) {
            setUncontrolledValue('');
        }
        if (externalOnChange) {
            externalOnChange({ target: { value: '', name: props.name } });
        }
    };

    const displayValue = controlledValue !== undefined ? (controlledValue ?? '') : uncontrolledValue;

    return (
        <div className="relative min-w-0">
            {leadingIcon && (
                <span
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 [&>svg]:h-4 [&>svg]:w-4"
                    aria-hidden="true"
                >
                    {leadingIcon}
                </span>
            )}
            <input
                type={type}
                value={displayValue}
                onChange={handleChange}
                className={`w-full ${leadingIcon ? 'pl-9' : 'pl-3.5'} ${clearable || loading ? 'pr-9' : 'pr-3.5'} py-2.5 text-sm text-slate-900 placeholder:text-slate-400
                    bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-0
                    transition-colors duration-150
                    ${error
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-[#D4D4D8] focus:border-[#1B365D] focus:ring-[#1B365D]/10'
                    }
                    ${loading ? 'opacity-70' : ''}
                    ${className}`}
                {...props}
            />

            {clearable && displayValue && !loading && (
                <button
                    type="button"
                    onClick={handleClear}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                    aria-label="Hapus isian"
                >
                    <IconX className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            )}

            {loading && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center">
                    <svg className="animate-spin h-3.5 w-3.5 text-slate-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                </div>
            )}
        </div>
    );
}
