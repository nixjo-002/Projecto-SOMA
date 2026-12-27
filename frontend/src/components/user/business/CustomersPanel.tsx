"use client";

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ChevronRight, UserPlus, Users } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, fieldClass } from '@/components/ui/BrandForm';
import { Card, Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { customerAccount } from '@/lib/business/customerAccount';
import { todayEcuador } from '@/lib/business/format';
import { money, type Workshop } from '@/lib/business/model';
import { searchRows } from '@/lib/business/navigation';
import type { Customer, Order } from '@/lib/business/orders';
import { saveCustomer } from './businessApi';
import { Amount } from './CashPanel';
import { OrderCard } from './OrdersPanel';

// «Clientes» de Mi negocio, como la app (mobile/src/business/Agenda.tsx → Customers): cada cliente
// con sus pedidos, lo que compró, lo que pagó y sus saldos por fecha de pago acordada; las cuentas
// salen de customerAccount, la misma función de la app.

type Account = ReturnType<typeof customerAccount>;
const ddmm = (day: string) => day.split('-').reverse().join('/');

function useAccounts(data: Workshop) {
    const today = data.cash?.today ?? todayEcuador();
    const accounts = useMemo(() => {
        const index = new Map<string, Order[]>();
        for (let i = data.orders.length - 1; i >= 0; i--) {
            const o = data.orders[i];
            const list = index.get(o.customer) ?? [];
            list.push(o);
            index.set(o.customer, list);
        }
        return new Map(Array.from(index, ([id, lines]) => [id, customerAccount(lines, today)]));
    }, [data.orders, today]);
    return { accounts, empty: customerAccount([], today) };
}

function NewCustomer({ back, saved }: { back: () => void; saved: () => Promise<unknown> }) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function submit() {
        const digits = phone.replace(/[\s()-]/g, '');
        if (!/^(?:[+]?[0-9]{7,15})?$/.test(digits)) return setError('Revisa el teléfono (7 a 15 dígitos).');
        setBusy(true);
        setError('');
        try {
            await saveCustomer({ name: name.trim(), phone: digits });
            await saved();
            toast.success('Cliente guardado', { description: name.trim() });
            back();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <BrandField label="Nombre del cliente" htmlFor="new-customer-name">
                <input id="new-customer-name" className={fieldClass} maxLength={90} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} autoFocus />
            </BrandField>
            <BrandField label="Teléfono (opcional)" htmlFor="new-customer-phone">
                <input id="new-customer-phone" className={fieldClass} type="tel" inputMode="tel" maxLength={20} value={phone} onChange={(e) => { setPhone(e.target.value); setError(''); }} />
            </BrandField>
            {error && <InlineNotice error>{error}</InlineNotice>}
            <ActionButton type="submit" label="Guardar cliente" busy={busy} disabled={!name.trim()} className="w-full" />
            <ActionButton label="Volver" variant="text" tone="muted" disabled={busy} onClick={back} className="w-full" />
        </form>
    );
}

