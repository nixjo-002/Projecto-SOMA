"use client";

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCopy, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass, textareaClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { todayEcuador, weekdayLong } from '@/lib/business/format';
import { supplyAlerts } from '@/lib/business/insights';
import { money, numberField, unitPrice, type Workshop } from '@/lib/business/model';
import { normalize } from '@/lib/business/navigation';
import { changeLabel, currentIds } from '@/lib/business/offerHistory';
import type { Bill, Book } from '@/lib/business/cash';
import { orderDraft, supplierAccounts, suppliers } from '@/lib/business/suppliers';
import { pending, splitPurchase, supplyOrders, type SupplyOrder } from '@/lib/business/supplyOrders';
import { createSupplyOrder, payBill, receiveSupplyOrder, saveSupplierContact, supplierRecord, type ReceiveBody, type SupplierProfile, type SupplierRecord } from './businessApi';
import { ItemInitial } from './ItemInitial';
import { initialPayment, PurchasePaymentFields } from './PurchasePaymentFields';
import { PurchasesSheet, purchaseDays } from './PurchasesPanel';
import { SearchField, SuppliesSheet } from './SuppliesPanel';

// Compras del día (PurchasesPanel.tsx), proveedores y órdenes de compra, con las reglas de la app (mobile/src/business/Suppliers.tsx y
// SupplyOrdersPanel.tsx; lib/business/suppliers.ts, insights.ts y supplyOrders.ts copiados tal cual).
// Una orden no mueve caja ni inventario; recibirla crea el lote y registra el pago o la deuda
// (contado, abono o a crédito). La deuda se abona aquí, en cada proveedor, o en la Caja de la app.

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Supplier = ReturnType<typeof suppliers>[number];
type Initial = { offer: string; packs: number; expected: string };
const date = (v: string) => v.split('-').reverse().join('/');
const todayOf = (data: Workshop) => data.cash?.today ?? todayEcuador();

