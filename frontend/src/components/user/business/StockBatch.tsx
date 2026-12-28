"use client";

import { useRef, useState } from 'react';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, fieldClass } from '@/components/ui/BrandForm';
import { Eyebrow, Sheet } from '@/components/user/panel/ui';
import { todayEcuador } from '@/lib/business/format';
import { latest, money, portions, type Recipe, type Workshop } from '@/lib/business/model';
import { searchRows } from '@/lib/business/navigation';
import { palette } from '@/lib/business/panelIdentity';
import { stockAmount } from '@/lib/business/purchaseReview';
import { batchInput, suggestedYield } from '@/lib/business/stockBatch';
import { stockBatch, type BatchReview } from './businessApi';
import { Amount } from './CashPanel';
import { ItemInitial } from './ItemInitial';

// «Preparar para vender» de la app (mobile/src/business/StockBatchSheet.tsx; lib/business/stockBatch.ts copiado):
// cocinar una tanda sin pedido, descontar los ingredientes y guardar las porciones en el inventario.
// El costo lo calcula el backend (stock-batch sin confirmar) y se confirma con ese mismo costo.

const Small = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-[#4B5A50]">{children}</p>;
const FINANCE = '#195369';

/** Barra de ingredientes, trabajo y otros costos (Breakdown de la app). */
function Breakdown({ parts }: { parts: { label: string; value: number; color: string }[] }) {
    const total = parts.reduce((sum, p) => sum + p.value, 0);
    return (
        <div className="space-y-3">
            {!!total && (
                <div className="flex h-2 overflow-hidden rounded-full" aria-hidden="true">
                    {parts.filter((p) => p.value > 0).map((p) => <span key={p.label} style={{ flex: p.value / total, background: p.color }} />)}
                </div>
            )}
            <div className="flex flex-wrap gap-4">
                {parts.map((p) => (
                    <div key={p.label} className="flex-1 space-y-0.5">
                        <p className="flex items-center gap-1.5 text-sm text-[#4B5A50]"><span className="h-2 w-2 rounded-sm" style={{ background: p.color }} aria-hidden="true" />{p.label}</p>
                        <p className="text-[15px] font-bold tabular-nums text-[#13251A]">{money(p.value)}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function StockBatch({ initialRecipe, data, close, buy, saved }: {
    initialRecipe?: string; data: Workshop; close: () => void; buy: () => void; saved: (sell: boolean, productRecipe?: string) => void;
}) {
    const colors = palette(data.identity?.theme);
    const today = data.stock.today ?? todayEcuador();
    const [recipe, pick] = useState<Recipe | undefined>(() => data.recipes.find((r) => r.id === initialRecipe));
    const [count, setCount] = useState('1');
    const [actual, setActual] = useState<string>();
    const [expiry, setExpiry] = useState('');
    const [review, setReview] = useState<BatchReview>();
    const [done, finish] = useState(false);
    const [busy, wait] = useState(false);
    const [term, setTerm] = useState('');
    const pending = useRef(false);
    const [error, fail] = useState('');
    const suggested = suggestedYield(count, recipe?.portions ?? 0);
    const produced = actual ?? suggested;
    const output = review && !review.missing ? review.output.find((o) => o.recipe === recipe?.id) : undefined;
    const available = output
        ? output.amount + data.stock.lots.reduce((sum, l) => sum + (l.recipe === output.recipe && (!l.expiry || l.expiry >= today) ? l.remaining : 0), 0)
        : 0;
    const canSell = output && latest(data.products).some((p) => p.recipe === output.recipe && p.portions <= available);
    const recipes = searchRows(latest(data.recipes), term, (r) => r.name);

    function back() {
        if (pending.current) return;
        fail('');
        if (done) saved(false);
        else if (review) setReview(undefined);
        else if (recipe) pick(undefined);
        else close();
    }
    async function submit(expectedCost?: number) {
        if (pending.current || !recipe) return;
        fail('');
        wait(true);
        pending.current = true;
        try {
            const body = batchInput(recipe.id, data.stock.version, count, produced, expiry, today);
            const response = await stockBatch({ ...body, confirm: expectedCost !== undefined, expectedCost });
            setReview(response);
            if (expectedCost !== undefined && !response.missing) finish(true);
        } catch (e) {
            fail(e instanceof Error ? e.message : 'Comprueba el historial antes de volver a intentarlo.');
        } finally {
            pending.current = false;
            wait(false);
        }
    }

    return (
        <Sheet title={done ? 'Tanda guardada' : 'Preparar para vender'} onClose={back}>
            <div className="space-y-4">
                {!recipe ? (
                    <>
                        <Eyebrow>Elige una receta</Eyebrow>
                        <p className="text-[15px] text-[#4B5A50]">Puedes revisar si te alcanza para cocinar. Guarda la tanda cuando esté lista.</p>
                        {data.recipes.length > 5 && <input type="search" aria-label="Buscar receta" placeholder="Buscar receta" className={fieldClass} value={term} onChange={(e) => setTerm(e.target.value)} />}
                        <div className="divide-y divide-[#E4E1D6]">
                            {recipes.map((r) => (
                                <button key={r.id} type="button" onClick={() => { pick(r); setCount('1'); setActual(undefined); setExpiry(''); }} className="press flex min-h-14 w-full items-center gap-3 py-2 text-left">
                                    <ItemInitial name={r.name} prepared size="lg" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-bold text-[#13251A]">{r.name}</span>
                                        <span className="block text-sm text-[#4B5A50]">{portions(r.portions)} por tanda</span>
                                    </span>
                                    <ChevronRight className="h-[18px] w-[18px] shrink-0" style={{ color: colors.color }} aria-hidden="true" />
                                </button>
                            ))}
                        </div>
                        {!recipes.length && <Small>{data.recipes.length ? 'Sin resultados.' : 'Aún no tienes recetas.'}</Small>}
                    </>
                ) : done && output ? (
                    <>
                        <div className="flex items-center gap-3">
                            <ItemInitial name={recipe.name} prepared size="lg" />
                            <CheckCircle2 className="h-8 w-8" style={{ color: colors.color }} aria-hidden="true" />
                        </div>
                        <Eyebrow>En inventario</Eyebrow>
                        <p className="font-display text-xl font-extrabold text-[#13251A]">{recipe.name} · {portions(output.amount)}</p>
                        <p className="text-[15px] text-[#4B5A50]">Ya descontamos los ingredientes. Tu caja sigue igual.</p>
                        {canSell ? (
                            <ActionButton label="Vender ahora" onClick={() => saved(true)} className="w-full" />
                        ) : (
                            <>
                                <Small>Para vender estas porciones, crea una presentación que puedas completar con lo disponible. Ya seleccionamos la receta.</Small>
                                <ActionButton label="Crear producto con esta receta" onClick={() => saved(false, output.recipe)} className="w-full" />
                            </>
                        )}
                        <ActionButton label="Ver inventario" variant="text" onClick={back} className="w-full rounded-2xl bg-[#F6F5F0]" />
                    </>
                ) : !review ? (
                    <fieldset disabled={busy} className="space-y-4">
                        <div className="flex items-center gap-3">
                            <ItemInitial name={recipe.name} prepared size="lg" />
                            <div className="min-w-0 flex-1">
                                <p className="font-display text-xl font-extrabold text-[#13251A]">{recipe.name}</p>
                                <p className="text-[15px] text-[#4B5A50]">Una tanda es preparar la receta una vez. Rinde {portions(recipe.portions)}.</p>
                            </div>
                        </div>
                        <BrandField label="¿Cuántas tandas preparaste?" htmlFor="batch-count">
                            <input id="batch-count" inputMode="numeric" className={fieldClass} value={count} onFocus={(e) => e.target.select()} onChange={(e) => { setCount(e.target.value); setActual(undefined); fail(''); }} />
                        </BrandField>
                        <BrandField label="¿Cuántas porciones salieron en total?" htmlFor="batch-produced">
                            <input id="batch-produced" inputMode="numeric" className={fieldClass} value={produced} aria-describedby="batch-produced-hint" onFocus={(e) => e.target.select()} onChange={(e) => { setActual(e.target.value); fail(''); }} />
                        </BrandField>
                        <p id="batch-produced-hint" className="-mt-2 text-sm text-[#4B5A50]">Ajusta la cantidad si salieron más o menos. Se usarán los ingredientes de las tandas completas.</p>
                        <BrandField label="Caducidad del lote (opcional)" htmlFor="batch-expiry">
                            <input id="batch-expiry" type="date" className={fieldClass} min={today} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                        </BrandField>
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label="Revisar ingredientes y costo" busy={busy} onClick={() => void submit()} className="w-full" />
                        <ActionButton label="Cambiar receta" variant="text" tone="muted" onClick={back} className="w-full" />
                    </fieldset>
                ) : (
                    <>
                        <div className="space-y-3 rounded-[22px] p-4" style={{ background: colors.wash }}>
                            <div className="flex items-center gap-3">
                                <ItemInitial name={recipe.name} prepared size="lg" />
                                <div className="min-w-0 flex-1">
                                    <p className="text-[11.5px] font-bold uppercase tracking-[0.1em]" style={{ color: colors.color }}>{Number(count) === 1 ? 'Una tanda' : `${count} tandas`}</p>
                                    <p className="font-display text-xl font-extrabold text-[#13251A]">{recipe.name}</p>
                                    <p className="text-[15px] text-[#4B5A50]">{portions(Number(produced))}</p>
                                </div>
                            </div>
                            {output && (
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="text-[15px] font-bold" style={{ color: colors.deep }}>Por porción aprox.</span>
                                    <span className="font-display text-2xl font-extrabold tabular-nums" style={{ color: colors.color }}>{money(Math.round(output.cents / output.amount))}</span>
                                </div>
                            )}
                        </div>
                        {review.missing ? <InlineNotice error>Faltan ingredientes. Aún no se descontó nada.</InlineNotice> : <Eyebrow>Se descontará del inventario</Eyebrow>}
                        <div className="space-y-2">
                            {review.supplies.filter((x) => !review.missing || x.missing).map((x, i) => (
                                <div key={i} className="flex flex-wrap items-center gap-3">
                                    <ItemInitial name={x.name} prepared={false} size="sm" />
                                    <div className="min-w-[40%] flex-1">
                                        <p className="text-[15px] font-bold text-[#13251A]">{x.name}</p>
                                        <p className="text-sm text-[#4B5A50]">{x.supplier}</p>
                                    </div>
                                    <p className={`text-[15px] font-bold tabular-nums ${x.missing ? 'text-[#B42318]' : ''}`} style={x.missing ? undefined : { color: colors.color }}>
                                        {x.missing ? 'Faltan ' : ''}{stockAmount((x.missing || x.amount) / 100, x.unit)}
                                    </p>
                                </div>
                            ))}
                        </div>
                        {review.missing ? (
                            <ActionButton label="Ir a compras" onClick={buy} className="w-full" />
                        ) : (
                            <>
                                <div className="border-t border-[#E4E1D6]" />
                                <Amount label="Costo total" value={review.total} strong />
                                <Breakdown parts={[
                                    { label: 'Ingredientes', value: review.materials, color: colors.color },
                                    { label: 'Trabajo', value: review.labor, color: '#C9A24A' },
                                    { label: 'Otros costos', value: review.extras, color: FINANCE },
                                ]} />
                                <Small>Usamos las cantidades y los tiempos de tu receta. El empaque se suma al vender.</Small>
                                {review.output.length > 1 && (
                                    <>
                                        <Eyebrow>Se guarda cada preparación</Eyebrow>
                                        {review.output.map((o) => <Amount key={o.recipe} label={`${o.name} · ${portions(o.amount)}`} value={o.cents} />)}
                                    </>
                                )}
                                {!!expiry && <Small>Caducidad para todos los lotes · {expiry.split('-').reverse().join('/')}</Small>}
                                {error && <InlineNotice error>{error}</InlineNotice>}
                                <Small>Se descontarán los ingredientes y se guardarán las porciones{review.output.length > 1 ? ' y los sobrantes de las subrecetas' : ''}. Tu caja queda igual.</Small>
                                <ActionButton busy={busy} label="Guardar en inventario" onClick={() => void submit(review.total)} className="w-full" />
                            </>
                        )}
                        <ActionButton label="Corregir cantidades" variant="text" tone="muted" onClick={back} className="w-full" />
                    </>
                )}
            </div>
        </Sheet>
    );
}
