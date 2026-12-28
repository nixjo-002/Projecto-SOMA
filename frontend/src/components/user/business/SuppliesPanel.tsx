"use client";

import { useMemo, useRef, useState } from 'react';
import { ChevronUp, History, Plus, Search } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Segmented, Sheet } from '@/components/user/panel/ui';
import { FieldIssue, readAmount, requiredText } from '@/lib/business/editorFields';
import { money, unitPrice, type Offer, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { changeLabel, comparePrice, offerHistory, type PriceLine } from '@/lib/business/offerHistory';
import { saveOffer } from './businessApi';
import { ItemInitial } from './ItemInitial';

// Insumos, con las reglas de la app (mobile/src/business/OffersPanel.tsx y el formulario de
// precio de Editor.tsx): cada insumo agrupa sus ofertas por proveedor y presentación, la más
// barata por kilo, litro o unidad va primero, y un precio nuevo no borra el anterior: queda en
// el historial y las recetas que lo usaban conservan su versión.

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Form = { prior?: Offer; ingredient?: string; unit?: string; icon?: string | null };

const date = (o: Offer) => new Date(o.created_at).toLocaleDateString('es-EC');
const UNITS = [{ value: 'g', label: 'Gramos' }, { value: 'ml', label: 'Mililitros' }, { value: 'u', label: 'Unidades' }];
const kindOf = (unit: string) => (unit === 'g' ? 'Peso' : unit === 'ml' ? 'Volumen' : 'Unidades');
const per = (unit: string) => (unit === 'g' ? 'kg' : unit === 'ml' ? 'litro' : 'unidad');

export function SearchField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#4B5A50]" aria-hidden="true" />
            <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${fieldClass} pl-11`} />
        </div>
    );
}

/** Solo el formulario de un insumo nuevo (primeros pasos): al guardar o volver se cierra. */
export function OfferSheet({ refresh, close }: Pick<Props, 'refresh'> & { close: () => void }) {
    return (
        <Sheet title="Registrar precio" onClose={close}>
            <OfferForm form={{}} refresh={refresh} done={close} back="Volver al inicio" />
        </Sheet>
    );
}

export function SuppliesSheet({ data, refresh, close }: Props & { close: () => void }) {
    const [form, setForm] = useState<Form | null>(null);
    const [query, setQuery] = useState('');
    const groups = useMemo(() => offerHistory(data.offers), [data.offers]);
    if (form) {
        return (
            <Sheet title={form.prior ? 'Actualizar precio' : 'Registrar precio'} onClose={() => setForm(null)}>
                <OfferForm form={form} refresh={refresh} done={() => setForm(null)} />
            </Sheet>
        );
    }
    const q = normalize(query.trim());
    const shown = groups.filter((g) => !q || normalize(`${g.newest.name} ${g.lines.map((l) => l.current.supplier).join(' ')}`).includes(q));
    return (
        <Sheet title="Insumos" onClose={close}>
            <div className="space-y-4">
                <ActionButton label="Registrar precio" icon={<Plus className="h-5 w-5" aria-hidden="true" />} onClick={() => setForm({})} className="w-full" />
                {!groups.length && <p className="text-[15px] text-[#4B5A50]">Registra un ingrediente y compara ofertas por kilo, litro o unidad.</p>}
                {groups.length > 0 && <SearchField value={query} onChange={setQuery} label="Buscar insumo o proveedor" />}
                {!!q && !shown.length && <p className="text-[15px] text-[#4B5A50]">Ningún insumo coincide con la búsqueda.</p>}
                <ul className="space-y-3">
                    {shown.map(({ key, newest: o, lines }) => (
                        <li key={key} className="rounded-[22px] border border-[#E4E1D6] bg-white p-4">
                            <div className="flex items-center gap-3">
                                <ItemInitial name={o.name} prepared={false} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-display text-lg font-extrabold text-[#13251A]">{o.name}</p>
                                    <p className="text-sm text-[#4B5A50]">{lines.length === 1 ? '1 oferta' : `${lines.length} ofertas`} · {kindOf(o.unit)}</p>
                                </div>
                            </div>
                            <div className="mt-1">
                                {lines.map((line) => (
                                    <PriceRow key={line.current.id} line={line} best={lines.length > 1 && comparePrice(line.current, lines[0].current) === 0}
                                        update={() => setForm({ prior: line.current, ingredient: line.current.name, unit: line.current.unit, icon: line.current.icon })} />
                                ))}
                            </div>
                            <ActionButton label="Otra oferta" variant="text" onClick={() => setForm({ ingredient: o.name, unit: o.unit, icon: o.icon })} className="-mb-2 w-full" />
                        </li>
                    ))}
                </ul>
            </div>
        </Sheet>
    );
}

function PriceRow({ line, best, update }: { line: PriceLine; best: boolean; update: () => void }) {
    const { current: o, previous } = line;
    const [open, toggle] = useState(false);
    const last = previous[0];
    return (
        <div className="mt-3 space-y-1.5 border-t border-[#E4E1D6] pt-3">
            {best && <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#1E4D2B]">Menor precio por {per(o.unit)}</p>}
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[15px] font-bold text-[#13251A]">{o.supplier}</p>
                    <p className="text-sm text-[#4B5A50]">{o.size} {o.unit} · {date(o)}</p>
                </div>
                <p className="shrink-0 text-right">
                    <span className="block text-[15px] font-bold tabular-nums text-[#13251A]">{money(o.cents)}</span>
                    <span className="text-sm tabular-nums text-[#4B5A50]">{unitPrice(o)}</span>
                </p>
            </div>
            {last && <p className={`text-sm font-semibold ${o.cents > last.cents ? 'text-[#903D1E]' : 'text-[#1E4D2B]'}`}>{changeLabel(o.cents, last.cents)} · Antes {money(last.cents)}</p>}
            <div className="-mx-2 flex flex-wrap items-center justify-between">
                {last ? (
                    <button type="button" aria-expanded={open} onClick={() => toggle(!open)} className="press flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[15px] font-bold text-[#1E4D2B]">
                        {open ? <ChevronUp className="h-[18px] w-[18px]" aria-hidden="true" /> : <History className="h-[18px] w-[18px]" aria-hidden="true" />}
                        {open ? 'Ocultar' : 'Historial'}
                    </button>
                ) : <span />}
                <button type="button" onClick={update} aria-label={`Actualizar precio de ${o.name} de ${o.supplier}`} className="press ml-auto min-h-11 rounded-xl px-2 text-[15px] font-bold text-[#1E4D2B]">
                    Actualizar precio
                </button>
            </div>
            {open && (
                <ul className="space-y-1 rounded-2xl bg-[#F6F5F0] px-4 py-2">
                    {previous.map((p) => (
                        <li key={p.id} className="flex justify-between gap-3 py-1 text-[15px]"><span className="text-[#4B5A50]">{date(p)}</span><span className="font-bold tabular-nums text-[#13251A]">{money(p.cents)}</span></li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function OfferForm({ form, refresh, done, back = 'Volver a insumos' }: { form: Form; refresh: () => Promise<unknown>; done: () => void; back?: string }) {
    const { prior } = form;
    const [fields, setFields] = useState({
        name: form.ingredient ?? '',
        supplier: prior?.supplier ?? '',
        unit: form.unit ?? 'g',
        size: prior ? String(prior.size) : '',
        cents: '',
    });
    const [issue, setIssue] = useState<FieldIssue>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const fixedName = !!form.ingredient;

    function update(key: keyof typeof fields, value: string) {
        if (issue?.key === key) setIssue(undefined);
        setFields({ ...fields, [key]: value });
        setError('');
    }
    const priceOk = /^\d+$/.test(fields.size) && Number(fields.size) > 0 && /^\d+([.,]\d{1,2})?$/.test(fields.cents) && Number(fields.cents.replace(',', '.')) > 0;
    const typed = priceOk ? Math.round(Number(fields.cents.replace(',', '.')) * 100) : 0;

    async function submit() {
        setError('');
        try {
            const body = {
                name: requiredText('name', fields.name),
                icon: form.icon ?? undefined,
                supplier: requiredText('supplier', fields.supplier),
                unit: fields.unit,
                size: readAmount('size', fields.size, false, 1, 10000000),
                cents: readAmount('cents', fields.cents, true, 1),
            };
            if (prior && !(await somaConfirm({ title: 'Actualizar precio', message: `${body.name} · ${body.supplier}\n${money(prior.cents)} → ${money(body.cents)} · ${changeLabel(body.cents, prior.cents)}`, confirmText: 'Guardar precio' }))) return;
            setBusy(true);
            await saveOffer(body);
            await refresh();
            done();
        } catch (e) {
            if (e instanceof FieldIssue) {
                setIssue(e);
                requestAnimationFrame(() => box.current?.querySelector<HTMLInputElement>(`#offer-${e.key}`)?.focus());
            } else setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }

    const warn = (key: string) => (issue?.key === key ? issue.message : undefined);
    return (
        <div ref={box} className="space-y-4">
            {prior ? (
                <div className="flex items-center gap-3 rounded-2xl bg-[#F6F5F0] px-4 py-3">
                    <ItemInitial name={prior.name} prepared={false} />
                    <p className="text-[15px] text-[#13251A]"><span className="font-bold">{prior.name}</span><br /><span className="text-[#4B5A50]">{prior.supplier} · {prior.size} {prior.unit}</span></p>
                </div>
            ) : (
                <>
                    {fixedName ? (
                        <p className="flex items-center gap-3 rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] font-bold text-[#13251A]"><ItemInitial name={fields.name} prepared={false} />{fields.name}</p>
                    ) : (
                        <BrandField label="Nombre del insumo" htmlFor="offer-name" error={warn('name')}>
                            <input id="offer-name" className={fieldClass} maxLength={90} value={fields.name} aria-invalid={!!warn('name') || undefined} onChange={(e) => update('name', e.target.value)} placeholder="Ej. Harina" />
                        </BrandField>
                    )}
                    <BrandField label="Proveedor" htmlFor="offer-supplier" error={warn('supplier')}>
                        <input id="offer-supplier" className={fieldClass} maxLength={90} value={fields.supplier} aria-invalid={!!warn('supplier') || undefined} onChange={(e) => update('supplier', e.target.value)} />
                    </BrandField>
                    {!fixedName && (
                        <div>
                            <p className="mb-1.5 text-[15px] font-bold text-[#13251A]">Unidad base</p>
                            <Segmented label="Unidad base" value={fields.unit} options={UNITS} onChange={(v) => update('unit', v)} />
                        </div>
                    )}
                    <BrandField label={`Cantidad en la presentación (${fields.unit})`} htmlFor="offer-size" error={warn('size')}>
                        <input id="offer-size" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={9} value={fields.size} aria-invalid={!!warn('size') || undefined} onChange={(e) => update('size', e.target.value)} />
                    </BrandField>
                </>
            )}
            {prior && <InlineNotice>Precio anterior · {money(prior.cents)}. Se conservará en el historial.</InlineNotice>}
            <BrandField label={prior ? 'Nuevo precio del paquete' : 'Precio del paquete'} htmlFor="offer-cents" error={warn('cents')}>
                <MoneyInput id="offer-cents" placeholder="0.00" invalid={!!warn('cents')} value={fields.cents} onChange={(e) => update('cents', e.target.value)} />
            </BrandField>
            {priceOk && (
                <div className="rounded-2xl bg-[#F6F5F0] px-4 py-3">
                    <p className="text-sm text-[#4B5A50]">Precio comparable</p>
                    <p className="font-display text-xl font-extrabold text-[#13251A]">{unitPrice({ cents: typed, size: Number(fields.size), unit: fields.unit })}</p>
                    {prior && <p className="text-[15px] font-bold text-[#13251A]">{changeLabel(typed, prior.cents)}</p>}
                </div>
            )}
            {error && <InlineNotice error>{error}</InlineNotice>}
            <ActionButton label={prior ? 'Guardar precio' : 'Registrar precio'} busy={busy} onClick={submit} className="w-full" />
            <ActionButton label={back} variant="text" disabled={busy} onClick={done} className="w-full" />
        </div>
    );
}
