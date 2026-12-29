import { NativeCashBack } from '../CashTools';
import React from 'react';
import { X } from 'lucide-react';

interface ConceptModalShellProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    icon: React.ReactNode;
    /** Barra de botones de acción del concepto (Generar cuotas, Solicitar préstamo, etc.) */
    actions?: React.ReactNode;
    children: React.ReactNode;
}

export default function ConceptModalShell({ isOpen, onClose, title, subtitle, icon, actions, children }: ConceptModalShellProps) {
    const native = React.useContext(NativeCashBack);
    if (!isOpen) return null;

    return (
        <div
            role="dialog" aria-modal="true" aria-label={title}
            className={native ? "fixed inset-0 z-40 overflow-y-auto bg-white" : "fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-0 backdrop-blur-sm sm:p-8"}
            onClick={native ? undefined : onClose}
        >
            <div
                className={native ? "relative mx-auto min-h-dvh w-full max-w-7xl bg-white" : "relative my-0 min-h-dvh w-full max-w-7xl border border-slate-200 bg-white shadow-2xl sm:my-auto sm:min-h-0 sm:rounded-3xl"}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header: fijo arriba en el celular para que cerrar y las acciones estén siempre a mano. */}
                <div className="relative sm:sticky sm:top-0 z-20 flex flex-col justify-between gap-3 border-b border-slate-100 bg-white/95 px-4 pb-3 pt-3 backdrop-blur sm:flex-row sm:items-center sm:gap-4 sm:bg-white sm:p-6 sm:backdrop-blur-none">
                    <div className="relative flex items-center gap-3">
                        <div className="hidden w-11 h-11 rounded-2xl bg-emerald-50 items-center justify-center text-emerald-600 shrink-0 sm:flex">
                            {icon}
                        </div>
                        <div className="min-w-0 flex-1">
                            <h2 className="text-lg font-black leading-tight text-slate-800 tracking-tight sm:text-xl">{title}</h2>
                            {subtitle && <p className="text-xs font-medium text-slate-500 mt-0.5">{subtitle}</p>}
                        </div>
                        {!native && <button onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 sm:hidden"><X className="h-5 w-5" /></button>}
                    </div>
                    {actions && (
                        <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:pr-10 [&>button]:min-h-11 [&>button]:justify-center [&>button]:px-2 [&>button]:text-[13px] [&>button>svg]:shrink-0 [&>button:only-child]:col-span-2">
                            {actions}
                        </div>
                    )}
                    {!native && <button onClick={onClose} aria-label="Cerrar" className="absolute right-5 top-5 hidden rounded-xl p-2.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 sm:block"><X className="h-5 w-5" /></button>}
                </div>

                {/* Body */}
                <div className="min-w-0 p-4 sm:p-6">
                    {children}
                </div>
            </div>
        </div>
    );
}
