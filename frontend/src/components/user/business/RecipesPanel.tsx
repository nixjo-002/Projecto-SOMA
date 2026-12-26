"use client";

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Flag, Loader2, Plus } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { Card, Eyebrow, Hero, Segmented, Sheet } from '@/components/user/panel/ui';
import { latest, money, portions, recipeName, type Recipe, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { defaultScenario, marginLabel, production, simulate, type Scenario } from '@/lib/business/simulation';
import { recipeCost, type RecipeCosts } from './businessApi';
import { ItemInitial } from './ItemInitial';
import { RecipeEditor, StageList } from './RecipeEditor';
import { useRecipePhoto } from './recipePhoto';
import { SearchField, SuppliesSheet } from './SuppliesPanel';

// Recetas e insumos, con las reglas de la app (mobile/src/business/RecipeCard.tsx y
// RecipeSimulator.tsx; el cálculo es lib/business/simulation.ts, copiado tal cual, y el costo de
// las tandas lo da el backend). Crear un producto o una cotización desde la receta sigue en la app.

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Tab = 'ingredients' | 'work' | 'cost';

/** Tarjeta del tablero: cuántos insumos y recetas hay, y el acceso a cada uno. */
export function KitchenCard({ data, refresh }: Props) {
    const [open, setOpen] = useState<null | 'supplies' | 'recipes'>(null);
    const supplies = useMemo(() => new Set(data.offers.map((o) => `${o.name.toLowerCase()}|${o.unit}`)).size, [data.offers]);
    const recipes = useMemo(() => latest(data.recipes), [data.recipes]);
    const tiles = [
        { key: 'supplies' as const, label: 'Insumos', count: supplies, detail: supplies ? `${data.offers.length === 1 ? '1 precio' : `${data.offers.length} precios`} registrados` : 'Registra tus precios', color: 'bg-[#1E4D2B]' },
        { key: 'recipes' as const, label: 'Recetas', count: recipes.length, detail: recipes.length ? recipes[0].name + (recipes.length > 1 ? ` y ${recipes.length - 1} más` : '') : 'Calcula su costo', color: 'bg-[#C9A24A]' },
    ];
    return (
        <Card>
            <Eyebrow>Insumos y recetas</Eyebrow>
            <div className="mt-3 grid grid-cols-2 gap-2">
                {tiles.map((t) => (
                    <button key={t.key} type="button" onClick={() => setOpen(t.key)} className="press flex min-h-[112px] flex-col items-start rounded-[20px] bg-[#F6F5F0] p-4 text-left">
                        <span className={`h-2.5 w-2.5 rounded-full ${t.color}`} aria-hidden="true" />
                        <span className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#13251A]">{t.count}</span>
                        <span className="text-[15px] font-bold text-[#13251A]">{t.label}</span>
                        <span className="text-sm text-[#4B5A50]">{t.detail}</span>
                    </button>
                ))}
            </div>
            {open === 'supplies' && <SuppliesSheet data={data} refresh={refresh} close={() => setOpen(null)} />}
            {open === 'recipes' && <RecipesSheet data={data} refresh={refresh} close={() => setOpen(null)} supplies={() => setOpen('supplies')} />}
        </Card>
    );
}

function RecipesSheet({ data, refresh, close, supplies }: Props & { close: () => void; supplies: () => void }) {
    const [history, showHistory] = useState(false);
    const [query, setQuery] = useState('');
    const [editing, setEditing] = useState<{ original?: Recipe } | null>(null);
    const [open, setOpen] = useState<{ recipe: Recipe; tab: Tab } | null>(null);
    const current = useMemo(() => latest(data.recipes), [data.recipes]);
    const scenarios = useState<Record<string, Scenario>>({});

    if (editing) return <RecipeEditor data={data} original={editing.original} refresh={refresh} done={() => setEditing(null)} />;
    if (open) {
        const isCurrent = current.includes(open.recipe);
        return <RecipeSheet recipe={open.recipe} data={data} current={isCurrent} tab={open.tab} setTab={(tab) => setOpen({ ...open, tab })} scenarios={scenarios}
            edit={() => { setOpen(null); setEditing({ original: open.recipe }); }} close={() => setOpen(null)} />;
    }
    const items = (history ? [...data.recipes].sort((a, b) => a.name.localeCompare(b.name) || b.revision - a.revision) : current);
    const q = normalize(query.trim());
    const shown = items.filter((r) => !q || normalize(`${r.name} ${r.ingredients.map((i) => i.name).join(' ')}`).includes(q));
    return (
        <Sheet title="Recetas" onClose={close}>
            <div className="space-y-4">
                {data.offers.length
                    ? <ActionButton label="Nueva receta" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={() => setEditing({})} className="w-full" />
                    : <ActionButton label="Registra un insumo primero" variant="text" onClick={supplies} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                {!current.length && <p className="text-[15px] text-[#4B5A50]">Define el rendimiento de una tanda, los ingredientes y el tiempo de trabajo para calcular su costo.</p>}
                {data.recipes.length > current.length && <ActionButton label={history ? 'Ocultar versiones anteriores' : 'Ver versiones anteriores'} variant="text" tone="muted" onClick={() => showHistory(!history)} className="w-full" />}
                {items.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar receta o ingrediente" />}
                {!!q && !shown.length && <p className="text-[15px] text-[#4B5A50]">Ninguna receta coincide con la búsqueda.</p>}
                <ul className="space-y-3">
                    {shown.map((r) => <RecipeRow key={r.id} recipe={r} current={current.includes(r)} open={() => setOpen({ recipe: r, tab: 'ingredients' })} edit={() => setEditing({ original: r })} />)}
                </ul>
            </div>
        </Sheet>
    );
}

function Cover({ recipe, size }: { recipe: Recipe; size: 'md' | 'lg' }) {
    const src = useRecipePhoto(recipe.id, recipe.pictured);
    const box = size === 'lg' ? 'h-20 w-20' : 'h-16 w-16';
    // eslint-disable-next-line @next/next/no-img-element
    return src ? <img src={src} alt="" className={`${box} shrink-0 rounded-[20px] object-cover`} /> : <ItemInitial name={recipe.name} prepared size="lg" />;
}

function RecipeRow({ recipe: r, current, open, edit }: { recipe: Recipe; current: boolean; open: () => void; edit: () => void }) {
    return (
        <li className="space-y-3 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
            <div className="flex items-center gap-3">
                <Cover recipe={r} size="md" />
                <div className="min-w-0 flex-1">
                    <Eyebrow>Versión {r.revision} · {current ? 'Actual' : 'Anterior'}</Eyebrow>
                    <p className="font-display text-lg font-extrabold text-[#13251A]">{r.name}</p>
                    <p className="text-sm text-[#4B5A50]">{portions(r.portions)} · {r.active + r.waiting} min{r.components?.length ? ' + subrecetas' : ''}</p>
                </div>
            </div>
            <div className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px]">
                <p className="font-bold text-[#13251A]">
                    {r.ingredients.length} {r.ingredients.length === 1 ? 'ingrediente' : 'ingredientes'}
                    {r.components?.length ? ` · ${r.components.length} ${r.components.length === 1 ? 'subreceta' : 'subrecetas'}` : ''}
                    {r.stages?.length ? ` · ${r.stages.length} ${r.stages.length === 1 ? 'etapa' : 'etapas'}` : ''}
                </p>
                <p className="text-[#4B5A50]">Trabajo · {r.active} min · Espera · {r.waiting} min</p>
            </div>
            <div className="flex flex-wrap gap-2 [&>*]:min-w-[10rem] [&>*]:flex-1">
                <ActionButton label="Ver ficha y costos" onClick={open} />
                {current && <ActionButton label="Editar receta" variant="text" onClick={edit} className="rounded-2xl bg-[#F6F5F0]" />}
            </div>
        </li>
    );
}

function RecipeSheet({ recipe: r, data, current, tab, setTab, scenarios: [all, setAll], edit, close }: {
    recipe: Recipe; data: Workshop; current: boolean; tab: Tab; setTab: (t: Tab) => void;
    scenarios: [Record<string, Scenario>, (v: Record<string, Scenario>) => void]; edit: () => void; close: () => void;
}) {
    const photo = useRecipePhoto(r.id, r.pictured);
    const scenario = all[r.id] ?? defaultScenario(r.portions);
    return (
        <Sheet title={r.name} onClose={close}>
            <div className="space-y-4">
                <p className="-mt-2 text-sm text-[#4B5A50]">Versión {r.revision} · {current ? 'Actual' : 'Anterior'} · {portions(r.portions)}</p>
                <Segmented label="Sección de la receta" value={tab} onChange={setTab} options={[{ value: 'ingredients', label: 'Ingredientes' }, { value: 'work', label: 'Preparación' }, { value: 'cost', label: 'Costos' }]} />
                {tab === 'ingredients' && (
                    <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {photo && <img src={photo} alt={`Foto de ${r.name}`} className="aspect-[4/3] w-full rounded-[22px] object-cover" />}
                        <Eyebrow>Para una tanda</Eyebrow>
                        <ul className="space-y-3">
                            {r.ingredients.map((item, i) => (
                                <li key={i} className="flex items-center gap-3">
                                    <ItemInitial name={item.name} prepared={false} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[15px] font-bold text-[#13251A]">{item.name}</p>
                                        <p className="text-sm text-[#4B5A50]">{item.supplier}{item.waste ? ` · Merma ${item.waste} %` : ''}</p>
                                    </div>
                                    <p className="shrink-0 text-[15px] font-bold tabular-nums text-[#13251A]">{item.quantity} {item.unit}</p>
                                </li>
                            ))}
                            {r.components?.map((part) => (
                                <li key={part.recipe} className="flex items-center gap-3">
                                    <ItemInitial name={recipeName(data.recipes, part.recipe)} prepared />
                                    <p className="text-[15px] text-[#13251A]">{recipeName(data.recipes, part.recipe)} · {portions(part.quantity)}</p>
                                </li>
                            ))}
                        </ul>
                        {r.ingredients.some((i) => i.waste) && <p className="text-sm text-[#4B5A50]">Las cantidades son útiles. El costo incluye la merma.</p>}
                    </>
                )}
                {tab === 'work' && (
                    <>
                        <Hero>
                            <p className="text-xs font-bold uppercase tracking-[0.08em] text-white/80">Tiempo de esta preparación</p>
                            <p className="mt-1 font-display text-3xl font-extrabold">{r.active + r.waiting} min</p>
                            <p className="text-[15px] text-white/90">{r.active} min de trabajo · {r.waiting} min de espera</p>
                        </Hero>
                        <StageList stages={r.stages} />
                        {!!r.steps.trim() && <p className="whitespace-pre-line text-[15px] text-[#13251A]">{r.steps}</p>}
                        {!r.steps.trim() && !r.stages?.length && <p className="text-[15px] text-[#4B5A50]">Esta versión solo tiene tiempos totales. Puedes añadir instrucciones al editar la receta.</p>}
                    </>
                )}
                {tab === 'cost' && <Simulator recipe={r} fields={scenario} change={(v) => setAll({ ...all, [r.id]: v })} />}
                {current && <ActionButton label="Editar receta" variant="text" onClick={edit} className="w-full" />}
            </div>
        </Sheet>
    );
}

type Load = { key: string; data?: RecipeCosts; error?: string };
function useCosts(recipe: Recipe, batches: number) {
    const [load, setLoad] = useState<Load>();
    const [attempt, retry] = useState(0);
    // Todas las cantidades de una misma tanda requieren la misma producción.
    const first = (batches - 1) * recipe.portions + 1;
    const key = `${recipe.id}/${batches > 1 ? first : 1}#${attempt}`;
    useEffect(() => {
        if (!batches || load?.key === key) return;
        let live = true;
        const timer = setTimeout(() => {
            recipeCost(recipe.id, batches > 1 ? first : undefined)
                .then((data) => { if (live) setLoad({ key, data }); })
                .catch((e) => { if (live) setLoad({ key, error: e instanceof Error ? e.message : 'No se pudo calcular el costo.' }); });
        }, batches === 1 ? 0 : 250);
        return () => { live = false; clearTimeout(timer); };
    }, [key, recipe.id, first, batches, load?.key]);
    return { current: load?.key === key ? load : undefined, retry: () => retry(attempt + 1) };
}

function Row({ label, value }: { label: string; value: string }) {
    return <div className="flex flex-wrap justify-between gap-x-3 text-[15px]"><span className="text-[#4B5A50]">{label}</span><span className="font-bold tabular-nums text-[#13251A]">{value}</span></div>;
}

function Summary({ sale, cost, goal }: { sale: number; cost: number; goal: number }) {
    const profit = sale - cost;
    const margin = (profit * 100) / sale;
    const reached = profit * 100 >= goal * sale;
    return (
        <div className="rounded-[22px] bg-[#F6F5F0] p-4">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-bold text-[#13251A]">{profit < 0 ? 'Pérdida estimada' : profit === 0 ? 'Punto de equilibrio' : 'Ganancia estimada'}</p>
                <p aria-live="polite" className={`font-display text-2xl font-extrabold tabular-nums ${profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{money(Math.abs(profit))}</p>
            </div>
            <div className="relative mt-3 h-3 rounded-full bg-white" aria-hidden="true">
                <span className="grow-in absolute inset-y-0 left-0 rounded-full bg-[#1E4D2B]" style={{ width: `${Math.max(0, Math.min(100, margin))}%` }} />
                {goal > 0 && <span className="absolute -top-1 h-5 w-0.5 rounded bg-[#C9A24A]" style={{ left: `${goal}%` }} />}
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-[15px]">
                <span className={`font-bold ${profit < 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>Margen {marginLabel(margin, goal)}</span>
                <span className="flex items-center gap-1.5 text-[#4B5A50]">
                    {reached ? <CheckCircle2 className="h-4 w-4 text-[#1E4D2B]" aria-hidden="true" /> : <Flag className="h-4 w-4" aria-hidden="true" />}
                    Meta {goal} %{reached ? ' · alcanzada' : ''}
                </span>
            </div>
            <div className="mt-3 space-y-1.5 border-t border-[#E4E1D6] pt-3">
                <Row label="Venta total" value={money(sale)} />
                <Row label="Costo de producción" value={money(cost)} />
            </div>
        </div>
    );
}

function Simulator({ recipe, fields, change }: { recipe: Recipe; fields: Scenario; change: (v: Scenario) => void }) {
    const [previous, remember] = useState<number>();
    const [details, show] = useState(false);
    const plan = production(fields.quantity, recipe.portions);
    const { current, retry } = useCosts(recipe, plan?.batches ?? 0);
    const costs = current?.data;
    const estimate = plan && costs ? simulate(costs.cost, plan.count, fields) : null;
    const result = estimate?.result;
    function input(key: keyof Scenario, label: string) {
        const props = {
            id: `sim-${key}`,
            value: fields[key],
            maxLength: 10,
            onChange: (e: { target: { value: string } }) => { remember(undefined); change({ ...fields, [key]: e.target.value }); },
        };
        return (
            <BrandField label={label} htmlFor={props.id}>
                {key === 'price' ? <MoneyInput {...props} placeholder="0.00" /> : <input {...props} className={fieldClass} inputMode="numeric" autoComplete="off" />}
            </BrandField>
        );
    }
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
                {input('quantity', 'Porciones a vender')}
                {input('price', 'Precio de lista')}
                {input('discount', 'Descuento (%)')}
                {input('goal', 'Margen meta (%)')}
            </div>
            {!plan ? <InlineNotice error>Indica de 1 a 10 000 porciones enteras.</InlineNotice>
                : current?.error ? (
                    <>
                        <InlineNotice error>{current.error}</InlineNotice>
                        <ActionButton label="Reintentar" variant="text" onClick={retry} className="w-full" />
                    </>
                ) : !costs ? (
                    <p className="flex items-center gap-2 text-[15px] text-[#4B5A50]" role="status"><Loader2 className="h-5 w-5 animate-spin text-[#1E4D2B]" aria-hidden="true" />Calculando costos…</p>
                ) : !estimate ? <InlineNotice error>Ingresa porcentajes enteros de 0 a 99.</InlineNotice>
                : (
                    <>
                        {result ? <Summary sale={result.sale} cost={costs.cost} goal={Number(fields.goal)} /> : <Row label="Costo de producción" value={money(costs.cost)} />}
                        <p className="text-[15px] text-[#13251A]">
                            {plan.batches === 1 ? '1 tanda' : `${plan.batches} tandas`} de {portions(recipe.portions)} · {plan.spare ? (plan.spare === 1 ? 'Sobra 1 porción' : `Sobran ${plan.spare} porciones`) : 'Sin sobrantes'}
                        </p>
                        {!result && !!fields.price && <InlineNotice error>Ingresa hasta $100,000.00 con dos decimales como máximo. El precio con descuento debe ser de al menos $0.01.</InlineNotice>}
                        <div className="space-y-1.5">
                            {result && Number(fields.discount) > 0 && (
                                <>
                                    <Row label="Cobro por porción" value={money(result.unit)} />
                                    <Row label="Descuento total" value={money(result.lost)} />
                                </>
                            )}
                            <Row label="Lista para cubrir costos" value={money(estimate.minimum)} />
                            {Number(fields.goal) > 0 && <Row label={`Lista para un margen del ${Number(fields.goal)} %`} value={money(estimate.suggested)} />}
                        </div>
                        {estimate.suggested > 10000000 ? <InlineNotice>La meta supera el precio máximo. Revisa el margen o el descuento.</InlineNotice>
                            : result?.list === estimate.suggested
                                ? previous !== undefined && <ActionButton label={`Volver a ${money(previous)}`} variant="text" onClick={() => { change({ ...fields, price: (previous / 100).toFixed(2) }); remember(undefined); }} className="w-full" />
                                : <ActionButton label={`Probar ${money(estimate.suggested)}`} variant="text" onClick={() => { remember(result?.list); change({ ...fields, price: (estimate.suggested / 100).toFixed(2) }); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                        <ActionButton label={details ? 'Ocultar desglose' : 'Ver costos de producción'} variant="text" tone="muted" aria-expanded={details} onClick={() => show(!details)} className="w-full" />
                        {details && (
                            <div className="space-y-1.5 rounded-2xl border border-[#E4E1D6] px-4 py-3">
                                <Row label="Ingredientes" value={money(costs.materials)} />
                                <Row label={`Trabajo · ${costs.active} min`} value={money(costs.labor)} />
                                <Row label="Otros costos" value={money(costs.extras)} />
                                <p className="text-sm text-[#4B5A50]">Espera · {costs.waiting} min sin cargo de mano de obra.{recipe.components?.length ? ' Incluye las tandas completas de subrecetas.' : ''}</p>
                            </div>
                        )}
                        <p className="text-sm text-[#4B5A50]">Se costean tandas completas a los precios de esta versión. Solo se cobran las porciones vendidas. Sin empaque. El precio con descuento se redondea por porción. Para cotizar un pedido con este precio usa la app SOMA.</p>
                    </>
                )}
            <ActionButton label="Restablecer simulación" variant="text" tone="muted" onClick={() => { change(defaultScenario(recipe.portions)); show(false); remember(undefined); }} className="w-full" />
        </div>
    );
}
