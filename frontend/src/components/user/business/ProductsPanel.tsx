"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Camera, Loader2, Plus, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { FieldIssue, readAmount, requiredText } from '@/lib/business/editorFields';
import { latest, money, offerLabel, portions, priceComparison, recipeChoices, recipeName, type Product, type Quote, type Recipe, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { currentIds } from '@/lib/business/offerHistory';
import type { Order } from '@/lib/business/orders';
import { presentations, quoteRequest, withPackaging, type SalePlan } from '@/lib/business/quotePlan';
import { grossAmount } from '@/lib/business/recipeDraft';
import { linkRecipe, quote as requestQuote, saveProduct } from './businessApi';
import { AmountRow, FinancialSummary } from './FinancialSummary';
import { ItemInitial } from './ItemInitial';
import { proofBase64 } from './proof';
import { useItemPhoto } from './recipePhoto';
import { SearchField } from './SuppliesPanel';

// Productos y cotizaciones, con las reglas de la app (la sección «product» y «quote» de
// mobile/src/app/socio/negocio.tsx, el formulario de producto, vincular y cotizar de Editor.tsx,
// Result.tsx y SimulationQuote.tsx; lib/business/quotePlan.ts copiado tal cual). El backend
// calcula cada cotización; la web solo la dibuja. El pedido se crea desde la cotización con OrderSchedule (OrderCreate.tsx).

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Task = { kind: 'product'; product?: Product } | { kind: 'link'; product: Product } | { kind: 'quote'; product: Product };
type Saved = Workshop['quotes'][number];
export type CreateOrder = (quote: Saved) => void;

/** La respuesta de «guardar cotización» trae id y fecha; el pedido se crea con esa cotización. */
function savedQuote(result: Quote & { id?: string; created_at?: string }): Saved | null {
    const { id, created_at, ...snapshot } = result;
    return id && created_at ? { id, created_at, snapshot } : null;
}

export function ProductCover({ product, size = 'md' }: { product: Pick<Product, 'id' | 'name' | 'pictured'>; size?: 'md' | 'lg' }) {
    const src = useItemPhoto('products', product.id, product.pictured);
    const box = size === 'lg' ? 'h-[74px] w-[74px]' : 'h-14 w-14';
    // eslint-disable-next-line @next/next/no-img-element
    return src ? <img src={src} alt="" className={`${box} shrink-0 rounded-2xl object-cover`} /> : <ItemInitial name={product.name} prepared size={size === 'lg' ? 'lg' : 'md'} />;
}

/** Tarjeta del tablero: productos y cotizaciones guardadas. */
export type SalesView = null | 'products' | 'quotes';
export function SalesCard({ data, refresh, openOrder, createOrder, open, setOpen }: Props & {
    openOrder: (order: Order) => void; createOrder: CreateOrder; open: SalesView; setOpen: (view: SalesView) => void;
}) {
    const products = useMemo(() => latest(data.products), [data.products]);
    const tiles = [
        { key: 'products' as const, label: 'Productos', count: products.length, detail: products.length ? products[0].name + (products.length > 1 ? ` y ${products.length - 1} más` : '') : 'Porción o caja completa', color: 'bg-[#2F5FA8]' },
        { key: 'quotes' as const, label: 'Cotizaciones', count: data.quotes.length, detail: data.quotes.length ? `Última · ${data.quotes[0].snapshot.quantity} × ${data.quotes[0].snapshot.product.name}` : 'Calcula precio y ganancia', color: 'bg-[#B8892B]' },
    ];
    return (
        <Card>
            <Eyebrow>Productos y cotizaciones</Eyebrow>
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
            {open === 'products' && <ProductsSheet data={data} refresh={refresh} close={() => setOpen(null)} saved={() => setOpen('quotes')} />}
            {open === 'quotes' && <QuotesSheet data={data} close={() => setOpen(null)} products={() => setOpen('products')} openOrder={(o) => { setOpen(null); openOrder(o); }} createOrder={(q) => { setOpen(null); createOrder(q); }} />}
        </Card>
    );
}

function ProductsSheet({ data, refresh, close, saved }: Props & { close: () => void; saved: () => void }) {
    const [task, setTask] = useState<Task | null>(null);
    const [history, showHistory] = useState(false);
    const [query, setQuery] = useState('');
    const products = useMemo(() => latest(data.products), [data.products]);
    const recipes = useMemo(() => latest(data.recipes), [data.recipes]);
    const estimates = useMemo(() => new Map(data.priceReview?.map((line) => [line.id, line])), [data.priceReview]);

    if (task?.kind === 'product') return <ProductForm data={data} refresh={refresh} product={task.product} done={() => setTask(null)} />;
    if (task?.kind === 'link') return <LinkForm data={data} refresh={refresh} product={task.product} done={() => setTask(null)} />;
    if (task?.kind === 'quote') return <QuoteForm data={data} refresh={refresh} product={task.product} back={() => setTask(null)} saved={() => { setTask(null); saved(); }} />;

    const items = history ? [...data.products].sort((a, b) => a.name.localeCompare(b.name) || b.revision - a.revision) : products;
    const q = normalize(query.trim());
    const shown = items.filter((p) => !q || normalize(`${p.name} ${recipeName(data.recipes, p.recipe)}`).includes(q));
    return (
        <Sheet title="Productos" onClose={close}>
            <div className="space-y-4">
                <ActionButton label="Nuevo producto" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={() => setTask({ kind: 'product' })} className="w-full" />
                {!products.length && <p className="text-[15px] text-[#4B5A50]">Un producto puede ser una porción o una caja completa. Vincula una receta para cotizarlo.</p>}
                {data.products.length > products.length && <ActionButton label={history ? 'Ocultar versiones anteriores' : 'Ver versiones anteriores'} variant="text" tone="muted" onClick={() => showHistory(!history)} className="w-full" />}
                {items.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar producto o receta" />}
                {!!q && !shown.length && <p className="text-[15px] text-[#4B5A50]">Ningún producto coincide con la búsqueda.</p>}
                <ul className="space-y-3">
                    {shown.map((p) => {
                        const current = products.includes(p);
                        const estimate = estimates.get(p.id);
                        return (
                            <li key={p.id} className="space-y-3 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
                                <Eyebrow>Versión {p.revision} · {current ? 'Actual' : 'Anterior'}</Eyebrow>
                                <div className="flex items-center gap-3">
                                    <ProductCover product={p} />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-display text-lg font-extrabold text-[#13251A]">{p.name}</p>
                                        <p className="text-sm text-[#4B5A50]">{recipeName(data.recipes, p.recipe)} · {portions(p.portions)}</p>
                                    </div>
                                    <p className="shrink-0 font-display text-xl font-extrabold tabular-nums text-[#13251A]">{money(p.price)}</p>
                                </div>
                                {estimate && estimate.cost > estimate.original && (
                                    <div className="rounded-2xl bg-[#FDF5F3] px-4 py-3">
                                        <p className="text-[15px] font-bold text-[#13251A]">Subió el costo de reposición</p>
                                        <p className="text-sm text-[#4B5A50]">
                                            Con los últimos precios, producir {estimate.quantity} {estimate.quantity === 1 ? 'unidad' : 'unidades'} costaría {money(estimate.cost - estimate.original)} más.{' '}
                                            {estimate.quantity * p.price - estimate.cost < 0 ? 'Pérdida' : 'Ganancia'} estimada por unidad · {money(Math.abs(estimate.quantity * p.price - estimate.cost) / estimate.quantity)}
                                        </p>
                                    </div>
                                )}
                                {p.recipe && !recipes.some((r) => r.id === p.recipe) && <p className="text-sm text-[#4B5A50]">Hay una receta más reciente. Este producto sigue usando la versión indicada.</p>}
                                <div className="flex flex-wrap gap-2 [&>*]:min-w-[9rem] [&>*]:flex-1 [&>button]:whitespace-nowrap">
                                    {p.recipe
                                        ? <ActionButton label="Cotizar" icon={<Calculator className="h-5 w-5" aria-hidden="true" />} onClick={() => setTask({ kind: 'quote', product: p })} />
                                        : current && recipes.length ? <ActionButton label="Vincular receta" variant="text" onClick={() => setTask({ kind: 'link', product: p })} className="rounded-2xl bg-[#F6F5F0]" />
                                            : current ? <p className="self-center text-sm text-[#4B5A50]">Crea una receta en Insumos y recetas para cotizarlo.</p> : null}
                                    {current && <ActionButton label="Editar producto" variant="text" onClick={() => setTask({ kind: 'product', product: p })} className="rounded-2xl bg-[#F6F5F0]" />}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </Sheet>
    );
}

function useFields<T extends Record<string, string>>(start: T) {
    const [fields, setFields] = useState(start);
    const [issue, setIssue] = useState<FieldIssue>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    function update(key: keyof T, value: string) {
        if (issue?.key === key) setIssue(undefined);
        setFields((f) => ({ ...f, [key]: value }));
        setError('');
    }
    function failed(e: unknown, prefix: string) {
        const field = e instanceof FieldIssue ? box.current?.querySelector<HTMLElement>(`#${prefix}-${e.key}`) : null;
        if (e instanceof FieldIssue && field) {
            setIssue(e);
            requestAnimationFrame(() => field.focus());
        } else setError((e as Error).message);
    }
    const warn = (key: string) => (issue?.key === key ? issue.message : undefined);
    return { fields, start, update, warn, error, setError, busy, setBusy, box, failed };
}

/** Producto nuevo o versión siguiente. `perServing` crea el producto de una porción de una receta, desde la cotización de la simulación. */
export function ProductForm({ data, refresh, product, recipe, perServing, done, created }: Props & {
    product?: Product; recipe?: string; perServing?: { name: string; list: number }; done: () => void; created?: (p: Product) => void;
}) {
    const f = useFields({
        name: product?.name ?? perServing?.name ?? '',
        recipe: product?.recipe ?? recipe ?? '',
        portions: String(product?.portions ?? 1),
        packaging: ((product?.packaging ?? 0) / 100).toFixed(2),
        price: product ? (product.price / 100).toFixed(2) : perServing ? (perServing.list / 100).toFixed(2) : '',
    });
    const [photo, setPhoto] = useState<string>();
    const [removePhoto, setRemove] = useState(false);
    const stored = useItemPhoto('products', product?.id, product?.pictured && !removePhoto);
    const choices = useMemo(() => recipeChoices(data.recipes, f.fields.recipe), [data.recipes, f.fields.recipe]);

    async function stop() {
        if ((f.fields !== f.start || photo || removePhoto) && !(await somaConfirm({ title: '¿Descartar los cambios?', message: 'Si sales ahora se perderá lo que has escrito.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', danger: true }))) return;
        done();
    }
    async function choose(file: File | undefined) {
        if (!file) return;
        try {
            f.setError('');
            setPhoto(await proofBase64(file, 'Elige una foto del producto.'));
        } catch (e) {
            f.setError((e as Error).message);
        }
    }
    async function submit() {
        if (f.busy) return;
        f.setError('');
        try {
            const body = {
                previous: product?.id,
                removePhoto,
                name: requiredText('name', f.fields.name),
                icon: product?.icon ?? undefined,
                recipe: f.fields.recipe || undefined,
                portions: readAmount('portions', f.fields.portions, false, 1, 10000),
                packaging: readAmount('packaging', f.fields.packaging, true, 0),
                price: readAmount('price', f.fields.price, true, 1),
                photo,
            };
            f.setBusy(true);
            const saved = await saveProduct(body);
            await refresh();
            created?.({ ...saved, name: body.name, price: body.price, portions: body.portions, packaging: body.packaging, icon: body.icon, recipe: body.recipe ?? null, pictured: !!photo });
            done();
        } catch (e) {
            f.failed(e, 'product');
        } finally {
            f.setBusy(false);
        }
    }
    const money2 = (key: 'packaging' | 'price', label: string) => (
        <BrandField label={label} htmlFor={`product-${key}`} error={f.warn(key)}>
            <MoneyInput id={`product-${key}`} placeholder="0.00" maxLength={12} invalid={!!f.warn(key)} value={f.fields[key]} onChange={(e) => f.update(key, e.target.value)} />
        </BrandField>
    );
    const cover = photo || stored
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={photo ? `data:image/jpeg;base64,${photo}` : stored!} alt="Foto del producto" className="h-[74px] w-[74px] shrink-0 rounded-2xl object-cover" />
        : <ItemInitial name={f.fields.name || 'P'} prepared size="lg" />;
    return (
        <Sheet title={product ? 'Editar producto' : 'Nuevo producto'} onClose={() => void stop()}>
            <div ref={f.box} className="space-y-4">
                {product && <InlineNotice>Vas a crear la versión {product.revision + 1}. Las cotizaciones anteriores conservarán su precio y receta.</InlineNotice>}
                <div className="flex items-start gap-3">
                    {cover}
                    <div className="min-w-0 flex-1">
                        <BrandField label="Nombre del producto" htmlFor="product-name" error={f.warn('name')}>
                            <input id="product-name" className={fieldClass} maxLength={90} value={f.fields.name} aria-invalid={!!f.warn('name') || undefined} onChange={(e) => f.update('name', e.target.value)} />
                        </BrandField>
                    </div>
                </div>
                {product?.pictured && !photo && <p className="text-sm text-[#4B5A50]">{removePhoto ? 'La nueva versión quedará sin foto.' : 'Se conservará la foto actual.'}</p>}
                <div className="flex flex-wrap gap-2 [&>*]:min-w-[10rem] [&>*]:flex-1">
                    <label className="press flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#F6F5F0] px-4 text-[15px] font-bold text-[#1E4D2B] focus-within:ring-2 focus-within:ring-[#1E4D2B]">
                        <Camera className="h-5 w-5" aria-hidden="true" />
                        {photo || product?.pictured ? 'Cambiar foto' : 'Agregar foto'}
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                    {photo ? <ActionButton label="Descartar foto nueva" variant="text" tone="muted" onClick={() => setPhoto(undefined)} />
                        : product?.pictured && <ActionButton label={removePhoto ? 'Conservar foto' : 'Quitar foto'} variant="text" tone="muted" onClick={() => setRemove(!removePhoto)} />}
                </div>
                {perServing ? (
                    <InlineNotice>Se vinculará a {perServing.name}. Cada producto equivale a una porción. El descuento solo se aplica a la cotización.</InlineNotice>
                ) : (
                    <BrandField label="Receta" htmlFor="product-recipe">
                        <select id="product-recipe" className={fieldClass} value={f.fields.recipe} onChange={(e) => f.update('recipe', e.target.value)}>
                            <option value="">{product?.recipe ? 'Dejar sin receta' : 'Vincular después'}</option>
                            {choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                        </select>
                    </BrandField>
                )}
                {!perServing && (
                    <BrandField label="Porciones por producto" htmlFor="product-portions" error={f.warn('portions')}>
                        <input id="product-portions" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={5} value={f.fields.portions} aria-invalid={!!f.warn('portions') || undefined} onChange={(e) => f.update('portions', e.target.value)} />
                    </BrandField>
                )}
                {money2('packaging', 'Empaque por producto')}
                {money2('price', perServing ? 'Precio de catálogo' : 'Precio de venta')}
                {f.error && <InlineNotice error>{f.error}</InlineNotice>}
                <ActionButton label={perServing ? 'Guardar producto y revisar cotización' : product ? `Guardar versión ${product.revision + 1}` : 'Guardar'} busy={f.busy} onClick={submit} className="w-full" />
                <ActionButton label="Volver" variant="text" tone="muted" disabled={f.busy} onClick={() => void stop()} className="w-full" />
            </div>
        </Sheet>
    );
}

export function LinkForm({ data, refresh, product, done }: Props & { product: Product; done: () => void }) {
    const [recipe, setRecipe] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const choices = useMemo(() => recipeChoices(data.recipes, recipe), [data.recipes, recipe]);
    async function submit() {
        setBusy(true);
        setError('');
        try {
            if (!recipe) throw new Error('Elige una receta.');
            await linkRecipe(product.id, recipe);
            await refresh();
            done();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <Sheet title="Vincular receta" onClose={done}>
            <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-2xl bg-[#F6F5F0] px-4 py-3">
                    <ProductCover product={product} />
                    <p className="text-[15px] text-[#13251A]"><span className="font-bold">{product.name}</span><br /><span className="text-[#4B5A50]">{portions(product.portions)} · {money(product.price)}</span></p>
                </div>
                <BrandField label="Receta" htmlFor="link-recipe">
                    <select id="link-recipe" className={fieldClass} value={recipe} onChange={(e) => { setRecipe(e.target.value); setError(''); }}>
                        <option value="">Elige una receta</option>
                        {choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                </BrandField>
                {error && <InlineNotice error>{error}</InlineNotice>}
                <ActionButton label="Guardar" busy={busy} disabled={!recipe} onClick={submit} className="w-full" />
                <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={done} className="w-full" />
            </div>
        </Sheet>
    );
}

/** Cotizar un producto. Con `continueOrder` es el primer paso de un pedido nuevo (el «forOrder» de la app). */
export function QuoteForm({ data, refresh, product, back, saved, continueOrder, backLabel }: Props & { product: Product; back: () => void; saved?: () => void; continueOrder?: CreateOrder; backLabel?: string }) {
    const source = data.recipes.find((r) => r.id === product.recipe);
    const current = useMemo(() => currentIds(data.offers), [data.offers]);
    const f = useFields({ quantity: '1', price: (product.price / 100).toFixed(2), goal: '30', available: '' });
    const [offers, setOffers] = useState(source?.ingredients.map((i) => i.id) ?? []);
    const [preview, setPreview] = useState<Quote>();

    function change(key: 'quantity' | 'price' | 'goal' | 'available', value: string) {
        f.update(key, value);
        setPreview(undefined);
    }
    async function submit() {
        if (f.busy) return;
        f.setError('');
        try {
            const body = {
                product: product.id,
                offers,
                quantity: readAmount('quantity', f.fields.quantity, false, 1, 10000),
                price: readAmount('price', f.fields.price, true, 1),
                goal: readAmount('goal', f.fields.goal, false, 0, 99),
            };
            if (f.fields.available) readAmount('available', f.fields.available);
            f.setBusy(true);
            const result = await requestQuote(body, !!preview);
            if (!preview) {
                setPreview(result);
                return;
            }
            const stored = savedQuote(result);
            if (continueOrder && stored) {
                continueOrder(stored);
                void refresh();
                return;
            }
            await refresh();
            toast.success('Cotización guardada');
            saved?.();
        } catch (e) {
            f.failed(e, 'quote');
        } finally {
            f.setBusy(false);
        }
    }
    const input = (key: 'quantity' | 'goal' | 'available', label: string) => (
        <BrandField label={label} htmlFor={`quote-${key}`} error={f.warn(key)}>
            <input id={`quote-${key}`} className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={6} value={f.fields[key]} aria-invalid={!!f.warn(key) || undefined} onChange={(e) => change(key, e.target.value)} />
        </BrandField>
    );
    const available = f.fields.available;
    return (
        <Sheet title={continueOrder ? (preview ? 'Revisar cotización' : 'Cotizar pedido') : 'Cotizar'} onClose={back}>
            <div ref={f.box} className="space-y-4">
                <div className="flex items-center gap-3">
                    <ProductCover product={product} />
                    <div>
                        <p className="text-[15px] font-bold text-[#13251A]">{product.name}</p>
                        <p className="text-[15px] text-[#4B5A50]">Precio de lista · {money(product.price)}</p>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {input('quantity', 'Cantidad de productos')}
                    <BrandField label="Precio por producto" htmlFor="quote-price" error={f.warn('price')}>
                        <MoneyInput id="quote-price" placeholder="0.00" maxLength={12} invalid={!!f.warn('price')} value={f.fields.price} onChange={(e) => change('price', e.target.value)} />
                    </BrandField>
                    {input('goal', 'Margen objetivo (%)')}
                    {input('available', 'Minutos disponibles (opcional)')}
                </div>
                {source?.ingredients.map((line, i) => {
                    const options = data.offers.filter((o) => (o.id === line.id || current.has(o.id)) && o.unit === line.unit && o.name.toLowerCase() === line.name.toLowerCase());
                    return (
                        <BrandField key={i} label={`${line.name} · ${line.quantity} ${line.unit} por tanda`} htmlFor={`quote-offer-${i}`}>
                            <select id={`quote-offer-${i}`} className={fieldClass} value={offers[i]} disabled={options.length < 2}
                                onChange={(e) => { setOffers(offers.map((x, j) => (i === j ? e.target.value : x))); setPreview(undefined); }}>
                                {options.map((o) => <option key={o.id} value={o.id}>{(current.has(o.id) ? '' : 'Precio de la receta · ') + offerLabel(o)}</option>)}
                            </select>
                        </BrandField>
                    );
                })}
                {preview && (
                    <>
                        <QuoteResult q={preview} />
                        {!!available && (
                            <p className={`text-[15px] font-bold ${preview.minutes > Number(available) ? 'text-[#B42318]' : 'text-[#13251A]'}`}>
                                {preview.minutes > Number(available) ? `Faltan ${preview.minutes - Number(available)} min para completar el pedido.` : 'La preparación cabe en el tiempo disponible.'}
                            </p>
                        )}
                        {preview.suggested > 0 && preview.suggested !== preview.price && preview.suggested <= 10000000 && (
                            <ActionButton label={`Probar ${money(preview.suggested)}`} variant="text" onClick={() => change('price', (preview.suggested / 100).toFixed(2))} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        )}
                    </>
                )}
                {f.error && <InlineNotice error>{f.error}</InlineNotice>}
                {continueOrder && preview && <p className="text-sm text-[#4B5A50]">Se guardará la cotización. Confirmarás el pedido después de elegir cliente y entrega.</p>}
                <ActionButton label={preview ? (continueOrder ? 'Guardar y elegir cliente' : 'Guardar cotización') : 'Calcular'} busy={f.busy} onClick={submit} className="w-full" />
                <ActionButton label={backLabel ?? (continueOrder ? 'Volver' : 'Volver a productos')} variant="text" tone="muted" disabled={f.busy} onClick={back} className="w-full" />
            </div>
        </Sheet>
    );
}

// Total de la preparación (todas las tandas). Con `rounded` el retiro se redondea igual que el
// inventario (grossAmount); las cotizaciones anteriores conservan el cálculo exacto.
function Breakdown({ r, batches, rounded }: { r: Recipe; batches: number; rounded?: boolean }) {
    return (
        <div className="space-y-2">
            <Eyebrow>{r.name} · v{r.revision ?? 1} · Total de esta preparación</Eyebrow>
            {r.ingredients.map((o, i) => {
                const gross = rounded ? grossAmount(o.quantity, o.unit, o.waste, batches) : (o.quantity * batches * 100) / (100 - (o.waste ?? 0));
                return (
                    <p key={i} className="text-[15px] text-[#13251A]">
                        {o.name} · {o.supplier} · <span className="font-bold tabular-nums">{money((o.cents * gross) / o.size)}</span>
                        <br />
                        <span className="text-[#4B5A50]">{o.waste ? `${Number(gross.toFixed(2))} ${o.unit} con ${o.waste} % de merma para obtener ` : ''}{o.quantity * batches} {o.unit}</span>
                    </p>
                );
            })}
            {!!r.steps && <p className="whitespace-pre-line text-[15px] text-[#4B5A50]">{r.steps}</p>}
            <p className="text-[15px] text-[#13251A]">Trabajo {money((r.hourly * r.active * batches) / 60)} · Otros {money(r.extras * batches)}</p>
        </div>
    );
}

/** Desglose de una cotización (mobile/src/business/Result.tsx): precio, tandas y compras. */
export function QuoteResult({ q }: { q: Quote }) {
    const r = q.recipe;
    const [tab, setTab] = useState<'summary' | 'work' | 'buy'>('summary');
    const { bars, netPerUnit } = priceComparison(q);
    const active = r.active * q.batches + (q.preparations ?? []).reduce((sum, p) => sum + p.batches * p.recipe.active, 0);
    const colors = ['bg-[#4B5A50]', 'bg-[#1E4D2B]', 'bg-[#C9A24A]'];
    return (
        <div className="space-y-4">
            <FinancialSummary sale={q.sale} cost={q.cost} goal={q.goal} packaging={q.product.packaging * q.quantity} />
            {!q.roundedUsage && [r, ...(q.preparations ?? []).map((p) => p.recipe)].some((recipe) => recipe.ingredients.some((item) => item.waste)) && (
                <p className="text-sm text-[#4B5A50]">Esta cotización conserva el costo anterior. La lista de compras usa el redondeo actual. Vuelve a cotizar para revisar el margen antes de vender.</p>
            )}
            {!!q.simulation?.discount && <AmountRow label={`Lista por porción · ${q.simulation.discount} % de descuento`} value={money(q.simulation.list)} />}
            <Segmented label="Desglose de la cotización" value={tab} onChange={setTab} options={[{ value: 'summary', label: 'Precio' }, { value: 'work', label: 'Tandas' }, { value: 'buy', label: 'Compras' }]} />
            {tab === 'summary' && (
                <>
                    <Eyebrow>Comparación por unidad</Eyebrow>
                    {bars.map(({ label, value, width }, index) => (
                        <div key={label} className="space-y-1.5">
                            <AmountRow label={label} value={money(value)} />
                            <div className="h-2 rounded-full bg-[#E4E1D6]" aria-hidden="true"><div className={`h-2 rounded-full ${colors[index]}`} style={{ width: `${width}%` }} /></div>
                        </div>
                    ))}
                    <p className="text-[15px] font-bold text-[#13251A]">
                        {netPerUnit === 0 ? 'El precio cubre justo el costo.' : `${netPerUnit < 0 ? 'Pérdida' : 'Ganancia'} media por unidad · ${Math.abs(netPerUnit) < 0.5 ? 'menos de $0.01' : money(Math.abs(netPerUnit))}`}
                    </p>
                    {q.suggested > q.price && <p className="text-[15px] text-[#4B5A50]">{q.goal ? 'Para alcanzar tu margen' : 'Para cubrir el costo'}, sube {money(q.suggested - q.price)} por unidad.</p>}
                    <p className="text-[15px] font-bold text-[#13251A]">{q.minutes} min en serie · {active} min de trabajo y {q.minutes - active} min de espera</p>
                    <p className="text-[15px] text-[#4B5A50]">{q.spare === 1 ? 'Sobra una porción. ' : q.spare ? `Sobran ${q.spare} porciones. ` : 'Se vende toda la producción final. '}Solo se empaca lo vendido.</p>
                </>
            )}
            {tab === 'buy' && q.shopping && (
                <>
                    <Eyebrow>Compra de insumos desde cero</Eyebrow>
                    <p className="font-display text-2xl font-extrabold tabular-nums text-[#13251A]">{money(q.shopping.total)}</p>
                    <p className="text-[15px] text-[#4B5A50]">Si no tienes existencias, compra paquetes completos. El costo de producción solo incluye lo consumido.</p>
                    <ul className="divide-y divide-[#E4E1D6]">
                        {q.shopping.items.map((item) => (
                            <li key={item.id} className="py-2.5">
                                <AmountRow label={item.name} value={money(item.cost)} />
                                <p className="text-sm text-[#4B5A50]">{item.supplier} · {item.packs} × {item.size} {item.unit}</p>
                                <p className="text-sm text-[#4B5A50]">Uso previsto con merma · {item.gross} {item.unit}</p>
                            </li>
                        ))}
                    </ul>
                    <p className="text-sm text-[#4B5A50]">Sin empaque, trabajo ni otros gastos. Precios de la cotización.</p>
                </>
            )}
            {tab === 'buy' && !q.shopping && <p className="text-[15px] text-[#4B5A50]">Esta cotización no guardó la lista de compras.</p>}
            {tab === 'work' && (
                <>
                    <Eyebrow>Orden de preparación · {q.minutes} min</Eyebrow>
                    {q.preparations?.map((part) => (
                        <div key={part.recipe.id} className="space-y-2 border-b border-[#E4E1D6] pb-3">
                            <p className="text-[15px] font-bold text-[#13251A]">{part.recipe.name} · {part.batches} {part.batches === 1 ? 'tanda' : 'tandas'} · {part.minutes} min</p>
                            <p className="text-[15px] text-[#4B5A50]">Se necesitan {portions(part.required)}.{part.spare ? ` Excedente de ${portions(part.spare)}.` : ''}</p>
                            <Breakdown r={part.recipe} batches={part.batches} rounded={q.roundedUsage} />
                        </div>
                    ))}
                    <p className="text-[15px] font-bold text-[#13251A]">{r.name} · {q.batches} {q.batches === 1 ? 'tanda' : 'tandas'} · {q.batches * (r.active + r.waiting)} min</p>
                    <Breakdown r={r} batches={q.batches} rounded={q.roundedUsage} />
                    <p className="text-sm text-[#4B5A50]">Empaque por producto {money(q.product.packaging)}. Los componentes se muestran redondeados.</p>
                </>
            )}
        </div>
    );
}

function QuotesSheet({ data, close, products, openOrder, createOrder }: { data: Workshop; close: () => void; products: () => void; openOrder: (order: Order) => void; createOrder: CreateOrder }) {
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState<Saved | null>(null);
    if (open) {
        const q = open.snapshot;
        return (
            <Sheet title={`${q.quantity} × ${q.product.name}`} onClose={() => setOpen(null)}>
                <div className="space-y-4">
                    <p className="-mt-2 text-sm text-[#4B5A50]">{new Date(open.created_at).toLocaleDateString('es-EC')} · {money(q.price)} por producto · Producto v{q.product.revision ?? 1}</p>
                    <QuoteResult q={q} />
                    <ActionButton label="Volver a cotizaciones" variant="text" tone="muted" onClick={() => setOpen(null)} className="w-full" />
                </div>
            </Sheet>
        );
    }
    const qn = normalize(query.trim());
    const shown = data.quotes.filter((x) => !qn || normalize(x.snapshot.product.name).includes(qn));
    return (
        <Sheet title="Cotizaciones" onClose={close}>
            <div className="space-y-4">
                <ActionButton label="Elegir producto para cotizar" onClick={products} className="w-full" />
                <p className="text-sm text-[#4B5A50]">{data.quotes.length ? 'Últimas 50 cotizaciones. Los costos se conservan al cambiar de proveedor.' : 'Elige un producto con receta y guarda el cálculo para convertirlo en pedido.'}</p>
                {data.quotes.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar producto cotizado" />}
                <ul className="space-y-3">
                    {shown.map((saved) => {
                        const { id, snapshot: q, created_at } = saved;
                        const order = data.orders.find((o) => o.quote === id);
                        return (
                            <li key={id} className="space-y-3 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
                                <Eyebrow>{new Date(created_at).toLocaleDateString('es-EC')} · Producto v{q.product.revision ?? 1}</Eyebrow>
                                <div className="flex items-center gap-3">
                                    <ProductCover product={q.product} />
                                    <p className="font-display text-lg font-extrabold text-[#13251A]">{q.quantity} × {q.product.name}</p>
                                </div>
                                <div className="space-y-1.5 border-t border-[#E4E1D6] pt-3">
                                    <AmountRow label="Venta" value={money(q.sale)} />
                                    <AmountRow label="Costo" value={money(q.cost)} />
                                    <div className="flex flex-wrap justify-between gap-x-3 text-[15px]">
                                        <span className="text-[#4B5A50]">{q.profit < 0 ? 'Pérdida prevista' : 'Ganancia prevista'}</span>
                                        <span className={`font-bold tabular-nums ${q.profit < 0 ? 'text-[#B42318]' : 'text-[#1E4D2B]'}`}>{money(Math.abs(q.profit))}</span>
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-2 [&>*]:min-w-[9rem] [&>*]:flex-1">
                                    <ActionButton label="Ver desglose" variant="text" onClick={() => setOpen(saved)} className="rounded-2xl bg-[#F6F5F0]" />
                                    <ActionButton label={order ? 'Ver pedido' : 'Crear pedido'} onClick={() => (order ? openOrder(order) : createOrder(saved))} />
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </Sheet>
    );
}

/** Cotización desde el simulador de una receta (mobile/src/business/SimulationQuote.tsx). */
export function SimulationQuote({ recipe, plan, data, refresh, close, createOrder }: Props & { recipe: Recipe; plan: SalePlan; close: () => void; createOrder: CreateOrder }) {
    const [extra, setExtra] = useState<Product[]>([]);
    const all = useMemo(() => [...extra.filter((p) => !data.products.some((x) => x.id === p.id)), ...data.products], [extra, data.products]);
    const options = useMemo(() => presentations(all, recipe.id, plan), [all, recipe.id, plan]);
    const compatible = options.filter((o) => !o.reason);
    const [id, select] = useState(compatible.length === 1 ? compatible[0].product.id : '');
    const product = compatible.find((o) => o.product.id === id)?.product;
    const [creating, create] = useState(false);
    const [busy, wait] = useState(false);
    const [error, fail] = useState('');
    const [attempt, retry] = useState(0);
    const [adjusted, adjust] = useState<SalePlan>();
    const [preview, setPreview] = useState<Quote>();
    const terms = adjusted ?? plan;
    const q = preview?.product.id === product?.id ? preview : undefined;
    const suggested = q && withPackaging(plan, q.cost, q.product.portions);

    function choose(key: string) {
        if (key !== id) {
            select(key);
            adjust(undefined);
            fail('');
            setPreview(undefined);
        }
    }
    useEffect(() => {
        if (!product || q || creating) return;
        let live = true;
        requestQuote(quoteRequest(recipe, product, terms), false)
            .then((value) => { if (live) setPreview(value); })
            .catch((e) => { if (live) fail(e instanceof Error ? e.message : 'No se pudo revisar el precio.'); });
        return () => { live = false; };
    }, [recipe, product, terms, q, attempt, creating]);
    async function updatePrice(value?: SalePlan) {
        if (!product || busy) return;
        wait(true);
        fail('');
        try {
            setPreview(await requestQuote(quoteRequest(recipe, product, value ?? plan), false));
            adjust(value);
        } catch (e) {
            fail(e instanceof Error ? e.message : 'No se pudo revisar el precio.');
        } finally {
            wait(false);
        }
    }
    async function save(order: boolean) {
        if (!product || !q || busy) return;
        wait(true);
        fail('');
        try {
            const stored = savedQuote(await requestQuote(quoteRequest(recipe, product, terms), true));
            if (order && stored) {
                createOrder(stored);
                void refresh();
                return;
            }
            await refresh();
            toast.success('Cotización guardada', { description: 'Está en Productos y cotizaciones.' });
            close();
        } catch (e) {
            fail(e instanceof Error ? e.message : 'No se pudo guardar la cotización.');
            wait(false);
        }
    }
    if (creating) {
        return <ProductForm data={data} refresh={refresh} recipe={recipe.id} perServing={{ name: recipe.name, list: plan.list }} done={() => create(false)}
            created={(p) => { setExtra((e) => [p, ...e]); select(p.id); adjust(undefined); setPreview(undefined); }} />;
    }
    return (
        <Sheet title="Revisar cotización" onClose={close}>
            <div className="space-y-4">
                <div className="flex items-center gap-3">
                    {product ? <ProductCover product={product} size="lg" /> : <ItemInitial name={recipe.name} prepared size="lg" />}
                    <div className="min-w-0">
                        <p className="font-display text-lg font-extrabold text-[#13251A]">{product?.name ?? recipe.name}</p>
                        <p className="text-[15px] text-[#13251A]">{portions(plan.count)} a {money(terms.unit)} cada una</p>
                        <p className="text-sm text-[#4B5A50]">{plan.discount ? `${money(terms.list)} de lista · ${plan.discount} % de descuento` : 'Sin descuento'} · Receta v{recipe.revision}</p>
                    </div>
                </div>
                {compatible.length > 1 ? (
                    <BrandField label="Presentación" htmlFor="sim-product">
                        <select id="sim-product" className={fieldClass} value={id} onChange={(e) => choose(e.target.value)}>
                            <option value="">Elige cómo se vende</option>
                            {compatible.map(({ product: p, quantity }) => <option key={p.id} value={p.id}>{quantity} × {p.name} · {portions(p.portions)} c/u</option>)}
                        </select>
                    </BrandField>
                ) : !compatible.length ? (
                    <p className="text-[15px] text-[#4B5A50]">{options.length ? 'Ninguna presentación admite esta venta exacta.' : 'Esta versión todavía no tiene un producto vinculado.'}</p>
                ) : product && product.portions > 1 ? (
                    <p className="text-[15px] text-[#13251A]">{plan.count / product.portions} productos de {portions(product.portions)}</p>
                ) : null}
                {options.filter((o) => o.reason).map(({ product: p, reason }) => <p key={p.id} className="text-sm text-[#4B5A50]">{p.name} · {reason}</p>)}
                {!compatible.some((o) => o.product.portions === 1) && <ActionButton label="Crear producto por porción" variant="text" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={() => create(true)} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                {product && !q && !error && <p role="status" className="flex items-center gap-2 text-[15px] text-[#4B5A50]"><Loader2 className="h-5 w-5 animate-spin text-[#1E4D2B]" aria-hidden="true" />Verificando costos…</p>}
                {q && (
                    <>
                        <FinancialSummary sale={q.sale} cost={q.cost} goal={q.goal} packaging={q.product.packaging * q.quantity} />
                        {q.price < q.suggested && (
                            <div className="space-y-1">
                                <AmountRow label={q.goal ? `Cobro para lograr el ${q.goal} %` : 'Cobro para cubrir costos'} value={money(q.suggested) + (q.product.portions > 1 ? ' por producto' : ' por porción')} />
                                {suggested && <ActionButton label={`Probar precio de lista de ${money(suggested.list)}`} variant="text" disabled={busy} onClick={() => updatePrice(suggested)} className="w-full" />}
                            </div>
                        )}
                        {adjusted && <ActionButton label={`Volver a ${money(plan.list)} por porción`} variant="text" tone="muted" disabled={busy} icon={<Undo2 className="h-5 w-5" aria-hidden="true" />} onClick={() => updatePrice()} className="w-full" />}
                    </>
                )}
                {error && <InlineNotice error>{error}</InlineNotice>}
                {product && !q && !!error && <ActionButton label="Reintentar" variant="text" onClick={() => { fail(''); retry(attempt + 1); }} className="w-full" />}
                {q && (
                    <>
                        <p className="text-center text-sm text-[#4B5A50]">El precio de catálogo se mantiene. Podrás confirmar el pedido en el siguiente paso.</p>
                        <ActionButton label="Guardar y preparar pedido" busy={busy} onClick={() => save(true)} className="w-full" />
                        <div className="flex flex-wrap gap-2 [&>*]:flex-1 [&>*]:whitespace-nowrap">
                            <ActionButton label="Volver al simulador" variant="text" tone="muted" disabled={busy} onClick={close} />
                            <ActionButton label="Solo guardar" variant="text" disabled={busy} onClick={() => save(false)} />
                        </div>
                    </>
                )}
                {!q && <ActionButton label="Volver al simulador" variant="text" tone="muted" disabled={busy} onClick={close} className="w-full" />}
            </div>
        </Sheet>
    );
}
