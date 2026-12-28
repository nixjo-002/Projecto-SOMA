"use client";

import { useMemo, useRef, useState } from 'react';
import { Camera, Pencil, Plus } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass, textareaClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { FieldIssue } from '@/lib/business/editorFields';
import { money, portions, recipeChoices, recipeName, unitPrice, type Recipe, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { currentIds } from '@/lib/business/offerHistory';
import { basics, draftFor, grossAmount, ingredients, readLine, recipeBody, stageTotals, times, type Draft, type Line } from '@/lib/business/recipeDraft';
import { saveRecipe } from './businessApi';
import { ItemInitial } from './ItemInitial';
import { proofBase64 } from './proof';
import { useRecipePhoto } from './recipePhoto';
import { SearchField } from './SuppliesPanel';

// Editor de receta en cuatro pasos, con las reglas de la app (mobile/src/business/RecipeEditor.tsx
// y RecipeStages.tsx; la validación es lib/business/recipeDraft.ts, copiada tal cual). Guardar una
// receta existente crea la versión siguiente: productos, cotizaciones y otras recetas conservan la
// anterior.

const TITLES = ['Rendimiento', 'Ingredientes', 'Tiempo y costos', 'Revisión'];
type Editing = { index: number; part: boolean; id: string; quantity: string; waste: string };
type Props = { data: Workshop; original?: Recipe; refresh: () => Promise<unknown>; done: () => void };

export function StageList({ stages }: { stages?: { kind: 'active' | 'waiting'; minutes: number; instruction: string }[] }) {
    if (!stages?.length) return null;
    return (
        <ol className="space-y-3">
            {stages.map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                    <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-bold ${item.kind === 'active' ? 'bg-[#1E4D2B] text-white' : 'bg-[#F5ECD3] text-[#13251A]'}`}>{i + 1}</span>
                    <div className="min-w-0">
                        <p className="text-[15px] font-bold text-[#13251A]">{item.kind === 'active' ? 'Trabajo' : 'Espera'} · {item.minutes} min</p>
                        <p className="whitespace-pre-line text-[15px] text-[#4B5A50]">{item.instruction}</p>
                    </div>
                </li>
            ))}
        </ol>
    );
}

export function RecipeEditor({ data, original, refresh, done }: Props) {
    const [initial] = useState(() => draftFor(original));
    const [draft, setDraft] = useState(initial);
    const [photo, setPhoto] = useState<string>();
    const [removePhoto, setRemove] = useState(false);
    const [step, setStep] = useState(0);
    const [line, edit] = useState<Editing>();
    const [error, setError] = useState('');
    const [issue, setIssue] = useState<FieldIssue>();
    const [busy, setBusy] = useState(false);
    const [query, setQuery] = useState('');
    const box = useRef<HTMLDivElement>(null);
    const stored = useRecipePhoto(original?.id, original?.pictured && !removePhoto);

    const offers = useMemo(() => new Map(data.offers.map((o) => [o.id, o])), [data.offers]);
    const current = useMemo(() => currentIds(data.offers), [data.offers]);
    const editingOffer = line && !line.part ? line.id : undefined;
    const offerOptions = useMemo(() => data.offers.filter((o) => current.has(o.id) || o.id === editingOffer), [data.offers, current, editingOffer]);
    const selected = line && !line.part ? offers.get(line.id) : undefined;
    const subOptions = useMemo(() => (line?.part ? recipeChoices(data.recipes, line.id, original?.family) : []), [data.recipes, line, original?.family]);
    const counts = draft.lines.filter((i) => 'offer' in i).length;

    function fail(message: string) {
        setIssue(undefined);
        setError(message);
    }
    function update(patch: Partial<Draft>) {
        setDraft({ ...draft, ...patch });
        fail('');
    }
    function page(n: number) {
        edit(undefined);
        setQuery('');
        fail('');
        setStep(n);
        box.current?.closest('[role=dialog]')?.scrollTo({ top: 0 });
    }
    async function stop() {
        if (line) {
            if (await somaConfirm({ title: '¿Descartar esta edición?', message: 'Los demás ingredientes se conservarán.', confirmText: 'Volver a ingredientes', cancelText: 'Seguir editando', danger: true })) page(1);
            return;
        }
        if ((draft !== initial || photo || removePhoto) && !(await somaConfirm({ title: '¿Descartar los cambios?', message: 'Se perderán los cambios de los cuatro pasos.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', danger: true }))) return;
        done();
    }
    function start(index: number, part: boolean) {
        const item = draft.lines[index];
        fail('');
        setQuery('');
        edit({
            index,
            part,
            id: item ? ('recipe' in item ? item.recipe : item.offer) : '',
            quantity: item ? String(item.quantity) : part ? '1' : '',
            waste: item && 'waste' in item ? String(item.waste) : '0',
        });
        box.current?.closest('[role=dialog]')?.scrollTo({ top: 0 });
    }
    async function choosePhoto(file: File | undefined) {
        if (!file) return;
        try {
            fail('');
            setPhoto(await proofBase64(file, 'Elige una foto de la receta.'));
        } catch (e) {
            fail((e as Error).message);
        }
    }
    async function next() {
        if (busy) return;
        fail('');
        try {
            if (line) {
                const entry = readLine(line.part, line.id, line.quantity, line.waste);
                const lines = [...draft.lines];
                lines[line.index] = entry;
                ingredients(lines);
                update({ lines });
                page(1);
                return;
            }
            if (step === 0) basics(draft);
            if (step === 1) ingredients(draft.lines);
            if (step === 2) times(draft);
            if (step < 3) {
                page(step + 1);
                return;
            }
            setBusy(true);
            await saveRecipe({ ...recipeBody(draft, original?.id), photo, removePhoto });
            await refresh();
            done();
        } catch (e) {
            const field = e instanceof FieldIssue ? box.current?.querySelector<HTMLElement>(`#recipe-${e.key}`) : null;
            if (e instanceof FieldIssue && field) {
                setIssue(e);
                requestAnimationFrame(() => field.focus());
            } else fail((e as Error).message);
        } finally {
            setBusy(false);
        }
    }

    const warn = (key: string) => (issue?.key === key ? issue.message : undefined);
    function field(key: 'name' | 'portions' | 'active' | 'waiting' | 'hourly' | 'extras' | 'steps', label: string, hint?: string) {
        const isMoney = key === 'hourly' || key === 'extras';
        const props = {
            id: `recipe-${key}`,
            value: draft[key],
            'aria-invalid': !!warn(key) || undefined,
            onChange: (e: { target: { value: string } }) => { if (issue?.key === key) setIssue(undefined); update({ [key]: e.target.value }); },
        };
        return (
            <BrandField label={label} htmlFor={props.id} hint={hint} error={warn(key)}>
                {isMoney ? <MoneyInput {...props} placeholder="0.00" invalid={!!warn(key)} maxLength={12} />
                    : key === 'steps' ? <textarea {...props} className={textareaClass} maxLength={2000} rows={4} />
                    : <input {...props} className={fieldClass} maxLength={key === 'name' ? 90 : 6} placeholder={key === 'name' ? 'Ej. Brownies' : undefined} inputMode={key === 'name' ? 'text' : 'numeric'} autoComplete="off" />}
            </BrandField>
        );
    }
    function describe(item: Line) {
        if ('recipe' in item) return `${recipeName(data.recipes, item.recipe)} · ${portions(item.quantity)}`;
        const o = offers.get(item.offer);
        return `${o?.name ?? 'Insumo'} · ${item.quantity} ${o?.unit ?? ''} · ${o?.supplier ?? ''}${item.waste ? ` · Merma ${item.waste} %` : ''}`;
    }
    const nameOf = (item: Line) => ('offer' in item ? offers.get(item.offer)?.name ?? 'Insumo' : recipeName(data.recipes, item.recipe));
    const cover = photo || (stored && !removePhoto)
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={photo ? `data:image/jpeg;base64,${photo}` : stored!} alt="Foto de la receta" className="h-[74px] w-[74px] shrink-0 rounded-2xl object-cover" />
        : <ItemInitial name={draft.name || 'R'} prepared size="lg" />;
    const total = step === 3 && !line ? safeTimes(draft) : null;
    const q = normalize(query.trim());

    return (
        <Sheet title={original ? 'Editar receta' : 'Nueva receta'} onClose={() => void stop()}>
            <div ref={box} className="space-y-4">
                <div>
                    <div className="flex items-baseline justify-between gap-3">
                        <h3 aria-live="polite" className="font-display text-lg font-extrabold text-[#13251A]">{line ? (line.part ? 'Subreceta' : 'Ingrediente') : TITLES[step]}</h3>
                        <Eyebrow>{step + 1} de 4</Eyebrow>
                    </div>
                    <div className="mt-2 flex gap-1.5" aria-hidden="true">
                        {TITLES.map((t, i) => <span key={t} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-[#1E4D2B]' : 'bg-[#E4E1D6]'}`} />)}
                    </div>
                    {step > 0 && !!draft.name.trim() && <p className="mt-2 text-sm text-[#4B5A50]">{draft.name.trim()}</p>}
                </div>

                {step === 0 && (
                    <>
                        <div className="flex items-start gap-3">
                            {cover}
                            <div className="min-w-0 flex-1">{field('name', 'Nombre de la receta')}</div>
                        </div>
                        <div className="flex flex-wrap gap-2 [&>*]:min-w-[10rem] [&>*]:flex-1">
                            <label className="press flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#F6F5F0] px-4 text-[15px] font-bold text-[#1E4D2B] focus-within:ring-2 focus-within:ring-[#1E4D2B]">
                                <Camera className="h-5 w-5" aria-hidden="true" />
                                {photo || original?.pictured ? 'Cambiar foto' : 'Agregar foto'}
                                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = ''; }} />
                            </label>
                            {photo ? <ActionButton label="Descartar foto nueva" variant="text" tone="muted" onClick={() => setPhoto(undefined)} />
                                : original?.pictured && <ActionButton label={removePhoto ? 'Conservar foto' : 'Quitar foto'} variant="text" tone="muted" onClick={() => setRemove(!removePhoto)} />}
                        </div>
                        {field('portions', 'Porciones vendibles por tanda', 'Si una bandeja rinde 12 piezas, escribe 12.')}
                        {original && <InlineNotice>Guardar crea la versión {original.revision + 1}. Tus productos y otras recetas conservarán la versión anterior.</InlineNotice>}
                    </>
                )}

                {step === 1 && !line && (
                    <>
                        <p className="text-[15px] text-[#4B5A50]">{draft.lines.length ? 'Toca una línea para cambiarla o quitarla.' : `Agrega lo que necesitas para una tanda de ${portions(Number(draft.portions))}.`}</p>
                        <div className="flex flex-wrap gap-2 [&>*]:min-w-[11rem] [&>*]:flex-1">
                            {counts < 80 && <ActionButton label="Agregar ingrediente" variant="text" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={() => start(draft.lines.length, false)} className="rounded-2xl bg-[#F6F5F0]" />}
                            {draft.lines.length - counts < 20 && data.recipes.some((r) => r.family !== original?.family) && (
                                <ActionButton label="Agregar subreceta" variant="text" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={() => start(draft.lines.length, true)} className="rounded-2xl bg-[#F6F5F0]" />
                            )}
                        </div>
                        <ul className="space-y-2">
                            {draft.lines.map((item, i) => (
                                <li key={i}>
                                    <button type="button" onClick={() => start(i, 'recipe' in item)} className="press flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-[#F6F5F0] p-3 text-left">
                                        <ItemInitial name={nameOf(item)} prepared={'recipe' in item} size="sm" />
                                        <span className="min-w-0 flex-1 text-[15px] font-bold text-[#13251A]">{describe(item)}</span>
                                        <Pencil className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-label="Cambiar" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                )}

                {line && (
                    <>
                        {(line.part ? subOptions.length : offerOptions.length) > 6 && <SearchField value={query} onChange={setQuery} label={line.part ? 'Buscar receta' : 'Buscar insumo o proveedor'} />}
                        <div role="radiogroup" aria-label={line.part ? 'Receta' : 'Insumo y proveedor'} className="max-h-[40dvh] space-y-2 overflow-y-auto">
                            {line.part
                                ? subOptions.filter((o) => !q || normalize(o.label).includes(q)).map((o) => (
                                    <Option key={o.key} checked={line.id === o.key} onPick={() => { edit({ ...line, id: o.key }); fail(''); }}>
                                        <ItemInitial name={o.label} prepared size="sm" />
                                        <span className="text-[15px] font-bold text-[#13251A]">{o.label}</span>
                                    </Option>
                                ))
                                : offerOptions.filter((o) => !q || normalize(`${o.name} ${o.supplier} ${o.size} ${o.unit}`).includes(q)).map((o) => (
                                    <Option key={o.id} checked={line.id === o.id} onPick={() => { edit({ ...line, id: o.id }); fail(''); }}>
                                        <ItemInitial name={o.name} prepared={false} size="sm" />
                                        <span className="min-w-0">
                                            <span className="block text-[15px] font-bold text-[#13251A]">{o.name} · {o.supplier}</span>
                                            {!current.has(o.id) && <span className="block text-sm text-[#903D1E]">Precio anterior</span>}
                                            <span className="block text-sm text-[#4B5A50]">{money(o.cents)} por {o.size} {o.unit}</span>
                                            <span className="block text-[15px] font-bold text-[#1E4D2B]">{unitPrice(o)}</span>
                                        </span>
                                    </Option>
                                ))}
                        </div>
                        <BrandField label={line.part ? 'Porciones necesarias' : `Cantidad útil${selected ? ` (${selected.unit})` : ''}`} htmlFor="recipe-quantity" error={warn('quantity')}>
                            <input id="recipe-quantity" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={8} value={line.quantity} aria-invalid={!!warn('quantity') || undefined}
                                onChange={(e) => { edit({ ...line, quantity: e.target.value }); if (issue?.key === 'quantity') setIssue(undefined); fail(''); }} />
                        </BrandField>
                        {!line.part && (
                            <>
                                <BrandField label="Merma (%)" htmlFor="recipe-waste" hint="Deja 0 si aprovechas todo el ingrediente." error={warn('waste')}>
                                    <input id="recipe-waste" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={2} value={line.waste} aria-invalid={!!warn('waste') || undefined}
                                        onChange={(e) => { edit({ ...line, waste: e.target.value }); fail(''); }} />
                                </BrandField>
                                {selected && /^\d+$/.test(line.quantity) && Number(line.quantity) > 0 && Number(line.quantity) <= 1e7 && /^\d{1,2}$/.test(line.waste) && (
                                    <p className="text-[15px] font-bold text-[#13251A]">Necesitas por tanda · {grossAmount(Number(line.quantity), selected.unit, Number(line.waste))} {selected.unit}</p>
                                )}
                            </>
                        )}
                    </>
                )}

                {step === 2 && (
                    <>
                        {!draft.stages.length && (
                            <>
                                {field('active', 'Trabajo activo (min)', 'Solo el tiempo que dedicas a esta preparación.')}
                                {field('waiting', 'Horno, enfriado o espera (min)', 'La espera suma tiempo sin aumentar la mano de obra.')}
                            </>
                        )}
                        <StageEditor draft={draft} update={update} />
                        {field('hourly', 'Valor de tu hora', 'Escribe 0 si decides excluir tu tiempo.')}
                        {field('extras', 'Energía y otros costos')}
                        {field('steps', draft.stages.length ? 'Notas adicionales (opcional)' : 'Preparación (opcional)')}
                    </>
                )}

                {total && (
                    <>
                        <div className="rounded-[22px] border border-[#E4E1D6] bg-white p-4">
                            <div className="flex items-center gap-3">
                                {cover}
                                <div>
                                    <p className="font-display text-xl font-extrabold text-[#13251A]">{portions(Number(draft.portions))}</p>
                                    <p className="text-[15px] text-[#4B5A50]">{total.active + total.waiting} min por tanda</p>
                                </div>
                            </div>
                            <dl className="mt-3 space-y-1.5 border-t border-[#E4E1D6] pt-3 text-[15px]">
                                {([['Trabajo', `${total.active} min a ${money(total.hourly)}/h`], ['Espera', `${total.waiting} min`], ['Otros costos', money(total.extras)]] as const).map(([label, value]) => (
                                    <div key={label} className="flex flex-wrap justify-between gap-x-3"><dt className="text-[#4B5A50]">{label}</dt><dd className="font-bold tabular-nums text-[#13251A]">{value}</dd></div>
                                ))}
                            </dl>
                            {counts < draft.lines.length && <p className="mt-2 text-sm text-[#4B5A50]">Al cotizar se suman las tandas y los tiempos de las subrecetas.</p>}
                        </div>
                        <Eyebrow>Composición de la tanda</Eyebrow>
                        <ul className="space-y-2">
                            {draft.lines.map((item, i) => (
                                <li key={i} className="flex items-center gap-3"><ItemInitial name={nameOf(item)} prepared={'recipe' in item} size="sm" /><span className="text-[15px] text-[#13251A]">{describe(item)}</span></li>
                            ))}
                        </ul>
                        <StageList stages={total.stages} />
                        {!!draft.steps && <p className="whitespace-pre-line text-[15px] text-[#13251A]">{draft.steps}</p>}
                        <ActionButton label="Corregir ingredientes" variant="text" disabled={busy} onClick={() => page(1)} className="w-full" />
                    </>
                )}

                {error && <InlineNotice error>{error}</InlineNotice>}
                <ActionButton
                    disabled={step === 1 && !line && !draft.lines.length}
                    busy={busy}
                    label={line ? (line.part ? 'Aceptar subreceta' : 'Aceptar ingrediente') : step === 3 ? (original ? `Guardar versión ${original.revision + 1}` : 'Guardar receta') : step === 2 ? 'Revisar receta' : 'Continuar'}
                    onClick={next}
                    className="w-full"
                />
                {line && draft.lines[line.index] && (
                    <ActionButton label="Quitar de la receta" variant="text" tone="danger" className="w-full" onClick={async () => {
                        if (!(await somaConfirm({ title: '¿Quitar de la receta?', message: describe(draft.lines[line.index]), confirmText: 'Quitar', cancelText: 'Seguir editando', danger: true }))) return;
                        update({ lines: draft.lines.filter((_, i) => i !== line.index) });
                        page(1);
                    }} />
                )}
                {step > 0 && <ActionButton label={line ? 'Cancelar edición' : 'Anterior'} variant="text" tone="muted" disabled={busy} onClick={() => (line ? void stop() : page(step - 1))} className="w-full" />}
            </div>
        </Sheet>
    );
}

// La revisión dibuja lo que se va a guardar; si algo no valida, el paso anterior ya lo habría parado.
function safeTimes(d: Draft) {
    try {
        return times(d);
    } catch {
        return null;
    }
}

function Option({ checked, onPick, children }: { checked: boolean; onPick: () => void; children: React.ReactNode }) {
    return (
        <button type="button" role="radio" aria-checked={checked} onClick={onPick}
            className={`press flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-3 text-left ${checked ? 'border-[#1E4D2B] bg-[#E7EFE6] shadow-[0_0_0_1px_#1E4D2B]' : 'border-[#E4E1D6] bg-white'}`}>
            {children}
        </button>
    );
}

type Stages = Draft['stages'];
function StageEditor({ draft, update }: { draft: Draft; update: (patch: Partial<Draft>) => void }) {
    const { stages } = draft;
    const totals = stageTotals(stages.map((i) => ({ ...i, minutes: Number(i.minutes) || 0 })));
    function change(i: number, patch: Partial<Stages[number]>) {
        update({ stages: stages.map((item, j) => (j === i ? { ...item, ...patch } : item)) });
    }
    function add() {
        const next: Stages = [...stages];
        if (!next.length && (Number(draft.active) > 0 || Number(draft.waiting) > 0)) {
            if (Number(draft.active) > 0) next.push({ kind: 'active', minutes: draft.active, instruction: '' });
            if (Number(draft.waiting) > 0) next.push({ kind: 'waiting', minutes: draft.waiting, instruction: '' });
        } else next.push({ kind: 'active', minutes: '', instruction: '' });
        update({ stages: next });
    }
    async function remove(i: number) {
        if (!(await somaConfirm({ title: `¿Quitar la etapa ${i + 1}?`, message: 'Se eliminarán su instrucción y sus minutos.', confirmText: 'Quitar', cancelText: 'Seguir editando', danger: true }))) return;
        update({ stages: stages.filter((_, j) => j !== i), ...(stages.length === 1 ? { active: '0', waiting: '0' } : {}) });
    }
    return (
        <>
            {!!stages.length && <p className="text-[15px] text-[#13251A]">Trabajo · {totals.active} min · Espera · {totals.waiting} min<br /><span className="text-[#4B5A50]">Solo el trabajo suma mano de obra.</span></p>}
            {stages.map((stage, i) => (
                <div key={i} className="space-y-3 rounded-2xl bg-[#F6F5F0] p-4">
                    <p className="text-[15px] font-bold text-[#13251A]">Etapa {i + 1}</p>
                    <Segmented label={`Tipo de la etapa ${i + 1}`} value={stage.kind} options={[{ value: 'active', label: 'Trabajo' }, { value: 'waiting', label: 'Espera' }]} onChange={(kind) => change(i, { kind })} />
                    <BrandField label="Instrucción" htmlFor={`stage-${i}-text`}>
                        <textarea id={`stage-${i}-text`} className={textareaClass} maxLength={400} rows={2} value={stage.instruction} placeholder={stage.kind === 'active' ? 'Ej. Mezclar los ingredientes' : 'Ej. Enfriar antes de cortar'} onChange={(e) => change(i, { instruction: e.target.value })} />
                    </BrandField>
                    <BrandField label="Minutos" htmlFor={`stage-${i}-min`}>
                        <input id={`stage-${i}-min`} className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={5} value={stage.minutes} onChange={(e) => change(i, { minutes: e.target.value })} />
                    </BrandField>
                    <ActionButton label="Quitar etapa" variant="text" tone="danger" onClick={() => void remove(i)} className="w-full" />
                </div>
            ))}
            {stages.length < 30 && <ActionButton label={stages.length ? 'Agregar etapa' : 'Desglosar tiempos por etapas'} variant="text" icon={stages.length ? <Plus className="h-5 w-5" aria-hidden="true" /> : undefined} onClick={add} className="w-full rounded-2xl bg-[#F6F5F0]" />}
        </>
    );
}
