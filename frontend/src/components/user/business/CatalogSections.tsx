"use client";

import { useState } from 'react';
import { ActionButton, InlineNotice, fieldClass, textareaClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Eyebrow } from '@/components/user/panel/ui';
import { completeSection, moveEntry, webSettings, type Campaign, type editor, type StoreSection } from '@/lib/business/catalog';
import { money, type Product } from '@/lib/business/model';
import { catalogOffer } from './businessApi';
import { Chips, Field, Ghost, Small } from './CatalogFields';

// Secciones de la portada y promociones de la tienda, como mobile/src/business/SectionEditor.tsx y
// CampaignEditor.tsx: todo vive en el borrador (`profile.sections`, `profile.campaign`) y se publica
// al guardar la página.

const names = { featured: 'Destacados', banner: 'Banner', carousel: 'Carrusel', gallery: 'Galería' };
const hints = {
    featured: 'Elige productos para abrir sus fichas desde la portada.',
    banner: 'Una imagen con un mensaje y un enlace al catálogo.',
    carousel: 'Elige de dos a seis imágenes para deslizar.',
    gallery: 'Elige hasta seis imágenes para verlas en conjunto.',
};

function Order({ index, length, busy, move }: { index: number; length: number; busy: boolean; move: (step: number) => void }) {
    if (length < 2) return null;
    return (
        <div className="flex gap-2 [&>*]:flex-1">
            <Ghost label="Subir" disabled={busy || index === 0} onClick={() => move(-1)} />
            <Ghost label="Bajar" disabled={busy || index === length - 1} onClick={() => move(1)} />
        </div>
    );
}

export function SectionEditor({ blocks, change, ids, products, images, choose, busy }: {
    blocks: StoreSection[]; change: (next: StoreSection[]) => void; ids: string[]; products: Product[];
    images: Record<string, string>; choose: (apply: (id: string) => void) => void; busy: boolean;
}) {
    const [active, select] = useState(-1);
    const [error, report] = useState('');
    const block = blocks[active];
    const edit = (index: number) => { select(index); report(''); };
    const patch = (values: Partial<StoreSection>) => { change(blocks.map((item, i) => (i === active ? { ...item, ...values } : item))); report(''); };
    if (!block) {
        return (
            <>
                <Card>
                    <div className="space-y-3">
                        <Eyebrow>Secciones · {blocks.length} de 6</Eyebrow>
                        <p className="text-[15px] text-[#13251A]">Aparecen en este orden entre la portada y el catálogo. La vista previa muestra las secciones completas.</p>
                        {blocks.length < 6 && (
                            <Field label="Añadir sección">
                                <Chips label="Añadir sección" items={Object.entries(names).map(([key, label]) => ({ key: key as StoreSection['kind'], label }))} disabled={busy}
                                    pick={(kind) => { change([...blocks, { kind, title: kind === 'featured' ? 'Destacados' : '', text: '', refs: [] }]); edit(blocks.length); }} />
                            </Field>
                        )}
                    </div>
                </Card>
                {blocks.map((item, i) => (
                    <Card key={i}>
                        <div className="space-y-2">
                            <Eyebrow>{i + 1} · {names[item.kind]}</Eyebrow>
                            <p className="text-[15px] font-bold text-[#13251A]">{item.title.trim() || hints[item.kind]}</p>
                            <Small>{completeSection(item, ids) ? `${item.refs.length} ${item.kind === 'featured' ? 'productos' : 'imágenes'}` : 'Pendiente de completar'}</Small>
                            <Order index={i} length={blocks.length} busy={busy} move={(step) => change(moveEntry(blocks, i, step))} />
                            <Ghost label="Editar sección" disabled={busy} onClick={() => edit(i)} />
                        </div>
                    </Card>
                ))}
            </>
        );
    }
    const refs = block.refs;
    function insert(id: string) {
        if (refs.includes(id)) return report('Ya elegiste esta imagen.');
        patch({ refs: [...refs, id] });
    }
    const featured = block.kind === 'featured';
    const max = block.kind === 'banner' ? 1 : 6;
    const available = ids.filter((id) => !block.refs.includes(id));
    return (
        <Card>
            <div className="space-y-4">
                <Eyebrow>{active + 1} · {names[block.kind]}</Eyebrow>
                <p className="text-[15px] text-[#13251A]">{hints[block.kind]}</p>
                <Field label="Título" htmlFor="section-title">
                    <input id="section-title" className={fieldClass} maxLength={64} disabled={busy} value={block.title} onChange={(e) => patch({ title: e.target.value })} />
                </Field>
                <Field label="Mensaje opcional" htmlFor="section-text">
                    <textarea id="section-text" className={textareaClass} maxLength={180} disabled={busy} value={block.text} onChange={(e) => patch({ text: e.target.value })} />
                </Field>
                {block.refs.map((id, i) => (
                    <div key={id} className="space-y-2 border-t border-[#E4E1D6] pt-3">
                        {featured
                            ? <p className="text-[15px] font-bold text-[#13251A]">{ids.includes(id) ? products.find((p) => p.id === id)?.name : 'Fuera del catálogo · Quita o sustituye este producto'}</p>
                            // eslint-disable-next-line @next/next/no-img-element
                            : <img src={`data:image/webp;base64,${images[id]}`} alt={`Imagen ${i + 1}`} className="h-[110px] w-full rounded-xl bg-[#F6F5F0] object-contain" />}
                        <Order index={i} length={block.refs.length} busy={busy} move={(step) => patch({ refs: moveEntry(block.refs, i, step) })} />
                        <Ghost label={featured ? 'Quitar producto' : 'Quitar imagen'} disabled={busy} onClick={() => patch({ refs: block.refs.filter((ref) => ref !== id) })} />
                    </div>
                ))}
                {block.refs.length < max && (featured
                    ? available.length
                        ? <Field label="Añadir producto"><Chips label="Añadir producto" disabled={busy} items={available.map((key) => ({ key, label: products.find((p) => p.id === key)?.name ?? 'Producto' }))} pick={insert} /></Field>
                        : !ids.length && <Small>Incluye primero una ficha en Productos.</Small>
                    : <Ghost label="Añadir desde biblioteca" disabled={busy} onClick={() => choose(insert)} />)}
                {!!error && <p aria-live="polite" className="text-sm text-[#B42318]">{error}</p>}
                <Ghost label="Volver a secciones" disabled={busy} onClick={() => edit(-1)} />
                <ActionButton label="Retirar sección" variant="text" tone="danger" disabled={busy} className="w-full"
                    onClick={async () => {
                        if (!(await somaConfirm({ title: 'Retirar sección', message: 'Las imágenes y productos se conservarán. Guarda la página para aplicar el cambio.', confirmText: 'Retirar', cancelText: 'Cancelar', danger: true }))) return;
                        change(blocks.filter((_, i) => i !== active));
                        edit(-1);
                    }} />
            </div>
        </Card>
    );
}

