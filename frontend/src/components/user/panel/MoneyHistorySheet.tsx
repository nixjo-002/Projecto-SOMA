"use client";

import { useEffect, useState } from 'react';
import { Sheet } from './ui';
import { fmtMoney2 } from '@/lib/memberFinance';
import { longDay } from '@/lib/memberPanel';
import { monthName } from '@/lib/groupResults';
import { ACTION_LABEL, BUCKET_LABEL, direction, historyRows, type HistoryFilter, type MoneyHistory } from '@/lib/moneyHistory';

// «Mis movimientos» (como en la app): cada aporte, lo que salió a un préstamo o actividad y lo
// que volvió con su ganancia, día por día. Se puede seguir una operación de principio a fin.
// Nunca dice a quién se prestó (el backend no lo manda).
export default function MoneyHistorySheet({ groupId, onClose }: { groupId: string; onClose: () => void }) {
    const [data, setData] = useState<MoneyHistory | null>(null);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<HistoryFilter>('');
    const [operation, setOperation] = useState('');
    const [limit, setLimit] = useState(12);

    useEffect(() => {
        let active = true;
        fetch(`/api/user/groups/${groupId}/money-history`, { cache: 'no-store' })
            .then(async (res) => {
                if (!res.ok) throw new Error();
                const body = (await res.json()) as MoneyHistory;
                if (active) setData(body);
            })
            .catch(() => { if (active) setError('No se pudieron cargar tus movimientos.'); });
        return () => { active = false; };
    }, [groupId]);

    const rows = data ? historyRows(data.events, filter, operation) : [];
    const chips: { key: HistoryFilter; label: string }[] = [{ key: '', label: 'Todo' }, { key: 'savings', label: 'Ahorro' }, { key: 'operations', label: 'Operaciones' }];

    return (
        <Sheet title={operation || 'Mis movimientos'} onClose={onClose}>
            <p className="mb-3 text-sm leading-relaxed text-[#4B5A50]">Cada bolsa reúne tus aportes sin multas. Lo recuperado es tu parte de lo que cobró el grupo.</p>
            {operation ? (
                <button type="button" onClick={() => { setOperation(''); setLimit(12); }} className="press mb-3 min-h-11 rounded-xl bg-[#EFEDE6] px-4 text-sm font-extrabold text-[#13251A]">← Volver a todos</button>
            ) : (
                <div className="mb-3 flex gap-2" role="group" aria-label="Filtrar movimientos">
                    {chips.map((c) => (
                        <button key={c.key} type="button" aria-pressed={filter === c.key} onClick={() => { setFilter(c.key); setLimit(12); }}
                            className={`press min-h-11 rounded-full px-4 text-sm font-bold ${filter === c.key ? 'bg-[#1E4D2B] text-white' : 'bg-[#EFEDE6] text-[#13251A]'}`}>
                            {c.label}
                        </button>
                    ))}
                </div>
            )}
            {!data && !error && <div className="skeleton h-40 rounded-2xl" aria-hidden="true" />}
            {error && <p className="text-sm font-semibold text-[#C2412D]">{error}</p>}
            {data && data.incomplete > 0 && <p className="mb-2 rounded-2xl bg-[#F5ECD3] px-3 py-2 text-[13px] text-[#5B4410]">Historial parcial: hay movimientos que no se pudieron ubicar por fecha.</p>}
            {data && rows.length === 0 && <p className="text-sm text-[#4B5A50]">Sin movimientos en esta vista.</p>}
            <ol className="space-y-2">
                {rows.slice(0, limit).map((e, i) => {
                    const sign = direction(e.kind) === 'in' ? '+' : '−';
                    const firstOfOperation = !!e.operation && !operation && rows.findIndex((r) => r.operation === e.operation) === i;
                    return (
                        <li key={`${e.day}-${e.kind}-${i}`}>
                            {rows[i - 1]?.day !== e.day && <p className="mb-1 mt-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#4B5A50]">{longDay(e.day)} de {e.day.slice(0, 4)}</p>}
                            <div className="rounded-2xl bg-[#F6F5F0] px-4 py-3">
                                {e.operation && <p className="text-[13px] font-bold text-[#1E4D2B]">{e.operation}</p>}
                                <div className="flex items-start gap-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[14.5px] font-bold text-[#13251A]">{ACTION_LABEL[e.kind]}</p>
                                        {e.items.length === 1 && <p className="text-[13px] text-[#4B5A50]">{BUCKET_LABEL[e.bucket]}{e.period ? ` · ${monthName(e.period)}` : ''}</p>}
                                        {e.items.length > 1 && e.items.map((item) => (
                                            <p key={item.bucket} className="text-[13px] text-[#4B5A50]">{BUCKET_LABEL[item.bucket]} · {fmtMoney2(item.amount)}{item.earned ? ` + ${fmtMoney2(item.earned)} de ganancia` : ''}</p>
                                        ))}
                                    </div>
                                    <p className={`shrink-0 font-display text-base font-extrabold tabular-nums ${sign === '+' ? 'text-[#1E4D2B]' : 'text-[#13251A]'}`}>{sign}{fmtMoney2(e.amount)}</p>
                                </div>
                                {e.earned > 0 && <p className="mt-1 flex justify-between text-[13px] font-bold text-[#7A5B12]"><span>Ganancia atribuida</span><span>+{fmtMoney2(e.earned)}</span></p>}
                                {firstOfOperation && (
                                    <button type="button" onClick={() => { setOperation(e.operation!); setLimit(12); }} className="press mt-2 min-h-11 text-sm font-extrabold text-[#1E4D2B]">Seguir esta operación →</button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
            {rows.length > limit && (
                <button type="button" onClick={() => setLimit(limit + 12)} className="press mt-3 min-h-11 w-full rounded-2xl bg-[#EFEDE6] text-sm font-extrabold text-[#13251A]">Ver más</button>
            )}
        </Sheet>
    );
}
