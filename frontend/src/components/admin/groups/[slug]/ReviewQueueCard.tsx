"use client";

import { useState } from 'react';
import { ChevronRight, Landmark, ReceiptText } from 'lucide-react';
import type { QueueRow } from '@/lib/reviewQueue';

// «Por revisar» arriba de la Caja (como la Caja nativa de la app): lo que espera una
// decisión de la administración, sin buscar socio por socio. Cada fila abre la pantalla que
// ya lo resuelve: el panel de pago del socio (con su comprobante) o Préstamos → Solicitudes.
export default function ReviewQueueCard({ rows, onReceipt, onLoan }: {
    rows: QueueRow[];
    onReceipt: (memberId: string) => void;
    onLoan: (requestId: string) => void;
}) {
    const [limit, setLimit] = useState(4);
    if (!rows.length) return null;
    const total = rows.reduce((sum, r) => sum + (r.kind === 'receipt' ? r.count : 1), 0);
    return (
        <section aria-labelledby="review-queue" className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 sm:p-4">
            <div className="mb-1 flex items-center justify-between gap-3 px-1">
                <h2 id="review-queue" className="text-sm font-black text-amber-900">Por revisar · {total}</h2>
                <span className="text-xs font-bold text-amber-700">Comprobantes y solicitudes</span>
            </div>
            <ul className="divide-y divide-amber-200/70">
                {rows.slice(0, limit).map((row) => {
                    const receipt = row.kind === 'receipt';
                    const disabled = receipt && !row.known;
                    return (
                        <li key={row.key}>
                            <button
                                type="button"
                                disabled={disabled}
                                onClick={() => (row.kind === 'receipt' ? onReceipt(row.memberId) : onLoan(row.requestId))}
                                className="press flex min-h-14 w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition hover:bg-amber-100/70 disabled:cursor-default disabled:hover:bg-transparent"
                            >
                                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${receipt ? 'bg-white text-[#1E4D2B]' : 'bg-amber-500 text-white'}`} aria-hidden="true">
                                    {receipt ? <ReceiptText className="h-5 w-5" /> : <Landmark className="h-5 w-5" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-bold capitalize text-slate-900">{row.name.toLowerCase()}</span>
                                    <span className="block text-xs font-semibold text-amber-800">{row.label}{disabled ? ' · revísalo en Revisar Pagos' : ''}</span>
                                </span>
                                {row.amount !== null && <span className="shrink-0 text-sm font-black tabular-nums text-slate-900">${row.amount.toFixed(2)}</span>}
                                {!disabled && <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />}
                            </button>
                        </li>
                    );
                })}
            </ul>
            {rows.length > limit && (
                <button type="button" onClick={() => setLimit(limit + 8)} className="press mt-1 min-h-11 w-full rounded-xl text-sm font-black text-amber-900 hover:bg-amber-100/70">
                    Ver {rows.length - limit} más
                </button>
            )}
        </section>
    );
}