type Result = { name: string; cost: number; price: number; sale: number; minimum: number; valid: boolean };

export function CampaignEditor({ draft, products, ids, change, busy, today }: {
    draft: ReturnType<typeof editor>; products: Product[]; ids: string[]; change: (value?: Campaign) => void; busy: boolean; today: string;
}) {
    const [report, show] = useState<Result[]>([]);
    const [error, setError] = useState('');
    const [checking, wait] = useState(false);
    const c = draft.profile.campaign;
    const disabled = busy || checking;
    function update(value?: Campaign) { show([]); setError(''); change(value); }
    if (!c) {
        return (
            <Card>
                <div className="space-y-3">
                    <Eyebrow>Promociones</Eyebrow>
                    <p className="font-display text-xl font-extrabold text-[#13251A]">Una oferta para tu tienda</p>
                    <p className="text-[15px] text-[#13251A]">Programa un descuento, ofrece un cupón o combina productos. Solo se admite una campaña a la vez.</p>
                    <ActionButton label="Crear promoción" disabled={disabled || !ids.length} className="w-full"
                        onClick={() => update({ kind: 'auto', percent: 10, margin: 20, products: [], code: '', start: today, end: today })} />
                    {!ids.length && <Small>Incluye al menos una ficha en Productos.</Small>}
                </div>
            </Card>
        );
    }
    const patch = (values: Partial<Campaign>) => update({ ...c, ...values });
    async function review() {
        wait(true);
        setError('');
        show([]);
        try {
            const { listings } = webSettings(draft, ids, products);
            show(await catalogOffer<Result[]>({ campaign: c, listings }));
        } catch (e) {
            setError((e as Error).message);
        } finally {
            wait(false);
        }
    }
    return (
        <>
            <Card>
                <div className="space-y-4">
                    <Eyebrow>Promociones · {today > c.end ? 'Finalizada' : today < c.start ? 'Programada' : 'Vigente al guardar'}</Eyebrow>
                    <Chips label="Tipo de promoción" disabled={disabled} items={[{ key: 'auto', label: 'Automática' }, { key: 'coupon', label: 'Cupón' }, { key: 'combo', label: 'Combo' }]} selected={c.kind}
                        pick={(kind) => { if (kind !== c.kind) patch({ kind, code: '' }); }} />
                    <Small>{c.kind === 'coupon' ? 'Comparte el código con tus clientes. No aparece en la tienda.' : c.kind === 'combo' ? 'Se aplica al llevar la misma cantidad de cada producto elegido. Si falta uno, se cobra el precio habitual.' : 'La tienda muestra el precio rebajado durante la vigencia.'}</Small>
                    {c.kind === 'coupon' && (
                        <Field label="Código de 4 a 20 caracteres" htmlFor="campaign-code">
                            <input id="campaign-code" className={`${fieldClass} uppercase`} maxLength={20} autoCapitalize="characters" autoCorrect="off" placeholder="CASA20" disabled={disabled} value={c.code} onChange={(e) => patch({ code: e.target.value.toUpperCase().trim() })} />
                        </Field>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                        {(['percent', 'margin'] as const).map((key) => {
                            const label = key === 'percent' ? 'Descuento · 1 a 90 %' : 'Margen mínimo · 0 a 99 %';
                            return (
                                <Field key={key} label={label} htmlFor={`campaign-${key}`}>
                                    <input id={`campaign-${key}`} className={fieldClass} inputMode="numeric" maxLength={2} disabled={disabled} value={c[key] < 0 ? '' : String(c[key])}
                                        onChange={(e) => patch({ [key]: /^\d+$/.test(e.target.value) ? Number(e.target.value) : -1 })} />
                                </Field>
                            );
                        })}
                    </div>
                    <p className="text-[15px] font-bold text-[#13251A]">Productos incluidos · {c.products.length}</p>
                    <div role="group" aria-label="Productos incluidos" className="flex flex-wrap gap-2">
                        {ids.map((id) => {
                            const on = c.products.includes(id);
                            return (
                                <button key={id} type="button" aria-pressed={on} disabled={disabled} onClick={() => patch({ products: on ? c.products.filter((x) => x !== id) : [...c.products, id] })}
                                    className={`press min-h-11 rounded-2xl border px-3.5 text-[15px] font-bold disabled:opacity-50 ${on ? 'border-[#1E4D2B] bg-[#1E4D2B] text-white' : 'border-[#E4E1D6] bg-white text-[#13251A]'}`}>
                                    {products.find((p) => p.id === id)?.name ?? 'Producto'}
                                </button>
                            );
                        })}
                    </div>
                    {c.products.some((id) => !ids.includes(id)) && <Ghost label="Retirar fichas fuera del catálogo" disabled={disabled} onClick={() => patch({ products: c.products.filter((id) => ids.includes(id)) })} />}
                </div>
            </Card>
            <Card>
                <div className="space-y-3">
                    <Eyebrow>Vigencia · Ecuador continental</Eyebrow>
                    <Small>Cuenta el día en que se solicita el pedido, incluidos el primer y último día de la campaña. La vista previa simula la oferta aunque sea futura.</Small>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Desde" htmlFor="campaign-start">
                            <input id="campaign-start" type="date" className={fieldClass} disabled={disabled} value={c.start} onChange={(e) => { const start = e.target.value || c.start; patch({ start, end: c.end < start ? start : c.end }); }} />
                        </Field>
                        <Field label="Hasta" htmlFor="campaign-end">
                            <input id="campaign-end" type="date" className={fieldClass} disabled={disabled} min={c.start} value={c.end} onChange={(e) => patch({ end: e.target.value || c.end })} />
                        </Field>
                    </div>
                </div>
            </Card>
            <Card>
                <div className="space-y-3">
                    <Eyebrow>Rentabilidad por unidad</Eyebrow>
                    <Small>Para una unidad contamos las tandas completas y el empaque. Usamos el último precio registrado para el mismo proveedor y tamaño de paquete. Revisamos el margen de nuevo al recibir el pedido.</Small>
                    <ActionButton label="Comprobar margen" busy={checking} disabled={busy} onClick={() => void review()} className="w-full" />
                    {error && <InlineNotice error>{error}</InlineNotice>}
                    <div aria-live="polite" className="space-y-3">
                        {report.map((r, i) => (
                            <div key={i} className="space-y-0.5 border-t border-[#E4E1D6] pt-2">
                                <p className={`text-[15px] font-bold ${r.valid ? 'text-[#13251A]' : 'text-[#B42318]'}`}>{r.name} · {r.valid ? 'Cumple' : 'Revisar'}</p>
                                <p className="text-[15px] tabular-nums text-[#13251A]">{money(r.price)} → {money(r.sale)} · Costo {money(r.cost)}</p>
                                <Small>Mínimo {money(r.minimum)} · {r.sale ? `Margen ${(((r.sale - r.cost) * 100) / r.sale).toFixed(1)} %` : 'Precio inválido'}</Small>
                            </div>
                        ))}
                    </div>
                    <ActionButton label="Retirar promoción del borrador" variant="text" tone="danger" disabled={disabled} onClick={() => update()} className="w-full" />
                </div>
            </Card>
        </>
    );
}
