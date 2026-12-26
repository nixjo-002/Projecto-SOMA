"use client";

// Controles de formulario de la marca, con las reglas que la app fijó el 26 de diciembre
// (docs/auditoria-apk/README.md → «Sistema de diseño y formularios», mobile/src/components/
// FieldInput, InlineNotice y ActionButton):
// - el campo mide al menos 52 px, su borde contrasta 3:1 con el fondo (#7B887D sobre blanco) y
//   el foco no cambia su tamaño;
// - en un importe el «$» queda fuera del valor que se edita;
// - la validación va debajo del campo, con ícono, y al corregirla vuelve la ayuda;
// - la acción principal mide 56 px y no pierde su nombre mientras espera.

import type { ComponentProps, ReactNode } from 'react';
import { AlertCircle, Info, Loader2 } from 'lucide-react';

/** Borde, foco y estado inválido (aria-invalid) de un campo; texto de 16 px en el teléfono (sin zoom en iOS). */
export const fieldClass =
    'min-h-[52px] w-full rounded-[14px] border border-[#7B887D] bg-white px-3.5 text-base text-[#13251A] tabular-nums outline-none transition-[border-color,box-shadow] ' +
    'placeholder:text-[#6B776F] focus:border-[#1E4D2B] focus:shadow-[0_0_0_1px_#1E4D2B] ' +
    'aria-[invalid=true]:border-[#B42318] aria-[invalid=true]:shadow-[0_0_0_1px_#B42318] disabled:bg-[#F6F5F0] disabled:text-[#4B5A50]';

/** Área de texto con la misma piel. */
export const textareaClass = `${fieldClass} min-h-[88px] resize-none py-3`;

/** Ayuda o error debajo de un campo (ícono + texto); el error se anuncia. */
export function InlineNotice({ children, error = false, id }: { children: ReactNode; error?: boolean; id?: string }) {
    const Icon = error ? AlertCircle : Info;
    return (
        <p id={id} role={error ? 'alert' : undefined} className={`mt-1.5 flex items-start gap-2 text-sm leading-snug ${error ? 'font-semibold text-[#B42318]' : 'text-[#4B5A50]'}`}>
            <Icon className={`mt-px h-[18px] w-[18px] shrink-0 ${error ? '' : 'text-[#1E4D2B]'}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">{children}</span>
        </p>
    );
}

/** Etiqueta + campo + (error o ayuda). */
export function BrandField({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: ReactNode; error?: ReactNode; children: ReactNode }) {
    return (
        <div>
            <label htmlFor={htmlFor} className="mb-1.5 block text-[15px] font-bold text-[#13251A]">{label}</label>
            {children}
            {error ? <InlineNotice error>{error}</InlineNotice> : hint ? <InlineNotice>{hint}</InlineNotice> : null}
        </div>
    );
}

/** Importe: el «$» va fuera del valor editable y no lo lee el lector de pantalla. */
export function MoneyInput({ invalid, className = '', large = false, ...props }: ComponentProps<'input'> & { invalid?: boolean; large?: boolean }) {
    return (
        <div className={`flex min-h-[52px] items-center rounded-[14px] border bg-white pl-3.5 transition-[border-color,box-shadow] ${invalid ? 'border-[#B42318] shadow-[0_0_0_1px_#B42318]' : 'border-[#7B887D] focus-within:border-[#1E4D2B] focus-within:shadow-[0_0_0_1px_#1E4D2B]'} ${className}`}>
            <span aria-hidden="true" className={`font-bold text-[#4B5A50] ${large ? 'text-2xl' : 'text-[17px]'}`}>$</span>
            <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={invalid || undefined}
                {...props}
                className={`min-w-0 flex-1 self-stretch bg-transparent px-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-[#13251A] tabular-nums outline-none placeholder:text-[#6B776F] ${large ? 'font-display text-2xl font-extrabold' : 'text-base sm:text-[17px]'}`}
            />
        </div>
    );
}

type ActionProps = Omit<ComponentProps<'button'>, 'children'> & {
    label: string;
    busy?: boolean;
    variant?: 'filled' | 'text';
    tone?: 'forest' | 'danger' | 'muted';
    icon?: ReactNode;
};

const TONE = { forest: '#1E4D2B', danger: '#B42318', muted: '#4B5A50' } as const;

/** Acción con texto: 56 px rellena, 48 px de texto; mientras espera conserva su nombre (aria-busy). */
export function ActionButton({ label, busy = false, variant = 'filled', tone = 'forest', icon, disabled, className = '', type = 'button', ...props }: ActionProps) {
    const filled = variant === 'filled';
    const off = disabled || busy;
    const color = TONE[tone];
    return (
        <button
            type={type}
            aria-label={label}
            aria-busy={busy || undefined}
            disabled={off}
            {...props}
            className={`press inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-center font-display transition ${filled ? 'min-h-14 text-lg font-extrabold text-white disabled:bg-[#E3E9E3] disabled:text-[#4B5A50]' : 'min-h-12 text-base font-bold disabled:text-[#4B5A50]'} ${busy && filled ? '!text-white' : ''} ${className}`}
            style={filled ? { backgroundColor: disabled && !busy ? undefined : color } : { color: disabled && !busy ? undefined : color }}
        >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : icon}
            <span>{label}</span>
        </button>
    );
}
