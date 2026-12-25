"use client";

import { useState } from 'react';
import { CheckCircle2, ChevronDown, Circle, Eye, UserRound } from 'lucide-react';
import { useMemberAccount, type ExtraAccount } from '@/lib/memberAccount';

const SHADOW = 'shadow-[0_1px_2px_rgba(19,37,26,0.06),0_8px_24px_-12px_rgba(19,37,26,0.18)]';
const kindOf = (a: ExtraAccount) => (a.managed ? 'A mi cargo' : 'Cuenta adicional');

/**
 * «Mi cuenta / Cuenta 2 / A mi cargo»: solo aparece si el socio tiene una cuenta adicional en el
 * grupo (docs/cuenta-adicional.md) o personas a su cargo (es su jefe de familia), como en la app.
 * Cambia lo que muestran Inicio, Pagos, Préstamo y Grupo; las otras cuentas son solo consulta.
 * Con nombres cortos es un selector de dos o tres botones; con nombres completos, una lista.
 */
export default function AccountSwitcher({ slug }: { slug: string | undefined }) {
    const { accounts, selected, select } = useMemberAccount(slug);
    const [open, setOpen] = useState(false);
    if (accounts.length === 0) return null;
    const current = selected?.id ?? null;
    const compact = accounts.length <= 2 && accounts.every((a) => a.label.length <= 12);

    if (compact) {
        const options = [{ id: null as string | null, label: 'Mi cuenta' }, ...accounts.map((a) => ({ id: a.id as string | null, label: a.label }))];
        return (
            <div className="space-y-1.5">
                <div role="radiogroup" aria-label="Cuenta que estás viendo" className={`flex gap-1 rounded-full bg-white p-1 ${SHADOW}`}>
                    {options.map((o) => {
                        const active = o.id === current;
                        return (
                            <button key={o.id ?? 'own'} type="button" role="radio" aria-checked={active} onClick={() => select(o.id)}
                                className={`press min-h-11 flex-1 rounded-full px-4 text-sm font-bold transition-colors ${active ? 'bg-[#1E4D2B] text-[#F6F5F0]' : 'text-[#4B5A50] hover:bg-[#F1EFE6]'}`}>
                                {o.label}
                            </button>
                        );
                    })}
                </div>
                {selected && <ReadOnlyNote account={selected} />}
            </div>
        );
    }

    return (
        <div className={`overflow-hidden rounded-[22px] bg-white ${SHADOW}`}>
            <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
                className="press flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7EFE6] text-[#1E4D2B]">
                    {selected ? <Eye className="h-5 w-5" aria-hidden="true" /> : <UserRound className="h-5 w-5" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-extrabold uppercase tracking-[0.1em] text-[#7A5B12]">{selected ? `${kindOf(selected)} · Solo consulta` : 'Estás viendo'}</span>
                    <span className="block font-display text-[17px] font-extrabold leading-tight text-[#13251A]">{selected?.label ?? 'Mi cuenta'}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-[#1E4D2B]">
                    Cambiar <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </span>
            </button>
            {open && (
                <div role="radiogroup" aria-label="Cuenta que estás viendo" className="animate-in fade-in border-t border-[#EDEBE3] p-1.5">
                    {[null, ...accounts].map((a) => {
                        const active = (a?.id ?? null) === current;
                        return (
                            <button key={a?.id ?? 'own'} type="button" role="radio" aria-checked={active}
                                onClick={() => { select(a?.id ?? null); setOpen(false); }}
                                className={`press flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${active ? 'bg-[#E9F4ED]' : 'hover:bg-[#F6F5F0]'}`}>
                                {active ? <CheckCircle2 className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" /> : <Circle className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />}
                                <span className="min-w-0 flex-1">
                                    <span className="block font-bold text-[#1E4D2B]">{a?.label ?? 'Mi cuenta'}</span>
                                    {a && <span className="block text-[13px] text-[#4B5A50]">{kindOf(a)} · Solo consulta</span>}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function ReadOnlyNote({ account }: { account: ExtraAccount }) {
    return (
        <p className="flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#4B5A50]">
            <Eye className="h-4 w-4" aria-hidden="true" /> {kindOf(account)} · Solo consulta
        </p>
    );
}
