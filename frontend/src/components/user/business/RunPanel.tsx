"use client";

import { useId, useState, type ReactNode } from 'react';
import { ActionButton, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Sheet } from '@/components/user/panel/ui';
import { rawAmount, type Outcome, type Run } from '@/lib/business/inventory';
import { money, numberField, type Quote, type Workshop } from '@/lib/business/model';
import type { Order } from '@/lib/business/orders';
import { finishRun, previewRun, startRun } from './businessApi';

// Preparar un pedido con el inventario, paso por paso como la app (mobile/src/business/RunSheet.tsx):
// 1. elegir lotes ya preparados para reutilizar (si hay) y calcular el consumo;
// 2. ajustar cuánto se retira de cada insumo e iniciar (descuenta el inventario);
// 3. al terminar, indicar lo obtenido, calcular el costo real y confirmar el cierre (el pedido
//    queda listo y lo guardado entra al inventario).
// Ningún número se calcula aquí: el consumo y el costo los devuelve el backend.

/** Costo real de una preparación cerrada (o calculada antes de confirmar). */
export function CostSummary({ result: r, cancelled = false }: { result: Outcome; cancelled?: boolean }) {
    const variance = r.variance === 0
        ? 'Coincide con lo cotizado'
        : `${money(Math.abs(r.variance))} ${r.variance > 0 ? 'más' : 'menos'} de costo que lo previsto`;
    const parts: [string, number][] = [['Insumos', r.materials], ['Trabajo', r.labor], ['Extras', r.extras], ['Empaque', r.packaging]];
    return (
        <section className="space-y-2.5 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">Costo real</p>
            <p className="font-display text-2xl font-extrabold tabular-nums text-[#13251A]">{money(r.total)}</p>
            <p className={`text-[15px] font-semibold ${r.variance > 0 ? 'text-[#B42318]' : 'text-[#1E4D2B]'}`}>{variance}</p>
            {!cancelled && (
                <p className="flex flex-wrap justify-between gap-x-3 rounded-2xl bg-[#F6F5F0] px-3 py-2 text-[15px]">
                    <span className="text-[#4B5A50]">Resultado sobre la venta</span>
                    <span className={`font-bold tabular-nums ${r.profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{money(r.profit)}</span>
                </p>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[15px]">
                {parts.map(([label, cents]) => (
                    <div key={label} className="flex justify-between gap-2"><dt className="text-[#4B5A50]">{label}</dt><dd className="font-bold tabular-nums text-[#13251A]">{money(cents)}</dd></div>
                ))}
            </dl>
            <p className="text-sm text-[#4B5A50]">Reutilizado +{money(r.reused)} · Guardado −{money(r.retained)}</p>
            {r.results.filter((x) => x.keep || x.discarded).map((x) => (
                <p key={x.recipe} className="text-sm text-[#4B5A50]">{x.name} · {x.keep} guardadas ({money(x.held)}) · {x.discarded} descartadas</p>
            ))}
        </section>
    );
}

function Step({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
    return (
        <section className="space-y-3 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
            <div>
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">{eyebrow}</p>
                <p className="font-display text-lg font-extrabold text-[#13251A]">{title}</p>
            </div>
            {children}
        </section>
    );
}

type Props = { order: Order; data: Workshop; plan?: Quote; customer: string; close: () => void; saved: () => Promise<unknown> };

export function RunPanel({ order, data, plan, customer, close, saved }: Props) {
    const finish = !!order.production;
    const [run, setRun] = useState<Run | null | undefined>(order.production);
    const [reuse, setReuse] = useState<string[]>([]);
    const [fields, setFields] = useState<Record<string, string>>({});
    const [invalid, setInvalid] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<Outcome>();
    const idPrefix = useId();
    const base = { quote: order.quote, version: data.stock.version };
    const recipes = plan ? [plan.recipe, ...(plan.preparations ?? []).map((p) => p.recipe)] : [];
    const lots = data.stock.lots.filter((l) => recipes.some((r) => r.id === l.recipe));
    const value = (id: string, n: number) => fields[id] ?? String(n);
    const domId = (id: string) => `${idPrefix}-${id}`;

    // Lee un campo y, si no sirve, marca cuál fue y lo enfoca.
    function read<T>(id: string, parse: () => T): T {
        try {
            return parse();
        } catch (e) {
            setInvalid(id);
            document.getElementById(domId(id))?.focus();
            throw e;
        }
    }

    function field(id: string, label: string, n: number, opts: { money?: boolean; hint?: ReactNode } = {}) {
        const bad = invalid === id;
        const props = {
            id: domId(id),
            value: value(id, n),
            disabled: busy,
            inputMode: 'decimal' as const,
            autoComplete: 'off',
            'aria-invalid': bad || undefined,
            'aria-describedby': bad && error ? `${idPrefix}-error` : undefined,
            onChange: (e: { target: { value: string } }) => { setResult(undefined); setInvalid(''); setError(''); setFields({ ...fields, [id]: e.target.value }); },
        };
        return (
            <div key={id}>
                <label htmlFor={domId(id)} className="mb-1.5 block text-[15px] font-bold text-[#13251A]">{label}</label>
                {opts.money ? <MoneyInput {...props} invalid={bad} /> : <input type="text" {...props} className={fieldClass} />}
                {opts.hint && <InlineNotice>{opts.hint}</InlineNotice>}
            </div>
        );
    }

    async function request(action: () => Promise<void>) {
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (e) {
            setError((e as Error).message);
            // Si el inventario cambió en otro aparato, el próximo intento ya lleva la versión nueva.
            if (/inventario cambi/i.test((e as Error).message)) void saved();
        } finally {
            setBusy(false);
        }
    }

    async function commit(title: string, message: string, action: () => Promise<unknown>) {
        const ok = await somaConfirm({ title, message, confirmText: title });
        if (!ok) return;
        await action();
        await saved();
        close();
    }

    async function review() {
        if (!run) {
            setRun(await previewRun({ ...base, reuse }));
            return;
        }
        // Si un campo no sirve, `read` lo marca y el error se muestra debajo.
        const fail = (e: unknown) => { setError((e as Error).message); };
        if (!finish) {
            let uses;
            try {
                uses = run.steps.flatMap((step) => step.supplies.map((i) => {
                    const id = step.recipe + i.offer;
                    return { recipe: step.recipe, offer: i.offer, amount: read(id, () => rawAmount(value(id, i.amount / 100), i.unit, i.name)) };
                }));
            } catch (e) { return fail(e); }
            await commit(
                'Iniciar preparación',
                `${customer} · ${order.quantity} × ${order.product}\nSe descontarán los insumos indicados y las porciones utilizadas. Cancelar el pedido después no los devuelve al inventario.`,
                () => startRun({ ...base, reuse, uses }),
            );
            return;
        }
        let body;
        try {
            body = {
                ...base,
                packaging: read('pack', () => numberField(value('pack', run.packaging / 100), 'Empaque', true, 0, 1e10)),
                yields: run.steps.map((t) => ({
                    recipe: t.recipe,
                    produced: read(t.recipe + 'made', () => numberField(value(t.recipe + 'made', t.produced), 'Porciones obtenidas', false, t.fresh, 1e12)),
                    keep: read(t.recipe + 'keep', () => numberField(value(t.recipe + 'keep', 0), 'Para guardar', false, 0, 1e12)),
                    active: read(t.recipe + 'time', () => numberField(value(t.recipe + 'time', t.active), 'Minutos de trabajo', false, 0)),
                    extras: read(t.recipe + 'extras', () => numberField(value(t.recipe + 'extras', t.extras / 100), 'Extras', true, 0, 1e10)),
                })),
            };
        } catch (e) { return fail(e); }
        if (!result) {
            setResult(await finishRun({ ...body, confirm: false }));
            return;
        }
        await commit(
            'Marcar listo',
            `${customer} · ${order.quantity} × ${order.product}\n${money(result.total)} de costo real. Se guardarán solo las porciones indicadas.`,
            () => finishRun({ ...body, confirm: true }),
        );
    }

    const action = !run ? 'Calcular consumo' : !finish ? 'Revisar consumo' : result ? 'Confirmar cierre' : 'Calcular costo real';
    return (
        <Sheet title={finish ? 'Cerrar preparación' : 'Preparar pedido'} onClose={close}>
            <div className="space-y-4">
                <p className="font-display text-lg font-extrabold text-[#13251A]">{order.quantity} × {order.product}</p>
                {!run && (
                    <>
                        <p className="text-[15px] text-[#4B5A50]">
                            {lots.length
                                ? 'Selecciona solo lotes cuya conservación hayas verificado. Se usará hasta la cantidad necesaria, empezando por el más antiguo.'
                                : 'Calcula el consumo según la receta cotizada y las existencias actuales.'}
                        </p>
                        {lots.map((l) => {
                            const recipe = recipes.find((r) => r.id === l.recipe)!;
                            const chosen = reuse.includes(l.id);
                            return (
                                <div key={l.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-[22px] border p-4 ${chosen ? 'border-[#1E4D2B] bg-[#EEF3EC]' : 'border-[#E4E1D6] bg-white'}`}>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">{l.created} · versión {recipe.revision}</p>
                                        <p className="text-[15px] font-bold text-[#13251A]">{recipe.name} · {l.remaining} porciones</p>
                                    </div>
                                    <ActionButton
                                        label={chosen ? 'Quitar de la selección' : 'Reutilizar lote'}
                                        variant="text"
                                        tone={chosen ? 'muted' : 'forest'}
                                        aria-pressed={chosen}
                                        disabled={busy}
                                        onClick={() => setReuse(chosen ? reuse.filter((id) => id !== l.id) : [...reuse, l.id])}
                                    />
                                </div>
                            );
                        })}
                    </>
                )}
                {run && (
                    <InlineNotice>
                        {finish
                            ? 'Indica lo obtenido en cada etapa. Los excedentes sin guardar quedan como descarte en el costo del pedido.'
                            : 'Ajusta las cantidades antes de retirar. Se consumen primero los lotes más antiguos de cada insumo.'}
                    </InlineNotice>
                )}
                {run?.steps.map((t) => (
                    <Step key={t.recipe} eyebrow={`${t.batches === 1 ? '1 tanda' : `${t.batches} tandas`} · versión ${t.revision}`} title={t.name}>
                        <p className="text-[15px] text-[#4B5A50]">
                            {t.required - t.fresh > 0 && <>Porciones reutilizadas · {t.required - t.fresh}<br /></>}
                            Porciones por preparar · {t.fresh}
                        </p>
                        {finish
                            ? t.batches > 0 && (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {field(t.recipe + 'made', 'Porciones obtenidas', t.produced)}
                                    {field(t.recipe + 'keep', 'De las sobrantes, guardar', 0)}
                                    {field(t.recipe + 'time', 'Minutos de trabajo', t.active)}
                                    {field(t.recipe + 'extras', 'Extras', t.extras / 100, { money: true })}
                                </div>
                            )
                            : t.supplies.map((i) => field(t.recipe + i.offer, `${i.name} · ${i.unit}`, i.amount / 100, {
                                hint: <>{i.supplier || 'Sin proveedor'}{i.missing > 0 && <strong className="font-bold text-[#B42318]"> · Con la receta faltan {i.missing / 100} {i.unit}. Registra la compra en Inventario, en la app SOMA.</strong>}</>,
                            }))}
                    </Step>
                ))}
                {finish && run && field('pack', 'Empaque total', run.packaging / 100, { money: true })}
                {result && <CostSummary result={result} />}
                {error && <InlineNotice error id={`${idPrefix}-error`}>{error}</InlineNotice>}
                <ActionButton label={action} busy={busy} onClick={() => void request(review)} className="w-full" />
                {!finish && run && lots.length > 0 && (
                    <ActionButton label="Cambiar lotes" variant="text" disabled={busy} onClick={() => { setRun(null); setFields({}); setError(''); setInvalid(''); }} className="w-full" />
                )}
            </div>
        </Sheet>
    );
}
