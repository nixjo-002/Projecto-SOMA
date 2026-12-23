"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ImageIcon, X } from 'lucide-react';
import { fmtMoney2 } from '@/lib/memberFinance';
import { caseLink, receivedWords, type ReasonCase } from '@/lib/receiptDashboard';

const WAIT = '#C2412D';
const GOLD_TEXT = '#6B5414';

/**
 * Lo que hay detrás de un motivo del tablero: cada comprobante, de quién y de qué grupo, y para
 * los que siguen esperando, el acceso directo a registrarlo (docs/tablero-de-comprobantes.md).
 */
export default function ReasonCasesSheet({ reason, weeks, onClose }: {
    reason: { code: string; label: string };
    weeks: number;
    onClose: () => void;
}) {
    const [cases, setCases] = useState<ReasonCase[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let alive = true;
        fetch(`/api/admin/receipt-review/dashboard/cases?code=${encodeURIComponent(reason.code)}&weeks=${weeks}`, { cache: 'no-store' })
            .then(async (res) => {
                if (!res.ok) throw new Error(String(res.status));
                const data: unknown = await res.json();
                if (alive) setCases(Array.isArray(data) ? (data as ReasonCase[]) : []);
            })
            .catch(() => { if (alive) setFailed(true); });
        return () => { alive = false; };
    }, [reason.code, weeks]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const waiting = cases?.filter((c) => c.outcome !== 'manual').length ?? 0;

    return (
        <div className="soma-sheet fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-[#13251A]/40 backdrop-blur-sm" onClick={onClose} />
            <div role="dialog" aria-modal="true" aria-label={reason.label} className="relative flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-[26px] bg-[#F6F5F0] shadow-2xl">
                <div className="flex items-start justify-between gap-3 bg-white px-5 py-4">
                    <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#4B5A50]">No se registraron solos</p>
                        <h2 className="font-display text-lg font-extrabold text-[#13251A]">{reason.label}</h2>
                        {cases && (
                            <p className="mt-0.5 text-sm text-[#4B5A50]">
                                {cases.length} {cases.length === 1 ? 'comprobante' : 'comprobantes'}
                                {waiting > 0 && <> · <b style={{ color: WAIT }}>{waiting} {waiting === 1 ? 'sigue esperando' : 'siguen esperando'}</b></>}
                            </p>
                        )}
                    </div>
                    <button type="button" onClick={onClose} aria-label="Cerrar" className="press grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#F1EFE8] text-[#13251A]">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4">
                    {failed && <p role="alert" className="rounded-2xl bg-[#FDF0EE] p-4 text-sm font-semibold text-[#B42318]">No se pudo cargar la lista. Inténtalo de nuevo.</p>}
                    {!cases && !failed && (
                        <div className="space-y-2" aria-busy="true">
                            <div className="skeleton h-20 rounded-2xl" />
                            <div className="skeleton h-20 rounded-2xl" />
                        </div>
                    )}
                    {cases && cases.length === 0 && <p className="p-2 text-sm text-[#4B5A50]">No hay comprobantes con este motivo en el periodo.</p>}
                    {cases && cases.length > 0 && (
                        <ul className="space-y-2">
                            {cases.map((c) => {
                                const link = caseLink(c);
                                return (
                                    <li key={c.intakeId} className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(19,37,26,0.06)]">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="font-semibold text-[#13251A]">{c.memberName ?? 'Número sin socio identificado'}</p>
                                                <p className="mt-0.5 text-[13px] text-[#4B5A50]">{receivedWords(c.receivedAt)}{c.groupName ? ` · ${c.groupName}` : ''}</p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="font-display text-lg font-extrabold tabular-nums text-[#13251A]">{c.amount === null ? '—' : fmtMoney2(c.amount)}</p>
                                                <p className="text-[12px] font-bold" style={{ color: c.outcome === 'manual' ? GOLD_TEXT : WAIT }}>
                                                    {c.outcome === 'manual' ? 'Registrado a mano' : 'Esperando'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            <a href={`/api/admin/receipt-review/${encodeURIComponent(c.intakeId)}/image`} target="_blank" rel="noreferrer" className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#F1EFE8] px-3 text-sm font-bold text-[#13251A]">
                                                <ImageIcon className="h-4 w-4" aria-hidden="true" /> Ver comprobante
                                            </a>
                                            {link && (
                                                <Link href={link.href} className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#1E4D2B] px-3 text-sm font-bold text-white">
                                                    {link.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                                </Link>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}