/** Tarjeta del tablero: compras del día, proveedores y órdenes de compra pendientes. */
export function SuppliersCard({ data, refresh }: Props) {
    const [open, setOpen] = useState<null | 'purchases' | 'suppliers' | 'orders' | 'supplies'>(null);
    const days = useMemo(() => purchaseDays(data), [data]);
    const next = days[0];
    const rows = useMemo(() => suppliers(data.offers), [data.offers]);
    const orders = useMemo(() => supplyOrders(data), [data]);
    const waiting = orders.filter((o) => o.left);
    const late = waiting.filter((o) => o.expected < todayOf(data)).length;
    const tiles = [
        { key: 'suppliers' as const, label: 'Proveedores', count: rows.length, detail: rows.length ? rows[0].name + (rows.length > 1 ? ` y ${rows.length - 1} más` : '') : 'Se crean con cada insumo', color: 'bg-[#0F8FA6]' },
        { key: 'orders' as const, label: waiting.length === 1 ? 'Orden pendiente' : 'Órdenes pendientes', count: waiting.length, detail: late ? `${late} ${late === 1 ? 'atrasada' : 'atrasadas'}` : waiting.length ? `Próxima · ${date(waiting[0].expected)}` : 'Compras por recibir', color: late ? 'bg-[#C2412D]' : 'bg-[#1E4D2B]' },
    ];
    return (
        <Card>
            <Eyebrow>Compras y proveedores</Eyebrow>
            <button type="button" onClick={() => setOpen('purchases')} className="press mt-3 flex min-h-[96px] w-full items-center gap-4 rounded-[20px] bg-[#1E4D2B] p-4 text-left text-white">
                <ShoppingCart className="h-7 w-7 shrink-0 text-[#C9A24A]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">Compras del día</span>
                    <span className="block text-sm text-white/80">{next ? `${weekdayLong(next.date)} · ${next.count === 1 ? '1 insumo' : `${next.count} insumos`}` : 'Sin compras pendientes'}</span>
                </span>
                {next && <span className="shrink-0 font-display text-2xl font-extrabold tabular-nums">{money(next.total)}</span>}
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
                {tiles.map((t) => (
                    <button key={t.key} type="button" onClick={() => setOpen(t.key)} className="press flex min-h-[112px] flex-col items-start rounded-[20px] bg-[#F6F5F0] p-4 text-left">
                        <span className={`h-2.5 w-2.5 rounded-full ${t.color}`} aria-hidden="true" />
                        <span className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#13251A]">{t.count}</span>
                        <span className="text-[15px] font-bold text-[#13251A]">{t.label}</span>
                        <span className={`text-sm ${late && t.key === 'orders' ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>{t.detail}</span>
                    </button>
                ))}
            </div>
            {open === 'suppliers' && <SuppliersSheet data={data} refresh={refresh} close={() => setOpen(null)} orders={() => setOpen('orders')} supplies={() => setOpen('supplies')} />}
            {open === 'orders' && <SupplyOrdersSheet data={data} refresh={refresh} close={() => setOpen(null)} />}
            {open === 'supplies' && <SuppliesSheet data={data} refresh={refresh} close={() => setOpen(null)} />}
            {open === 'purchases' && <PurchasesSheet data={data} refresh={refresh} close={() => setOpen(null)} go={setOpen} />}
        </Card>
    );
}

function SuppliersSheet({ data, refresh, close, orders, supplies }: Props & { close: () => void; orders: () => void; supplies: () => void }) {
    const rows = useMemo(() => suppliers(data.offers), [data.offers]);
    const [query, setQuery] = useState('');
    const [selected, open] = useState<Supplier | null>(null);
    const deliveries = data.stock.supplies?.filter(pending).length ?? 0;
    const accounts = useMemo(() => supplierAccounts(data.cash?.bills ?? []), [data.cash]);
    const [bill, pay] = useState<Bill | null>(null);
    if (bill && data.cash) return <BillPayment bill={bill} book={data.cash} refresh={refresh} close={() => pay(null)} />;
    if (selected) return <SupplierDetails row={selected} data={data} refresh={refresh} close={() => open(null)} />;
    const q = normalize(query.trim());
    const shown = rows.filter((r) => !q || normalize(`${r.name} ${r.lines.map((l) => l.current.name).join(' ')}`).includes(q));
    return (
        <Sheet title="Proveedores" onClose={close}>
            <div className="space-y-4">
                <ActionButton label={deliveries ? `Por recibir · ${deliveries} ${deliveries === 1 ? 'orden' : 'órdenes'}` : 'Órdenes de compra'} onClick={orders} className="w-full" />
                {rows.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar proveedor o insumo" />}
                {!rows.length && <p className="text-[15px] text-[#4B5A50]">Registra el primer insumo para crear la ficha de su proveedor.</p>}
                {!!q && !shown.length && <p className="text-[15px] text-[#4B5A50]">Ningún proveedor coincide con la búsqueda.</p>}
                <ul className="space-y-3">
                    {shown.map((r) => {
                        const account = accounts.get(r.name.toLowerCase());
                        return (
                        <li key={r.offer} className="space-y-2 rounded-[22px] border border-[#E4E1D6] bg-white p-4">
                            <div className="flex items-center gap-3">
                                <ItemInitial name={r.name} prepared={false} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-display text-lg font-extrabold text-[#13251A]">{r.name}</p>
                                    <p className="line-clamp-2 text-sm text-[#4B5A50]">{[...new Set(r.lines.map((l) => l.current.name))].join(' · ')}</p>
                                </div>
                            </div>
                            {account && data.cash && (
                                <div className="space-y-2 border-t border-[#E4E1D6] pt-3">
                                    <p className="text-[15px] font-bold text-[#13251A]">Por pagar · {money(account.remaining)}</p>
                                    <ul className="space-y-2">
                                        {account.bills.map((b) => (
                                            <li key={b.sequence} className="space-y-1.5 rounded-2xl bg-[#F6F5F0] p-3">
                                                <p className="text-[15px] text-[#13251A]">{b.item} · Cuenta #{b.sequence} · Orden #{b.supply}</p>
                                                <p className={`text-sm ${b.due < data.cash!.today ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>{b.due < data.cash!.today ? 'Venció' : b.due === data.cash!.today ? 'Vence hoy' : 'Vence'} · {date(b.due)}</p>
                                                <ActionButton label={account.bills.length === 1 ? 'Registrar abono' : `Abonar · Saldo ${money(b.remaining)}`} onClick={() => pay(b)} className="w-full" />
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <ActionButton label="Ver ficha y pedidos" variant="text" onClick={() => open(r)} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        </li>
                        );
                    })}
                </ul>
                <ActionButton label="Ir a insumos" variant="text" tone="muted" onClick={supplies} className="w-full" />
            </div>
        </Sheet>
    );
}

function SupplierDetails({ row, data, close }: Props & { row: Supplier; close: () => void }) {
    const [tab, select] = useState<'order' | 'history' | 'contact'>('order');
    const [result, set] = useState<SupplierRecord>();
    const [draft, edit] = useState<SupplierProfile>();
    const [error, fail] = useState('');
    const [busy, wait] = useState(false);
    const [attempt, retry] = useState(0);
    const [query, setQuery] = useState('');
    const alerts = useMemo(() => {
        const open = new Set(data.stock.supplies?.filter(pending).map((o) => o.offer));
        return supplyAlerts(data).filter((i) => i.supplier.toLowerCase() === row.name.toLowerCase() && !open.has(i.id));
    }, [data, row]);
    const dates = [...new Set(alerts.map((i) => i.date))];
    const [day, pick] = useState(dates[0]);
    const message = orderDraft(alerts, row.name, day);
    const offer = row.offer;
    useEffect(() => {
        let live = true;
        supplierRecord(offer, 0).then((r) => { if (live) set(r); }).catch((e: Error) => { if (live) fail(e.message); });
        return () => { live = false; };
    }, [offer, attempt]);

    async function save() {
        if (!draft || !result || busy) return;
        wait(true);
        fail('');
        try {
            const { revision } = await saveSupplierContact({ offer, ...draft });
            set({ ...result, profile: { ...draft, revision } });
            edit(undefined);
            toast.success('Ficha guardada');
        } catch (e) {
            fail((e as Error).message);
        } finally {
            wait(false);
        }
    }
    async function more() {
        if (!result || busy) return;
        wait(true);
        fail('');
        try {
            const next = await supplierRecord(offer, result.history[result.history.length - 1].version);
            set({ ...result, history: [...result.history, ...next.history], more: next.more });
        } catch (e) {
            fail((e as Error).message);
        } finally {
            wait(false);
        }
    }
    async function copy() {
        try {
            await navigator.clipboard.writeText(message);
            toast.success('Solicitud copiada');
        } catch {
            toast.error('No se pudo copiar');
        }
    }
    async function leave() {
        if (draft && !(await somaConfirm({ title: '¿Descartar los cambios?', message: 'La ficha conserva sus datos anteriores.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', danger: true }))) return;
        close();
    }
    const q = normalize(query.trim());
    const lines = row.lines.filter((l) => !q || normalize(l.current.name).includes(q));
    return (
        <Sheet title={row.name} onClose={() => void leave()}>
            <div className="space-y-4">
                {!draft && <Segmented label="Ficha del proveedor" value={tab} onChange={(v) => { if (!busy) select(v); }} options={[{ value: 'order', label: 'Pedido' }, { value: 'history', label: 'Compras' }, { value: 'contact', label: 'Contacto' }]} />}
                {tab === 'order' && (
                    <>
                        {message ? (
                            <div className="space-y-3">
                                <Eyebrow>Solicitud de abastecimiento</Eyebrow>
                                {dates.length > 1 && (
                                    <BrandField label="Para el día" htmlFor="supplier-day">
                                        <select id="supplier-day" className={fieldClass} value={day} onChange={(e) => pick(e.target.value)}>
                                            {dates.map((d) => <option key={d} value={d}>{date(d)}</option>)}
                                        </select>
                                    </BrandField>
                                )}
                                <p className="whitespace-pre-line rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]">{message}</p>
                                <ActionButton label="Copiar solicitud" icon={<ClipboardCopy className="h-5 w-5" aria-hidden="true" />} onClick={copy} className="w-full" />
                                <p className="text-sm text-[#4B5A50]">Copiar no envía el pedido ni modifica las existencias.</p>
                            </div>
                        ) : (
                            <p className="text-[15px] text-[#4B5A50]">Sin nuevas solicitudes. Los insumos con una orden abierta se gestionan en Órdenes.</p>
                        )}
                        <Eyebrow>Últimos precios registrados</Eyebrow>
                        {row.lines.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar insumo" />}
                        <ul className="divide-y divide-[#E4E1D6]">
                            {lines.map(({ current: o, previous }) => (
                                <li key={o.id} className="space-y-0.5 py-3">
                                    <p className="text-[15px] font-bold text-[#13251A]">{o.name} · {o.size} {o.unit}</p>
                                    <p className="text-[15px] text-[#13251A]">{money(o.cents)} · {unitPrice(o)}</p>
                                    {previous[0] && <p className="text-sm text-[#4B5A50]">{changeLabel(o.cents, previous[0].cents)} desde {money(previous[0].cents)}</p>}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                {tab !== 'order' && !result && !error && <p role="status" className="text-[15px] text-[#4B5A50]">Cargando ficha…</p>}
                {tab === 'history' && result && (
                    <>
                        {result.totals && (
                            <div className="space-y-0.5">
                                <Eyebrow>Compras registradas</Eyebrow>
                                <p className="font-display text-2xl font-extrabold tabular-nums text-[#13251A]">{money(result.totals.purchased)}</p>
                                <p className="text-[15px] text-[#4B5A50]">Pagado · {money(result.totals.purchased - result.totals.remaining)}</p>
                                <p className="text-[15px] font-bold text-[#13251A]">Por pagar · {money(result.totals.remaining)}</p>
                            </div>
                        )}
                        {!result.history.length && <p className="text-[15px] text-[#4B5A50]">Aún no hay compras registradas.</p>}
                        <ul className="divide-y divide-[#E4E1D6]">
                            {result.history.map(({ version, created, detail: i }) => (
                                <li key={version} className="space-y-0.5 py-3">
                                    <p className="text-sm text-[#4B5A50]">{created}</p>
                                    <p className="flex flex-wrap justify-between gap-x-3 text-[15px] font-bold text-[#13251A]"><span>{i.name}</span><span className="tabular-nums">{money(i.cents)}</span></p>
                                    <p className="text-[15px] text-[#4B5A50]">{i.packs} × {i.size} {i.unit}{i.supply ? ` · Orden #${i.supply}` : ''}</p>
                                    <p className="text-sm text-[#4B5A50]">{i.paid === 0 ? 'Recibida a crédito sin abono inicial' : i.paid !== undefined && i.paid < i.cents ? `Pago inicial · ${money(i.paid)} · Crédito inicial · ${money(i.cents - i.paid)}` : 'Pagada al recibir'}</p>
                                </li>
                            ))}
                        </ul>
                        {result.more && <ActionButton label="Compras anteriores" variant="text" busy={busy} onClick={more} className="w-full" />}
                    </>
                )}
                {tab === 'contact' && result && (draft ? (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                        <BrandField label="Persona de contacto" htmlFor="supplier-contact">
                            <input id="supplier-contact" className={fieldClass} maxLength={90} value={draft.contact} onChange={(e) => edit({ ...draft, contact: e.target.value })} />
                        </BrandField>
                        <BrandField label="Teléfono" htmlFor="supplier-phone">
                            <input id="supplier-phone" type="tel" inputMode="tel" className={fieldClass} maxLength={32} value={draft.phone} onChange={(e) => edit({ ...draft, phone: e.target.value })} />
                        </BrandField>
                        <BrandField label="Notas" htmlFor="supplier-notes">
                            <textarea id="supplier-notes" className={textareaClass} rows={3} maxLength={400} placeholder="Entregas, horarios, condiciones" value={draft.notes} onChange={(e) => edit({ ...draft, notes: e.target.value })} />
                        </BrandField>
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton type="submit" label="Guardar ficha" busy={busy} className="w-full" />
                        <ActionButton label="Cancelar" variant="text" tone="muted" disabled={busy} onClick={() => { edit(undefined); fail(''); }} className="w-full" />
                    </form>
                ) : (
                    <div className="space-y-2">
                        <p className="font-display text-lg font-extrabold text-[#13251A]">{result.profile.contact || 'Sin persona de contacto'}</p>
                        <p className="select-all text-[15px] text-[#13251A]">{result.profile.phone || 'Sin teléfono'}</p>
                        {!!result.profile.notes && <p className="whitespace-pre-line text-[15px] text-[#4B5A50]">{result.profile.notes}</p>}
                        <ActionButton label="Editar contacto" variant="text" onClick={() => edit(result.profile)} className="w-full rounded-2xl bg-[#F6F5F0]" />
                    </div>
                ))}
                {!draft && error && <InlineNotice error>{error}</InlineNotice>}
                {!!error && !result && <ActionButton label="Reintentar" variant="text" onClick={() => { fail(''); retry(attempt + 1); }} className="w-full" />}
            </div>
        </Sheet>
    );
}

/** Abono a una cuenta por pagar de un proveedor, como el de la Caja de la app (CashPanel.tsx, EntryForm). */
function BillPayment({ bill, book, refresh, close }: { bill: Bill; book: Book; refresh: () => Promise<unknown>; close: () => void }) {
    const [amount, setAmount] = useState('');
    const [confirm, setConfirm] = useState<number>();
    const [busy, wait] = useState(false);
    const [error, fail] = useState('');
    // El número del movimiento se fija al abrir: si otro aparato registra antes, el backend lo rechaza.
    const [sequence] = useState(book.entries.length + 1);
    function check() {
        try {
            if (!amount.trim()) throw Error('Escribe el abono o selecciona el saldo completo.');
            const value = numberField(amount, 'Importe', true, 1, 100000000);
            if (value > bill.remaining) throw Error('El abono supera la deuda.');
            fail('');
            setConfirm(value);
        } catch (e) {
            fail((e as Error).message);
        }
    }
    async function save() {
        if (busy || confirm === undefined) return;
        wait(true);
        fail('');
        try {
            await payBill({ sequence, label: bill.label, cents: confirm, bill: bill.sequence });
            await refresh();
            toast.success('Abono registrado', { description: `${bill.supplier ?? bill.label} · ${money(confirm)}` });
            close();
        } catch (e) {
            fail((e as Error).message);
            wait(false);
        }
    }
    return (
        <Sheet title="Abono a cuenta" onClose={() => { if (!busy) close(); }}>
            <div className="space-y-4">
                {confirm === undefined ? (
                    <>
                        <p className="text-sm text-[#4B5A50]">Registra solo el dinero que ya entregaste. SOMA no realiza transferencias.</p>
                        <p className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]"><span className="font-bold">{bill.supplier ?? bill.label} · Cuenta #{bill.sequence}</span><br />{bill.item ? `${bill.item} · ` : ''}Pendiente {money(bill.remaining)}</p>
                        <BrandField label="Importe del abono" htmlFor="bill-amount">
                            <MoneyInput id="bill-amount" maxLength={12} value={amount} onChange={(e) => { setAmount(e.target.value); fail(''); }} />
                        </BrandField>
                        <ActionButton label="Usar saldo completo" variant="text" onClick={() => { setAmount((bill.remaining / 100).toFixed(2)); fail(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label="Revisar abono" onClick={check} className="w-full" />
                    </>
                ) : (
                    <>
                        <p className="font-display text-lg font-extrabold text-[#13251A]">{bill.supplier ?? bill.label}</p>
                        <p className="font-display text-3xl font-extrabold tabular-nums text-[#1E4D2B]">Abono · {money(confirm)}</p>
                        <p className="text-[15px] font-bold text-[#13251A]">Cuenta #{bill.sequence} · {bill.remaining === confirm ? 'Quedará pagada' : `Faltará pagar ${money(bill.remaining - confirm)}`}</p>
                        <p className="text-[15px] text-[#4B5A50]">Saldo de caja después del movimiento · {money(book.balance - confirm)}</p>
                        <p className="text-sm text-[#4B5A50]">Registro permanente. SOMA no transfiere dinero.</p>
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label="Confirmar abono" busy={busy} onClick={save} className="w-full" />
                        <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={() => { setConfirm(undefined); fail(''); }} className="w-full" />
                    </>
                )}
            </div>
        </Sheet>
    );
}

/** Nueva orden de compra, o recibir (o cancelar lo pendiente de) una orden abierta. */
export function SupplyForm({ data, refresh, close, initial, order }: Props & { close: () => void; initial?: Initial; order?: SupplyOrder }) {
    const today = todayOf(data);
    const [id, pick] = useState(order?.offer ?? initial?.offer ?? '');
    const [expected, change] = useState(initial?.expected ?? today);
    const [expiry, setExpiry] = useState('');
    const [payment, setPayment] = useState(initialPayment);
    const [qty, quantity] = useState(String(order ? pending(order) : initial?.packs ?? 1));
    const [cost, price] = useState('');
    const [query, setQuery] = useState('');
    const [busy, wait] = useState(false);
    const [error, fail] = useState('');
    const [review, confirm] = useState<{ body: ReceiveBody | { version: number; number: number; offer: string; packs: number; expected: string }; summary: string; cancel: boolean }>();
    // La versión del inventario y el número de la orden se fijan al abrir, como en la app.
    const [version] = useState(data.stock.version);
    const [number] = useState(order?.number ?? (data.stock.supplies?.[0]?.number ?? 0) + 1);
    const item = data.offers.find((o) => o.id === id);
    const options = useMemo(() => {
        const current = currentIds(data.offers);
        const active = new Set(data.stock.supplies?.filter(pending).map((o) => o.offer));
        return data.offers.filter((o) => current.has(o.id) && !active.has(o.id));
    }, [data]);
    const q = normalize(query.trim());
    const listed = options.filter((o) => !q || normalize(`${o.name} ${o.supplier}`).includes(q));

    function check(cancel = false) {
        try {
            fail('');
            if (!item) throw Error('Elige un insumo.');
            const base = { version, number };
            if (cancel) {
                confirm({ body: { ...base, cancel: true }, summary: `Cancelar los ${order ? pending(order) : 0} paquetes pendientes. Se mantendrán los lotes recibidos y las cuentas por pagar.`, cancel: true });
                return;
            }
            const packs = numberField(qty, 'Paquetes', false, 1, order ? pending(order) : 100000);
            const summary = `${packs} × ${item.size} ${item.unit}`;
            if (!order) {
                confirm({ body: { ...base, offer: id, packs, expected }, summary: `${summary} · Entrega prevista el ${date(expected)}. La orden se guarda sin enviar mensajes ni modificar caja o inventario.`, cancel: false });
                return;
            }
            const cents = numberField(cost, 'Costo recibido', true, 1, 100000000);
            const { paid, due } = splitPurchase(cents, payment);
            confirm({
                body: { ...base, cancel: false, packs, cents, expiry: expiry || undefined, paid, due },
                summary: `${summary} · Costo ${money(cents)}${expiry ? `\nCaducidad · ${date(expiry)}` : ''}\nSalida de caja · ${money(paid)}${due ? `\nDeuda · ${money(cents - paid)} hasta el ${date(due)}` : '\nPago completo'}`,
                cancel: false,
            });
        } catch (e) {
            fail((e as Error).message);
        }
    }
    async function send() {
        if (!review || busy) return;
        wait(true);
        try {
            await ('offer' in review.body ? createSupplyOrder(review.body) : receiveSupplyOrder(review.body));
            await refresh();
            toast.success(review.cancel ? 'Pendiente cancelado' : order ? 'Entrega registrada' : `Orden #${number} guardada`);
            close();
        } catch (e) {
            fail((e as Error).message);
            // Si el inventario cambió en otro aparato, hay que volver a abrir con la versión nueva.
            if (/inventario/i.test((e as Error).message)) void refresh();
            wait(false);
        }
    }
    async function leave() {
        if (busy) return;
        if (review) return confirm(undefined);
        const touched = order ? !!cost || payment.mode !== 'full' || !!expiry || qty !== String(pending(order)) : (!initial && !!id) || qty !== String(initial?.packs ?? 1) || expected !== (initial?.expected ?? today);
        if (touched && !(await somaConfirm({ title: '¿Descartar los cambios?', message: 'No se guardará nada.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', danger: true }))) return;
        close();
    }
    return (
        <Sheet title={order ? `Recibir orden #${number}` : 'Nueva orden de compra'} onClose={() => void leave()}>
            <div className="space-y-4">
                {item && (
                    <div className="flex items-center gap-3">
                        <ItemInitial name={item.name} prepared={false} />
                        <div className="min-w-0">
                            <p className="font-display text-lg font-extrabold text-[#13251A]">{item.name}</p>
                            <p className="text-[15px] text-[#4B5A50]">{item.supplier} · {item.size} {item.unit} por paquete</p>
                        </div>
                    </div>
                )}
                {review ? (
                    <>
                        <p className="whitespace-pre-line rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]">{review.summary}</p>
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label={review.cancel ? 'Confirmar cancelación' : order ? 'Confirmar recepción' : 'Guardar orden'} tone={review.cancel ? 'danger' : 'forest'} busy={busy} onClick={send} className="w-full" />
                        <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={() => { confirm(undefined); fail(''); }} className="w-full" />
                    </>
                ) : (
                    <>
                        {!order && !initial && (
                            <fieldset className="space-y-2">
                                <legend className="mb-1.5 text-[15px] font-bold text-[#13251A]">Insumo</legend>
                                {options.length > 5 && <SearchField value={query} onChange={setQuery} label="Buscar insumo o proveedor" />}
                                {!options.length && <p className="text-[15px] text-[#4B5A50]">{data.offers.length ? 'Ya hay órdenes abiertas para estos insumos. Registra la entrega en la orden correspondiente.' : 'Registra primero un insumo y su proveedor en Insumos.'}</p>}
                                <div className="max-h-64 space-y-1.5 overflow-y-auto">
                                    {listed.map((o) => (
                                        <label key={o.id} className={`flex min-h-12 cursor-pointer items-center rounded-2xl px-4 py-2 text-[15px] ${id === o.id ? 'bg-[#1E4D2B] font-bold text-white' : 'bg-[#F6F5F0] text-[#13251A]'}`}>
                                            <input type="radio" name="supply-offer" className="sr-only" checked={id === o.id} onChange={() => { pick(o.id); fail(''); }} />
                                            {o.name} · {o.supplier} · {o.size} {o.unit}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        )}
                        {order && <p className="text-sm text-[#4B5A50]">Por recibir · {pending(order)} de {order.packs}. Registra solo lo que recibiste hoy.</p>}
                        <BrandField label={order ? 'Paquetes recibidos' : 'Paquetes'} htmlFor="supply-packs">
                            <input id="supply-packs" className={fieldClass} inputMode="numeric" autoComplete="off" maxLength={6} value={qty} onChange={(e) => { quantity(e.target.value); fail(''); }} />
                        </BrandField>
                        {order ? (
                            <>
                                <BrandField label="Total de esta entrega" htmlFor="supply-cost">
                                    <MoneyInput id="supply-cost" placeholder="0.00" maxLength={12} value={cost} onChange={(e) => { price(e.target.value); fail(''); }} />
                                </BrandField>
                                <BrandField label="Caducidad del lote · opcional" htmlFor="supply-expiry">
                                    <input id="supply-expiry" type="date" className={fieldClass} min={today} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                                </BrandField>
                                <PurchasePaymentFields id="supply-payment" payment={payment} change={(p) => { setPayment(p); fail(''); }} today={today}
                                    total={/^\d+([.,]\d{1,2})?$/.test(cost.trim()) ? Math.round(Number(cost.replace(',', '.')) * 100) : undefined} />
                            </>
                        ) : (
                            <BrandField label="Entrega prevista" htmlFor="supply-expected">
                                <input id="supply-expected" type="date" className={fieldClass} value={expected} onChange={(e) => change(e.target.value)} />
                            </BrandField>
                        )}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label={order ? 'Revisar recepción' : 'Revisar orden'} disabled={!item} onClick={() => check()} className="w-full" />
                        {order && <ActionButton label="Cancelar lo pendiente" variant="text" tone="danger" onClick={() => check(true)} className="w-full" />}
                    </>
                )}
            </div>
        </Sheet>
    );
}

/** Órdenes abiertas y las últimas 50 registradas. */
export function SupplyOrdersSheet({ data, refresh, close }: Props & { close: () => void }) {
    const rows = useMemo(() => supplyOrders(data), [data]);
    const [form, open] = useState<SupplyOrder | 'new'>();
    const [query, setQuery] = useState('');
    const today = todayOf(data);
    const count = rows.filter((o) => o.left).length;
    if (form) return <SupplyForm data={data} refresh={refresh} order={form === 'new' ? undefined : form} close={() => open(undefined)} />;
    const q = normalize(query.trim());
    const shown = rows.filter((o) => !q || normalize(`${o.item.supplier} ${o.item.name} #${o.number}`).includes(q));
    return (
        <Sheet title="Órdenes de compra" onClose={close}>
            <div className="space-y-4">
                <div>
                    <p className="font-display text-xl font-extrabold text-[#13251A]">{count === 1 ? '1 orden pendiente' : `${count} órdenes pendientes`}</p>
                    <p className="text-sm text-[#4B5A50]">Órdenes abiertas y las últimas 50 registradas. Cada orden corresponde a una presentación.</p>
                </div>
                <ActionButton label="Nueva orden" onClick={() => open('new')} className="w-full" />
                {rows.length > 4 && <SearchField value={query} onChange={setQuery} label="Buscar proveedor o insumo" />}
                <ul className="space-y-3">
                    {shown.map((o) => (
                        <li key={o.number} className={`space-y-2 rounded-[22px] border p-4 ${o.left && o.expected < today ? 'border-[#F0C7BF] bg-[#FDF5F3]' : 'border-[#E4E1D6] bg-white'}`}>
                            <Eyebrow>#{o.number} · {o.item.supplier}</Eyebrow>
                            <p className="font-display text-lg font-extrabold text-[#13251A]">{o.item.name} · {o.item.size} {o.item.unit}</p>
                            <p className="text-[15px] text-[#4B5A50]">Paquetes recibidos · {o.received} de {o.packs}</p>
                            <div className="h-2 rounded-full bg-[#E4E1D6]" aria-hidden="true"><div className="grow-in h-2 rounded-full bg-[#1E4D2B]" style={{ width: `${(100 * o.received) / o.packs}%` }} /></div>
                            {o.left ? (
                                <>
                                    <p className={`text-[15px] font-bold ${o.expected < today ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{o.expected < today ? 'Atrasada' : 'Entrega prevista'} · {date(o.expected)}</p>
                                    <ActionButton label="Registrar entrega" onClick={() => open(o)} className="w-full" />
                                </>
                            ) : (
                                <p className="text-[15px] font-bold text-[#13251A]">{o.cancelled ? 'Resto cancelado' : 'Entrega completa'}</p>
                            )}
                            {!!o.debt && <p className="text-sm text-[#4B5A50]">Deuda pendiente · <span className="font-bold text-[#13251A]">{money(o.debt)}</span> · Se abona desde Proveedores.</p>}
                        </li>
                    ))}
                </ul>
                {!rows.length && <p className="text-[15px] text-[#4B5A50]">Aún no registras órdenes de compra. Una orden te recuerda qué esperas recibir y de quién.</p>}
            </div>
        </Sheet>
    );
}
