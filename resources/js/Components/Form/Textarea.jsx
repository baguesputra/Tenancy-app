import { useState, useEffect, useRef } from 'react';

export default function Textarea({ error, className = '', rows = 3, loading = false, maxLength = null, ...props }) {
    const [value, setValue] = useState(props.value ?? '');
    const textareaRef = useRef(null);

    useEffect(() => {
        if (props.value !== undefined && props.value !== value) {
            setValue(props.value ?? '');
        }
    }, [props.value]);

    const displayValue = props.value !== undefined ? (props.value ?? '') : value;

    useEffect(() => {
        if (textareaRef.current && props.rows === undefined) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
        }
    }, [displayValue, props.rows]);

    const handleChange = (e) => {
        let inputValue = e.target.value;

        if (maxLength && inputValue.length > maxLength) {
            inputValue = inputValue.substring(0, maxLength);
        }

        setValue(inputValue);
        if (props.onChange) props.onChange(e);
    };

    return (
        <div className="relative min-w-0">
            <textarea
                ref={textareaRef}
                rows={rows}
                value={displayValue}
                maxLength={maxLength ?? undefined}
                onChange={handleChange}
                className={`w-full pl-3.5 pr-3.5 ${maxLength ? 'pb-6 pt-2.5' : 'py-2.5'} text-sm text-slate-900 placeholder:text-slate-400
                    bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-0 resize-none
                    transition-colors duration-150
                    ${error
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-slate-300 focus:border-[#0F1E36] focus:ring-[#0F1E36]/10'
                    }
                    ${loading ? 'opacity-70' : ''}
                    ${className}`}
                {...props}
            />

            {maxLength && (
                <div className="pointer-events-none absolute right-3 bottom-2 text-[11px] font-mono tabular-nums text-slate-400">
                    {String(displayValue).length}/{maxLength}
                </div>
            )}

            {loading && (
                <div className="absolute right-3 top-3 flex h-4 w-4 items-center justify-center">
                    <svg className="animate-spin h-3.5 w-3.5 text-slate-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                </div>
            )}
        </div>
    );
}