function CustomerRow({ customer, account, data, active, toggle, open }: {
    customer: Customer; account: Account; data: Workshop; active: boolean; toggle: () => void; open: (order: Order) => void;
}) {
    const [pendingOnly, filter] = useState(account.pending.length > 0);
    const [limit, more] = useState(5);
    const orders = account.history;
    const shown = pendingOnly ? account.pending : orders;
    return (
        <li className="space-y-3">
            <Card className="space-y-1.5">
                <p className="font-display text-lg font-extrabold text-[#13251A]">{customer.name}</p>
                {!!customer.phone && <p className="text-[15px] text-[#4B5A50]">{customer.phone}</p>}
                <p className="text-[15px] font-bold text-[#13251A]">{orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'} · {money(account.outstanding)} por cobrar</p>
                {account.overdue > 0 && <p className="text-[15px] font-bold text-[#B42318]">{money(account.overdue)} vencidos</p>}
                {account.todayDue > 0 && <Amount label="Vence hoy" value={account.todayDue} />}
                {active && (
                    <div className="space-y-1.5 border-t border-[#E4E1D6] pt-2">
                        <Amount label="Compras entregadas" value={account.purchased} />
                        <Amount label="Cobros y anticipos netos" value={account.received} />
                        {account.next && <Amount label={`Próximo pago · ${ddmm(account.next.day)}`} value={account.next.amount} />}
                        {account.outstanding > 0 && !account.next && !account.todayDue && !account.overdue && (
                            <p className="text-sm text-[#4B5A50]">Sin fecha de pago acordada. Abre el pedido para elegir una.</p>
                        )}
                    </div>
                )}
                {!!orders.length && (
                    <button type="button" aria-expanded={active} onClick={() => { toggle(); filter(account.pending.length > 0); more(5); }}
                        className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">
                        {active ? 'Cerrar ficha' : 'Ver ficha del cliente'}
                    </button>
                )}
            </Card>
            {active && (
                <div className="space-y-3 pl-3 sm:pl-5">
                    {account.pending.length > 0 && (
                        <Segmented label={`Pedidos de ${customer.name}`} value={pendingOnly ? 'due' : 'all'} onChange={(v) => { filter(v === 'due'); more(5); }}
                            options={[{ value: 'due', label: 'Por cobrar' }, { value: 'all', label: 'Historial' }]} />
                    )}
                    {(!pendingOnly || !account.pending.length) && <Eyebrow>Historial de pedidos</Eyebrow>}
                    {shown.slice(0, limit).map((o) => <OrderCard key={o.cart ?? o.quote} order={o} data={data} open={open} />)}
                    {shown.length > limit && (
                        <button type="button" onClick={() => more(limit + 5)} className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">Ver más pedidos</button>
                    )}
                </div>
            )}
        </li>
    );
}

function CustomersSheet({ data, refresh, close, open }: { data: Workshop; refresh: () => Promise<unknown>; close: () => void; open: (order: Order) => void }) {
    const { accounts, empty } = useAccounts(data);
    const [adding, setAdding] = useState(false);
    const [term, change] = useState('');
    const [limit, more] = useState(8);
    const [expanded, expand] = useState('');
    const rows = searchRows(data.customers, term, (c) => c.name + ' ' + c.phone);
    if (adding) {
        return (
            <Sheet title="Nuevo cliente" onClose={() => setAdding(false)}>
                <NewCustomer back={() => setAdding(false)} saved={refresh} />
            </Sheet>
        );
    }
    return (
        <Sheet title="Clientes" onClose={close}>
            <div className="space-y-3">
                <ActionButton label="Nuevo cliente" icon={<UserPlus className="h-5 w-5" aria-hidden="true" />} onClick={() => setAdding(true)} className="w-full" />
                {!data.customers.length ? (
                    <p className="text-[15px] text-[#4B5A50]">Registra un cliente para consultar aquí sus pedidos y su saldo.</p>
                ) : (
                    <>
                        <input type="search" aria-label="Buscar por nombre o teléfono" placeholder="Buscar por nombre o teléfono" className={fieldClass} value={term}
                            onChange={(e) => { change(e.target.value); more(8); }} />
                        {!!term && (
                            <button type="button" onClick={() => { change(''); more(8); }} className="press min-h-11 w-full rounded-2xl text-[15px] font-bold text-[#1E4D2B]">
                                Limpiar búsqueda · {rows.length} {rows.length === 1 ? 'resultado' : 'resultados'}
                            </button>
                        )}
                        <ul className="space-y-3">
                            {rows.slice(0, limit).map((c) => (
                                <CustomerRow key={c.id} customer={c} account={accounts.get(c.id) ?? empty} data={data} open={open}
                                    active={expanded === c.id} toggle={() => expand(expanded === c.id ? '' : c.id)} />
                            ))}
                        </ul>
                        {rows.length > limit && (
                            <button type="button" onClick={() => more(limit + 8)} className="press min-h-12 w-full rounded-2xl text-base font-bold text-[#1E4D2B]">Ver más · {limit} de {rows.length}</button>
                        )}
                    </>
                )}
            </div>
        </Sheet>
    );
}

export function CustomersCard({ data, refresh, openOrder }: { data: Workshop; refresh: () => Promise<unknown>; openOrder: (order: Order) => void }) {
    const [open, setOpen] = useState(false);
    const { accounts } = useAccounts(data);
    const all = [...accounts.values()];
    const outstanding = all.reduce((sum, a) => sum + a.outstanding, 0);
    const late = all.filter((a) => a.overdue > 0);
    const overdue = late.reduce((sum, a) => sum + a.overdue, 0);
    const count = data.customers.length;
    return (
        <Card>
            <Eyebrow>Clientes</Eyebrow>
            <button type="button" onClick={() => setOpen(true)} className="press mt-3 flex min-h-[96px] w-full items-center gap-4 rounded-[20px] bg-[#1E4D2B] p-4 text-left text-white">
                <Users className="h-7 w-7 shrink-0 text-[#C9A24A]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    {outstanding > 0 && <span className="block font-display text-2xl font-extrabold tabular-nums">{money(outstanding)}</span>}
                    <span className={`block ${outstanding ? 'text-sm text-white/80' : 'text-[15px] font-bold'}`}>
                        {outstanding ? 'Por cobrar · ' : ''}{count ? `${count} ${count === 1 ? 'cliente' : 'clientes'}` : 'Sin clientes aún'}
                    </span>
                    {!outstanding && <span className="block text-sm text-white/80">{count ? 'Pedidos, pagos y saldos' : 'Regístralos aquí o al crear un pedido'}</span>}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#C9A24A]" aria-hidden="true" />
            </button>
            {overdue > 0 && (
                <p className="mt-2 text-[15px] font-bold text-[#B42318]">{money(overdue)} vencidos · {late.length} {late.length === 1 ? 'cliente' : 'clientes'}</p>
            )}
            {open && <CustomersSheet data={data} refresh={refresh} close={() => setOpen(false)} open={openOrder} />}
        </Card>
    );
}
