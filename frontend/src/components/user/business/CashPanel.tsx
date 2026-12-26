"use client";

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { BarChart3, ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { BigMoney, Card, Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { cashPeriod, cashSources, forecast, kinds, monthlyExpenses, receivables, type Bill, type Book, type Kind } from '@/lib/business/cash';
import { percent, shiftMonth, supplyAlerts, type Report } from '@/lib/business/insights';
import { money, numberField, recipeName, type Workshop } from '@/lib/business/model';
import { paymentLabel, when } from '@/lib/business/orders';
import { breakEven, monthlyResult, review, weekly } from '@/lib/business/planning';
import { todayEcuador } from '@/lib/business/format';
import { fetchInsights, recordCash } from './businessApi';

// Caja y resultados, como la app (mobile/src/business/CashPanel.tsx, InsightsPanel.tsx y PlanPanel.tsx;
// lib/business/cash.ts, insights.ts y planning.ts copiados tal cual). La web solo dibuja: cada número
// sale de esas funciones o del informe del backend.

type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Action = { kind: Kind; bill?: Bill; month?: string };
const FOREST = '#1E4D2B';
const GOLD = '#C9A24A';
const date = (day: string) => day.split('-').reverse().join('/');
const MONTH = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'UTC' });
const monthTitle = (month: string) => {
    const name = MONTH.format(new Date(`${month}-15T12:00:00Z`));
    return `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
};

/** Fila de importe, como Amount de la app: etiqueta a la izquierda y el importe a la derecha. */
export function Amount({ label, value, color, strong, light }: { label: string; value: number; color?: string; strong?: boolean; light?: boolean }) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className={`flex min-w-0 items-center gap-2 text-[15px] ${light ? 'text-[#F6F5F0]' : 'text-[#4B5A50]'}`}>
                {color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />}
                {label}
            </span>
            <span className={`tabular-nums ${strong ? 'font-display text-xl font-extrabold' : 'text-[15px] font-bold'} ${light ? 'text-white' : value < 0 ? 'text-[#98351E]' : 'text-[#13251A]'}`}>{money(value)}</span>
        </div>
    );
}

function Bar({ pct, color, height = 6, track = '#F6F5F0' }: { pct: number; color: string; height?: number; track?: string }) {
    return (
        <div className="overflow-hidden rounded-full" style={{ height, background: track }} aria-hidden="true">
            <div className="grow-in h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
        </div>
    );
}

/** Entradas y salidas con el mismo máximo, incluso al comparar varios días. */
function CashBars({ incoming, outgoing, peak = Math.max(incoming, outgoing) }: { incoming: number; outgoing: number; peak?: number }) {
    return (
        <div className="space-y-1.5">
            <Amount label="Entradas" value={incoming} color={FOREST} />
            {peak > 0 && <Bar pct={(100 * incoming) / peak} color={FOREST} />}
            <Amount label="Salidas" value={outgoing} color={GOLD} />
            {peak > 0 && <Bar pct={(100 * outgoing) / peak} color={GOLD} />}
        </div>
    );
}

const Small = ({ children }: { children: ReactNode }) => <p className="text-sm text-[#4B5A50]">{children}</p>;
const Divider = () => <div className="border-t border-[#E4E1D6]" />;
const Title = ({ children, className = '' }: { children: ReactNode; className?: string }) => <p className={`font-display text-2xl font-extrabold tabular-nums text-[#13251A] ${className}`}>{children}</p>;

function MovementSummary({ book, period }: { book: Book; period: string }) {
    const { opening, incoming, outgoing, movements, closing } = cashPeriod(book, period);
    const keys = (Object.keys(movements) as (keyof typeof cashSources)[]).sort((a, b) => movements[b]! - movements[a]!);
    return (
        <div className="space-y-2">
            <Amount label="Saldo inicial" value={opening} />
            <CashBars incoming={incoming} outgoing={outgoing} />
            <Amount label="Saldo final" value={closing} strong />
            {keys.length > 0 && (
                <>
                    <Divider />
                    <Eyebrow>Detalle de movimientos</Eyebrow>
                    {keys.map((key) => <Amount key={key} label={cashSources[key]} value={movements[key]!} />)}
                </>
            )}
        </div>
    );
}

/** Gasto, cuenta por pagar, abono, aporte, retiro o cierre del mes: el mismo formulario de la app (EntryForm). */
export function EntryForm({ action, book, refresh, close, available }: { action: Action; book: Book; refresh: () => Promise<unknown>; close: () => void; available?: number }) {
    const { kind, bill, month } = action;
    const [label, setLabel] = useState(bill?.label ?? month ?? '');
    const [amount, setAmount] = useState('');
    const [deadline, setDeadline] = useState(book.today);
    const [busy, wait] = useState(false);
    const [error, fail] = useState('');
    const [confirm, setConfirm] = useState<number | undefined>(month ? 0 : undefined);
    // El número del movimiento se fija al abrir: si otro aparato registra antes, el backend lo rechaza.
    const [sequence] = useState(book.entries.length + 1);
    function check() {
        try {
            if (!label.trim()) throw new Error('Escribe el concepto.');
            if (bill && !amount.trim()) throw new Error('Escribe el abono o selecciona el saldo completo.');
            const value = month ? 0 : numberField(amount, 'Importe', true, 1, 100000000);
            if (bill && value > bill.remaining) throw new Error('El abono supera la deuda.');
            if (kind === 'withdrawal' && value > book.balance) throw new Error('El retiro supera el saldo.');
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
            await recordCash({ sequence, kind, label: label.trim(), cents: confirm, bill: bill?.sequence, due: kind === 'bill' ? deadline : undefined });
            await refresh();
            toast.success(month ? 'Mes cerrado' : bill ? 'Abono registrado' : 'Movimiento registrado', { description: month ? monthTitle(month) : `${bill?.supplier ?? label.trim()} · ${money(confirm)}` });
            close();
        } catch (e) {
            fail((e as Error).message);
            wait(false);
        }
    }
    const after = book.balance + (kind === 'deposit' ? (confirm ?? 0) : -(confirm ?? 0));
    return (
        <Sheet title={month ? kinds.close : kinds[kind]} onClose={() => { if (!busy) close(); }}>
            <div className="space-y-4">
                {confirm === undefined && !month ? (
                    <>
                        <Small>{bill ? 'Registra solo el dinero que ya entregaste. SOMA no realiza transferencias.' : `Fecha de registro · ${date(book.today)}. Las compras de inventario y los cobros de pedidos ya se incluyen automáticamente.`}</Small>
                        {bill ? (
                            <p className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]"><span className="font-bold">{bill.supplier ?? bill.label} · Cuenta #{bill.sequence}</span><br />{bill.item ? `${bill.item} · ` : ''}Pendiente {money(bill.remaining)}</p>
                        ) : (
                            <BrandField label="Concepto o proveedor" htmlFor="cash-label">
                                <input id="cash-label" className={fieldClass} maxLength={100} value={label} onChange={(e) => { setLabel(e.target.value); fail(''); }} />
                            </BrandField>
                        )}
                        <BrandField label={bill ? 'Importe del abono' : 'Importe'} htmlFor="cash-amount">
                            <MoneyInput id="cash-amount" maxLength={12} value={amount} onChange={(e) => { setAmount(e.target.value); fail(''); }} />
                        </BrandField>
                        {bill && <ActionButton label="Usar saldo completo" variant="text" onClick={() => { setAmount((bill.remaining / 100).toFixed(2)); fail(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                        {kind === 'bill' && (
                            <BrandField label="Vencimiento" htmlFor="cash-due">
                                <input id="cash-due" type="date" className={fieldClass} min={book.today} value={deadline} onChange={(e) => setDeadline(e.target.value || book.today)} />
                            </BrandField>
                        )}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label={bill ? 'Revisar abono' : 'Revisar movimiento'} onClick={check} className="w-full" />
                    </>
                ) : (
                    <>
                        <p className="font-display text-lg font-extrabold text-[#13251A]">{month ? monthTitle(month) : bill?.supplier ?? label.trim()}</p>
                        {month ? (
                            <p className="text-[15px] text-[#4B5A50]">Se guardará un resumen permanente de caja y resultado para este mes terminado. Solo puedes cerrarlo una vez.</p>
                        ) : (
                            <>
                                <p className="font-display text-3xl font-extrabold tabular-nums text-[#1E4D2B]">{bill ? 'Abono · ' : ''}{money(confirm!)}</p>
                                {bill && <p className="text-[15px] font-bold text-[#13251A]">Cuenta #{bill.sequence} · {bill.remaining === confirm ? 'Quedará pagada' : `Faltará pagar ${money(bill.remaining - confirm!)}`}</p>}
                                <p className="text-[15px] text-[#4B5A50]">{kind === 'bill' ? `Vence el ${date(deadline)}. Cuenta como gasto ahora y se descontará de caja al pagar.` : `Saldo de caja después del movimiento · ${money(after)}`}</p>
                                {kind === 'withdrawal' && available !== undefined && confirm! > available && <InlineNotice error>El retiro compromete dinero previsto para compras o cuentas pendientes.</InlineNotice>}
                                <Small>Registro permanente. SOMA no transfiere dinero.</Small>
                            </>
                        )}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label={month ? 'Confirmar cierre' : bill ? 'Confirmar abono' : 'Confirmar movimiento'} busy={busy} onClick={save} className="w-full" />
                        <ActionButton label={bill ? 'Ajustar abono' : month ? 'Cancelar' : 'Volver'} variant="text" tone="muted" disabled={busy} onClick={month ? close : () => { setConfirm(undefined); fail(''); }} className="w-full" />
                    </>
                )}
            </div>
        </Sheet>
    );
}

const ACTIONS: Kind[] = ['expense', 'bill', 'deposit', 'withdrawal'];

/** La Caja de la app: saldo, lo que queda disponible y las pestañas Hoy, Cuentas, Flujo y Mes. */
function CashSheet({ data, book, refresh, close, orders, initial }: Props & { book: Book; close: () => void; orders: () => void; initial: 'day' | 'bills' }) {
    const [tab, select] = useState<'day' | 'bills' | 'plan' | 'month'>(initial);
    const [action, open] = useState<Action>();
    const current = book.today.slice(0, 7);
    const [month, setMonth] = useState(current);
    const f = useMemo(() => forecast(book, data), [book, data]);
    const peak = f.timeline.reduce((max, t) => Math.max(max, t.incoming, t.outgoing), 0);
    const names = new Map(data.customers.map((c) => [c.id, c.name]));
    const days = book.days.filter((d) => d.day.startsWith(month));
    const entries = book.entries.filter((e) => e.day.startsWith(month) && e.kind !== 'close').reverse();
    const closed = book.entries.find((e) => e.kind === 'close' && e.label === month)?.snapshot;
    if (action) return <EntryForm action={action} book={book} refresh={refresh} available={f.available} close={() => open(undefined)} />;
    return (
        <Sheet title="Caja" onClose={close}>
            <div className="space-y-4">
                <div className="rounded-[22px] bg-[#1E4D2B] p-5 text-white">
                    <Eyebrow className="!text-[#C9A24A]">Saldo de caja registrado</Eyebrow>
                    <p className={`mt-1 font-display text-4xl font-extrabold ${book.balance < 0 ? 'text-[#FFB4A8]' : ''}`}>{book.balance < 0 && <span aria-hidden="true">−</span>}<span className="sr-only">{book.balance < 0 ? 'menos ' : ''}</span><BigMoney value={Math.abs(book.balance) / 100} /></p>
                    <div className="my-3 h-px bg-white/20" />
                    <div className="space-y-1.5">
                        <Amount light label="Total por pagar" value={f.owed} />
                        <Amount light label="Compras previstas · 7 días" value={f.plan.total} />
                        <Amount light strong label={f.available < 0 ? 'Falta para cubrir todo' : 'Quedaría disponible'} value={Math.abs(f.available)} />
                    </div>
                </div>
                <Small>Apartamos en el cálculo todas las deudas y las compras previstas. Los cobros pendientes todavía no suman a caja.</Small>
                {!!f.delays.length && (
                    <div className="space-y-1.5 rounded-2xl bg-[#FBF5E6] p-4">
                        <p className="text-[15px] font-bold text-[#13251A]">Hay insumos que podrían llegar tarde</p>
                        {f.delays.map((d, i) => <p key={i} className="text-[15px] text-[#13251A]">{d.name} se necesita el {date(d.needed)}. La entrega del proveedor está prevista para el {date(d.expected)}. Reservamos {money(d.cost)} para cubrir el faltante.</p>)}
                        <Small>Un retraso podría afectar la entrega y el cobro. La proyección mantiene también la compra original. Revisa la fecha con tu proveedor antes de comprar de nuevo.</Small>
                    </div>
                )}
                <Segmented label="Vista de la caja" value={tab} onChange={select} options={[{ value: 'day', label: 'Hoy' }, { value: 'bills', label: 'Cuentas' }, { value: 'plan', label: 'Flujo' }, { value: 'month', label: 'Mes' }]} />
                {tab === 'day' && (
                    <>
                        <section className="space-y-2 rounded-[22px] border border-[#E4E1D6] p-4">
                            <Eyebrow>{date(book.today)}</Eyebrow>
                            <MovementSummary book={book} period={book.today} />
                            {book.balance < 0 && <Small>Las salidas superan las entradas. Revisa si falta registrar un cobro o el aporte inicial.</Small>}
                        </section>
                        <section className="space-y-3 rounded-[22px] border border-[#E4E1D6] p-4">
                            <Eyebrow>Registrar movimiento</Eyebrow>
                            <div className="grid grid-cols-2 gap-2">
                                {ACTIONS.map((key) => (
                                    <button key={key} type="button" onClick={() => open({ kind: key })} className="press min-h-12 rounded-2xl bg-[#F6F5F0] px-3 text-left text-[15px] font-bold text-[#13251A]">{kinds[key]}</button>
                                ))}
                            </div>
                            <Small>Los aportes y retiros modifican el saldo sin cambiar el resultado de las ventas.</Small>
                        </section>
                    </>
                )}
                {tab === 'bills' && (
                    <>
                        <section className="space-y-3 rounded-[22px] border border-[#E4E1D6] p-4">
                            <Eyebrow>Por pagar</Eyebrow>
                            <Title>{money(f.owed)}</Title>
                            {f.bills.map((b) => (
                                <div key={b.sequence} className="space-y-1.5 rounded-2xl bg-[#F6F5F0] p-3">
                                    <p className="text-[15px] font-bold text-[#13251A]">{b.supplier ?? b.label} · {money(b.remaining)}</p>
                                    <p className="text-[15px] text-[#4B5A50]">{b.item ? `${b.item} · ` : ''}Cuenta #{b.sequence}</p>
                                    <p className={`text-sm ${b.due < book.today ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>{b.due < book.today ? 'Vencida' : 'Vence'} · {date(b.due)}</p>
                                    <ActionButton label="Registrar abono" variant="text" onClick={() => open({ kind: 'payment', bill: b })} className="w-full rounded-2xl bg-white" />
                                </div>
                            ))}
                            <ActionButton label="Nueva cuenta por pagar" onClick={() => open({ kind: 'bill' })} className="w-full" />
                        </section>
                        <section className="space-y-2 rounded-[22px] border border-[#E4E1D6] p-4">
                            <Eyebrow>Saldos de clientes</Eyebrow>
                            <Amount label="Ya entregado" value={f.outstanding} strong />
                            <Amount label="Pendiente de entrega" value={f.expected} />
                            {receivables(f.customers).map(({ order: o, balance }) => (
                                <div key={o.quote} className="space-y-1 border-t border-[#E4E1D6] pt-2">
                                    <Amount label={names.get(o.customer) ?? 'Cliente'} value={balance} />
                                    <Small>{o.cart ? 'Venta conjunta' : o.product} · {o.status === 'delivered' ? 'Entregado' : `Entrega prevista el ${date(o.delivery.slice(0, 10))}`}</Small>
                                    {o.paymentDue && <p className={`text-[15px] font-bold ${o.paymentDue <= book.today ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{paymentLabel(o.paymentDue, book.today)}</p>}
                                </div>
                            ))}
                            <ActionButton label="Ver pedidos y registrar cobros" variant="text" onClick={orders} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        </section>
                    </>
                )}
                {tab === 'plan' && (
                    <section className="space-y-3 rounded-[22px] border border-[#E4E1D6] p-4">
                        <Eyebrow>Saldo previsto al {date(f.plan.end)}</Eyebrow>
                        <Title className={f.balance < 0 ? '!text-[#98351E]' : ''}>{money(f.balance)}</Title>
                        <Small>Los cobros se proyectan para la fecha acordada o, si falta, para la entrega. Lo vencido y las entregas realizadas sin fecha de cobro se estiman para hoy.</Small>
                        {f.timeline.map((t) => (
                            <div key={t.day} className="space-y-1.5 border-t border-[#E4E1D6] pt-3">
                                <Amount label={`Saldo al ${date(t.day)}`} value={t.balance} />
                                {!!t.gap && <p className="text-[15px] font-bold text-[#B42318]">Si pagas antes de cobrar, te faltan {money(t.gap)}.</p>}
                                <CashBars incoming={t.incoming} outgoing={t.outgoing} peak={peak} />
                            </div>
                        ))}
                        {!f.timeline.length && <p className="text-[15px] text-[#4B5A50]">Sin movimientos previstos.</p>}
                    </section>
                )}
                {tab === 'month' && (
                    <>
                        <section className="space-y-3 rounded-[22px] border border-[#E4E1D6] p-4">
                            <MonthPicker month={month} last={current} change={setMonth} />
                            {!closed && <MovementSummary book={book} period={month} />}
                            <Amount label="Gastos del mes" value={monthlyExpenses(book, month)} />
                            <Small>Las cuentas por pagar cuentan como gasto al registrarlas. Las compras de inventario se reflejan al usar los insumos.</Small>
                            {closed ? (
                                <div className="space-y-2 rounded-2xl bg-[#F6F5F0] p-3">
                                    <Eyebrow>Cierre guardado</Eyebrow>
                                    <Amount label="Apertura" value={closed.opening} />
                                    <CashBars incoming={closed.incoming} outgoing={closed.outgoing} />
                                    <Amount label="Cierre" value={closed.closing} strong />
                                    <Divider />
                                    <Amount label="Ventas con costo" value={closed.measured} />
                                    {!!closed.commercial && <Amount label="Reembolsos definitivos" value={closed.commercial} />}
                                    <Amount label="Resultado tras gastos" value={closed.profit} />
                                    {!!closed.missing && <Small>Entregas sin costo excluidas · {closed.missing}</Small>}
                                </div>
                            ) : month < current ? (
                                <ActionButton label="Cerrar mes" onClick={() => open({ kind: 'close', month })} className="w-full" />
                            ) : (
                                <Small>El cierre estará disponible al terminar el mes.</Small>
                            )}
                        </section>
                        <section className="space-y-1.5 rounded-[22px] border border-[#E4E1D6] p-4">
                            <Eyebrow>Caja por día</Eyebrow>
                            {days.map((d) => (
                                <p key={d.day} className="flex flex-wrap justify-between gap-x-3 text-[15px] tabular-nums text-[#13251A]">
                                    <span>{date(d.day)}</span>
                                    <span><span className="text-[#1E4D2B]">+{money(d.incoming)}</span> · <span className="text-[#8A6A1F]">−{money(d.outgoing)}</span></span>
                                </p>
                            ))}
                            {!days.length && <Small>Sin movimientos de dinero.</Small>}
                        </section>
                        <section className="space-y-1.5 rounded-[22px] border border-[#E4E1D6] p-4">
                            <Eyebrow>Cuentas y movimientos de caja</Eyebrow>
                            {entries.map((e) => (
                                <p key={e.sequence} className="text-[15px] text-[#13251A]">#{e.sequence} · {date(e.day)} · {kinds[e.kind]}{e.bill ? ` #${e.bill}` : ''} · {e.label} · <span className="font-bold tabular-nums">{money(e.cents)}</span></p>
                            ))}
                            {!entries.length && <Small>Sin registros.</Small>}
                        </section>
                    </>
                )}
            </div>
        </Sheet>
    );
}

function MonthPicker({ month, last, change }: { month: string; last: string; change: (month: string) => void }) {
    const arrow = 'press flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F5F0] text-[#13251A] disabled:opacity-40';
    return (
        <div className="flex items-center justify-between gap-2">
            <button type="button" aria-label="Mes anterior" disabled={month <= '2000-01'} onClick={() => change(shiftMonth(month, -1))} className={arrow}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
            <p className="flex-1 text-center text-[15px] font-bold text-[#13251A]" aria-live="polite">{monthTitle(month)}</p>
            <button type="button" aria-label="Mes siguiente" disabled={month >= last} onClick={() => change(shiftMonth(month, 1))} className={arrow}><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>
        </div>
    );
}

/** Punto de equilibrio con gastos simulados que no se guardan (PlanPanel.tsx, Balance). */
function Balance({ r, recorded }: { r: Report; recorded: number }) {
    const [input, setInput] = useState('');
    let expenses: number | null;
    try {
        expenses = numberField(input || '0', 'Gastos', true, 0, 1e10);
    } catch {
        expenses = null;
    }
    const result = expenses === null ? null : breakEven(r, expenses + recorded);
    return (
        <Card>
            <div className="space-y-3">
                <Eyebrow>Punto de equilibrio del mes</Eyebrow>
                <Small>La meta ya incluye los gastos y las pérdidas registrados este mes.</Small>
                <BrandField label="Simular gastos adicionales" htmlFor="balance-expenses" hint="No se guarda. Excluye los gastos que ya incluiste en las recetas.">
                    <MoneyInput id="balance-expenses" maxLength={12} placeholder="0.00" value={input} invalid={expenses === null} onChange={(e) => setInput(e.target.value)} />
                </BrandField>
                {!input && !recorded && !r.losses && !r.cancelledCost && !r.commercial ? (
                    <p className="text-[15px] text-[#4B5A50]">Ingresa tus gastos para estimar cuánto falta vender.</p>
                ) : expenses === null ? (
                    <p role="alert" className="text-[15px] text-[#B42318]">Usa un importe de cero o más con hasta dos decimales.</p>
                ) : !result ? (
                    <p className="text-[15px] text-[#4B5A50]">Se necesita un margen positivo en entregas con costo para proyectar la meta.</p>
                ) : (
                    <>
                        <Title>{result.remaining ? `${money(result.remaining)} por vender` : 'Gastos cubiertos'}</Title>
                        {result.target > 0 && <Bar pct={(100 * r.measured) / result.target} color={FOREST} track="#E4E1D6" height={10} />}
                        <Amount label="Meta de ventas" value={result.target} />
                        {!!expenses && <Amount label="Resultado simulado" value={result.balance} strong />}
                        <Small>Proyección según el margen de las entregas con costo.</Small>
                    </>
                )}
            </div>
        </Card>
    );
}

function Sales({ r, recorded, cash }: { r: Report; recorded: number; cash?: ReturnType<typeof cashPeriod> }) {
    const net = monthlyResult(r, recorded);
    const partial = r.missing > 0;
    const empty = !r.count && !net;
    const comparable = r.measured > 0 && r.profit >= 0 && r.cost >= 0;
    const peak = Math.max(1, ...r.products.map((p) => Math.abs(p.profit)));
    return (
        <>
            <div className="space-y-2 rounded-[22px] bg-[#1E4D2B] p-5 text-white">
                <Eyebrow className="!text-[#C9A24A]">{partial ? 'Resultado parcial del mes' : net < 0 ? 'Pérdida del mes' : net > 0 ? 'Ganancia del mes' : 'Resultado del mes'}</Eyebrow>
                <p className={`font-display text-4xl font-extrabold tabular-nums ${net < 0 ? 'text-[#FFB4A8]' : 'text-white'}`}>{empty ? 'Sin entregas' : partial && r.missing === r.count ? 'Faltan costos' : money(net)}</p>
                {partial && <p className="text-sm text-[#F6F5F0]">{r.missing === 1 ? 'Se excluye una entrega sin costo real.' : `Se excluyen ${r.missing} entregas sin costo real.`}</p>}
                <div className="my-2 h-px bg-white/20" />
                <Amount light label="Ventas con costo conocido" value={r.measured} />
                <Amount light label="Costo de producción" value={r.cost} />
                <Amount light label="Gastos registrados" value={recorded} />
                {!!r.commercial && <Amount light label="Reembolsos definitivos" value={r.commercial} />}
                {!!(r.losses + r.cancelledCost) && <Amount light label="Bajas y cancelaciones" value={r.losses + r.cancelledCost} />}
                <p className="text-sm text-[#F6F5F0]">Las ventas cuentan al entregar, aunque el cliente todavía deba parte del pago.</p>
            </div>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Movimiento de caja del mes</Eyebrow>
                    <Amount label="Cobros a clientes" value={r.collected} />
                    {!!r.refunds && <Amount label="Devoluciones" value={-r.refunds} />}
                    {cash && cash.incoming === r.collected + (cash.movements.deposit ?? 0) && (cash.movements.refund ?? 0) === -r.refunds && (
                        <>
                            {!!cash.movements.deposit && <Amount label="Aportes de capital" value={cash.movements.deposit} />}
                            {cash.outgoing > r.refunds && <Amount label="Pagos y retiros" value={r.refunds - cash.outgoing} />}
                            <Divider />
                            <Amount label="Cambio en caja" value={cash.change} strong />
                        </>
                    )}
                    <Small>Los cobros incluyen anticipos y pagos de otros meses. Los aportes aumentan la caja sin generar ganancias.</Small>
                </div>
            </Card>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Antes de gastos y bajas</Eyebrow>
                    <Title className={r.profit < 0 ? '!text-[#98351E]' : '!text-[#1E4D2B]'}>{r.count > r.missing ? money(r.profit) : 'Sin datos'}</Title>
                    {r.measured > 0 && <p className="flex items-center gap-2 text-[15px] font-bold text-[#13251A]">{comparable && <span className="h-2.5 w-2.5 rounded-full bg-[#1E4D2B]" aria-hidden="true" />}Margen · {percent(r.profit, r.measured)}</p>}
                    {comparable && (
                        <div className="flex h-2.5 overflow-hidden rounded-full" aria-hidden="true">
                            <div style={{ flex: r.cost, background: GOLD }} />
                            <div style={{ flex: r.profit, background: FOREST }} />
                        </div>
                    )}
                    <Amount label={`Ventas entregadas (${r.count})`} value={r.sales} />
                    {r.missing > 0 && (
                        <>
                            <Small>Se excluyen del resultado {r.missing} entregas sin costo real.</Small>
                            <Amount label="Ventas con costo" value={r.measured} />
                        </>
                    )}
                    <Amount label="Producción" value={r.cost} color={comparable ? GOLD : undefined} />
                    <Small>El margen compara la ganancia antes de gastos con las ventas de costo conocido.</Small>
                    {r.undated > 0 && <Small>Entregas antiguas sin fecha verificable fuera del informe · {r.undated}</Small>}
                </div>
            </Card>
            <Balance r={r} recorded={recorded} />
            <p className="font-display text-xl font-extrabold text-[#13251A]">Resultado por producto</p>
            {!r.products.length && <Small>Aquí aparecerán las entregas con una preparación cerrada.</Small>}
            {r.products.length > 1 && <Small>Las barras comparan el importe de cada ganancia o pérdida. La más larga indica el mayor importe.</Small>}
            {r.products.map((p) => (
                <Card key={p.family}>
                    <div className="space-y-1.5">
                        <p className="text-[15px] font-bold text-[#13251A]">{p.name} · {p.quantity} uds.</p>
                        <Amount label={`Margen ${percent(p.profit, p.sale)}`} value={p.profit} strong />
                        {r.products.length > 1 && <Bar pct={(100 * Math.abs(p.profit)) / peak} color={p.profit < 0 ? '#98351E' : FOREST} track="#E4E1D6" height={8} />}
                        <Amount label="Ventas" value={p.sale} />
                        <Amount label="Costo" value={p.cost} />
                    </div>
                </Card>
            ))}
        </>
    );
}

function WorkshopReview({ r, data, inventory }: { r: Report; data: Workshop; inventory: () => void }) {
    const alerts = supplyAlerts(data);
    return (
        <>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Costos del mes</Eyebrow>
                    <Amount label="Bajas de inventario" value={r.losses} />
                    <Amount label="Pedidos cancelados" value={r.cancelledCost} />
                    <Small>Las cancelaciones incluyen el costo cerrado o, si la tanda quedó abierta, solo lo retirado.</Small>
                </div>
            </Card>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Excedentes al cerrar tandas</Eyebrow>
                    {!r.waste.length && <p className="text-[15px] text-[#4B5A50]">Sin excedentes registrados este mes.</p>}
                    {r.waste.map((w) => (
                        <div key={w.recipe}>
                            <p className="text-[15px] font-bold text-[#13251A]">{w.name} · v{data.recipes.find((i) => i.id === w.recipe)?.revision ?? 1}</p>
                            <p className="text-[15px] text-[#4B5A50]">Porciones descartadas · {w.discarded}<br />Porciones guardadas · {w.keep}</p>
                        </div>
                    ))}
                    <Small>El costo de la tanda ya incluye los descartes.</Small>
                </div>
            </Card>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Insumos para pedidos confirmados</Eyebrow>
                    <Title>{alerts.length ? `Por comprar · ${money(alerts.reduce((n, i) => n + i.cost, 0))}` : 'Sin faltantes previstos'}</Title>
                    {alerts.map((i) => (
                        <div key={i.id + i.date} className="space-y-0.5 border-t border-[#E4E1D6] pt-2">
                            <Amount label={`${i.name} · ${i.supplier}`} value={i.cost} />
                            <Small>{date(i.date)} · {i.packs} × {i.size} {i.unit}</Small>
                        </div>
                    ))}
                    <Small>Proyección de hoy, independiente del mes elegido. No descuenta preparaciones hasta que decidas reutilizarlas.</Small>
                    <ActionButton label="Abrir inventario" variant="text" onClick={inventory} className="w-full rounded-2xl bg-[#F6F5F0]" />
                </div>
            </Card>
        </>
    );
}

function Prices({ r }: { r: Report }) {
    return (
        <>
            <Card>
                <div className="space-y-1">
                    <Eyebrow>Compras del mes</Eyebrow>
                    <Title>{money(r.purchases)}</Title>
                    <Small>Último costo registrado en el mes frente a la compra anterior del mismo insumo y proveedor, incluso si fue en otro mes.</Small>
                </div>
            </Card>
            {!r.prices.length && <p className="text-[15px] text-[#4B5A50]">Sin compras registradas en este mes.</p>}
            {r.prices.map((p) => {
                const delta = p.current - (p.previous ?? p.current);
                return (
                    <Card key={JSON.stringify([p.name, p.supplier, p.unit])}>
                        <div className="space-y-1">
                            <Eyebrow>{p.supplier} · {p.day}</Eyebrow>
                            <p className="text-[15px] font-bold text-[#13251A]">{p.name}</p>
                            <Title>{money(p.current)} / {p.unit === 'g' ? 'kg' : p.unit === 'ml' ? 'L' : 'unidad'}</Title>
                            {p.previous == null ? (
                                <Small>Primera compra registrada</Small>
                            ) : (
                                <>
                                    <p className={`text-[15px] font-bold ${delta > 0 ? 'text-[#B42318]' : delta < 0 ? 'text-[#1E4D2B]' : 'text-[#13251A]'}`}>{delta ? `${delta > 0 ? 'Subió' : 'Bajó'} ${percent(Math.abs(delta), p.previous)}` : 'Sin cambio'}</p>
                                    <Small>Anterior · {money(p.previous)} · {p.prior}</Small>
                                </>
                            )}
                        </div>
                    </Card>
                );
            })}
        </>
    );
}

const GOALS = ['0', '20', '30', '40', '50'];

/** Plan comercial: producción y compras de la semana, y los precios a revisar (PlanPanel.tsx). */
function Plan({ data, inventory }: { data: Workshop; inventory: () => void }) {
    const [goal, setGoal] = useState('30');
    const [all, setAll] = useState(false);
    const today = todayEcuador();
    const plan = weekly(data, today);
    const { lines, missing } = review(data, Number(goal));
    const alerts = lines.filter((l) => l.suggested > l.product.price);
    return (
        <>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Por iniciar · hasta el {date(plan.end)}</Eyebrow>
                    <Title>{plan.work.reduce((n, o) => n + o.quantity, 0)} unidades por producir</Title>
                    {plan.work.map((o) => (
                        <div key={o.quote}>
                            <p className="text-[15px] font-bold text-[#13251A]">{o.quantity} × {o.product}</p>
                            <p className={`text-sm ${o.starts.slice(0, 10) < today ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>{o.starts.slice(0, 10) < today ? 'Atrasado · ' : ''}{when(o.starts)}</p>
                        </div>
                    ))}
                    <Small>Próximos siete días y pendientes anteriores. Solo pedidos confirmados sin iniciar.</Small>
                </div>
            </Card>
            <Card>
                <div className="space-y-2">
                    <Eyebrow>Compras para el plan</Eyebrow>
                    <Title>{plan.items.length ? `${money(plan.total)} según cotizaciones` : 'Sin faltantes previstos'}</Title>
                    {plan.items.map((i) => (
                        <div key={i.date + i.id} className="space-y-0.5 border-t border-[#E4E1D6] pt-2">
                            <p className="text-[15px] font-bold text-[#13251A]">{i.name} · {date(i.date)}</p>
                            <p className="text-[15px] text-[#4B5A50]">{i.supplier} · {i.packs} × {i.size} {i.unit} · {money(i.cost)}</p>
                            {i.best && <Small>Menor gasto para cubrir {i.shortage} {i.unit} · {i.best.supplier} · {i.best.packs} × {i.best.size} {i.unit} por {money(i.best.total)} · oferta del {i.best.created_at.slice(0, 10)}</Small>}
                        </div>
                    ))}
                    <Small>Se descuentan las existencias del insumo elegido. Compara envases completos por nombre y unidad. Verifica la vigencia y compatibilidad antes de cambiar de oferta. Cada lote queda asociado a su oferta.</Small>
                    <ActionButton label="Abrir inventario" variant="text" onClick={inventory} className="w-full rounded-2xl bg-[#F6F5F0]" />
                </div>
            </Card>
            <p className="font-display text-xl font-extrabold text-[#13251A]">Precios a revisar</p>
            <Card>
                <div className="space-y-3">
                    <Eyebrow>Margen objetivo</Eyebrow>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Margen objetivo">
                        {GOALS.map((g) => (
                            <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)}
                                className={`press min-h-11 min-w-[3.5rem] flex-1 rounded-2xl px-3 text-[15px] font-bold ${goal === g ? 'bg-[#1E4D2B] text-white' : 'bg-[#F6F5F0] text-[#13251A]'}`}>{g} %</button>
                        ))}
                    </div>
                    <p className="text-[15px] font-bold text-[#13251A]">{alerts.length} de {lines.length} productos bajo el objetivo</p>
                    <Small>Simula vender las unidades completas de una tanda o producir una unidad si requiere más. Usa la última oferta registrada de cada proveedor y presentación. Los precios guardados se mantienen.</Small>
                    {missing > 0 && <Small>Sin cálculo · {missing}. Revisa el vínculo y las cantidades de la receta.</Small>}
                    {lines.length > alerts.length && <ActionButton label={all ? 'Solo bajo el objetivo' : 'Ver todos los productos'} variant="text" onClick={() => setAll(!all)} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                </div>
            </Card>
            {(all ? lines : alerts).map((l) => (
                <Card key={l.id} tone={l.profit < 0 ? 'warn' : 'plain'}>
                    <div className="space-y-1">
                        <Eyebrow>{recipeName(data.recipes, l.product.recipe)} · {l.quantity} {l.quantity === 1 ? 'ud.' : 'uds.'}</Eyebrow>
                        <p className="font-display text-lg font-extrabold text-[#13251A]">{l.product.name}</p>
                        <p className="text-[15px] text-[#13251A]">Resultado · {money(l.profit)} ({percent(l.profit, l.sale)})</p>
                        {l.profit < 0 && <p className="text-[15px] font-bold text-[#13251A]">{l.original <= l.sale ? 'Con la reposición entra en pérdida' : 'A este volumen el precio no cubre el costo'}</p>}
                        <Small>Costo de receta {money(l.original)} · Reposición {money(l.cost)}</Small>
                        <p className="text-[15px] font-bold text-[#13251A]">Precio actual {money(l.product.price)} · Mínimo por unidad para este volumen {money(l.suggested)}</p>
                        {l.profit < 0 && <Volume data={data} id={l.id} quantity={l.quantity} />}
                    </div>
                </Card>
            ))}
        </>
    );
}

function Volume({ data, id, quantity }: { data: Workshop; id: string; quantity: number }) {
    const example = data.quotes.find((q) => q.snapshot.product.id === id && q.snapshot.quantity > quantity)?.snapshot;
    return (
        <Small>
            Se incluyen tandas completas de cada preparación. Antes de cambiar el precio, cotiza un lote mayor.
            {example && ` En una cotización guardada de ${example.quantity} uds. a ${money(example.price)} cada una, el resultado estimado fue ${money(example.profit)}.`}
        </Small>
    );
}

type Loaded = { month: string; attempt: number; source: Workshop; report?: Report; error?: string };

/** Resultados del mes: Plan, Ventas, Precios y Taller, con el informe que arma el backend. */
function InsightsSheet({ data, close, inventory }: { data: Workshop; close: () => void; inventory: () => void }) {
    const now = (data.cash?.today ?? todayEcuador()).slice(0, 7);
    const [month, setMonth] = useState(now);
    const [tab, setTab] = useState<'plan' | 'sales' | 'suppliers' | 'work'>('sales');
    const [attempt, retry] = useState(0);
    const [loaded, setLoaded] = useState<Loaded>();
    useEffect(() => {
        let active = true;
        fetchInsights(month)
            .then((report) => { if (active) setLoaded({ month, attempt, source: data, report }); })
            .catch((e: Error) => { if (active) setLoaded({ month, attempt, source: data, error: e.message || 'No se pudo cargar el informe.' }); });
        return () => { active = false; };
    }, [month, attempt, data]);
    const result = loaded && loaded.month === month && loaded.attempt === attempt && loaded.source === data ? loaded : undefined;
    const r = result?.report;
    return (
        <Sheet title="Resultados" onClose={close}>
            <div className="space-y-4">
                <Segmented label="Vista de resultados" value={tab} onChange={setTab} options={[{ value: 'plan', label: 'Plan' }, { value: 'sales', label: 'Ventas' }, { value: 'suppliers', label: 'Precios' }, { value: 'work', label: 'Taller' }]} />
                {tab === 'plan' ? (
                    <Plan data={data} inventory={inventory} />
                ) : (
                    <>
                        <MonthPicker month={month} last={now} change={setMonth} />
                        {result?.error ? (
                            <Card>
                                <InlineNotice error>{result.error}</InlineNotice>
                                <ActionButton label="Reintentar" variant="text" onClick={() => retry(attempt + 1)} className="mt-3 w-full rounded-2xl bg-[#F6F5F0]" />
                            </Card>
                        ) : !r ? (
                            <div role="status" className="space-y-3"><span className="sr-only">Cargando el informe</span><div aria-hidden="true" className="skeleton h-48 rounded-[22px]" /><div aria-hidden="true" className="skeleton h-32 rounded-[22px]" /></div>
                        ) : tab === 'sales' ? (
                            <Sales key={month} r={r} recorded={monthlyExpenses(data.cash, month)} cash={data.cash && cashPeriod(data.cash, month)} />
                        ) : tab === 'suppliers' ? (
                            <Prices r={r} />
                        ) : (
                            <WorkshopReview r={r} data={data} inventory={inventory} />
                        )}
                    </>
                )}
            </div>
        </Sheet>
    );
}

/** Tarjeta del tablero: saldo de caja, lo que quedaría disponible y la entrada a los resultados del mes. */
export function CashCard({ data, refresh, orders, inventory }: Props & { orders: () => void; inventory: () => void }) {
    const [open, setOpen] = useState<null | 'day' | 'bills' | 'results'>(null);
    const book = data.cash;
    const f = useMemo(() => (book ? forecast(book, data) : null), [book, data]);
    const late = book && f ? f.bills.filter((b) => b.due < book.today).length : 0;
    const month = (book?.today ?? todayEcuador()).slice(0, 7);
    const go = (target: () => void) => { setOpen(null); target(); };
    return (
        <Card>
            <Eyebrow>Caja y resultados</Eyebrow>
            {book && f && (
                <button type="button" onClick={() => setOpen('day')} className="press mt-3 flex min-h-[96px] w-full items-center gap-4 rounded-[20px] bg-[#1E4D2B] p-4 text-left text-white">
                    <Wallet className="h-7 w-7 shrink-0 text-[#C9A24A]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold">Saldo de caja</span>
                        <span className="block text-sm text-white/80">{f.available < 0 ? `Falta ${money(-f.available)} para cubrir todo` : `Quedaría disponible ${money(f.available)}`}</span>
                    </span>
                    <span className="shrink-0 font-display text-2xl font-extrabold tabular-nums">{money(book.balance)}</span>
                </button>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
                {book && f && (
                    <button type="button" onClick={() => setOpen('bills')} className="press flex min-h-[112px] flex-col items-start rounded-[20px] bg-[#F6F5F0] p-4 text-left">
                        <span className={`mb-2 h-2 w-8 rounded-full ${late ? 'bg-[#C2412D]' : 'bg-[#C9A24A]'}`} aria-hidden="true" />
                        <span className="text-[15px] font-bold text-[#13251A]">Por pagar</span>
                        <span className="font-display text-xl font-extrabold tabular-nums text-[#13251A]">{money(f.owed)}</span>
                        <span className="text-sm text-[#4B5A50]">{late ? `${late} ${late === 1 ? 'vencida' : 'vencidas'}` : f.bills.length ? `${f.bills.length} ${f.bills.length === 1 ? 'cuenta' : 'cuentas'}` : 'Sin cuentas'}</span>
                    </button>
                )}
                <button type="button" onClick={() => setOpen('results')} className={`press flex min-h-[112px] flex-col items-start rounded-[20px] bg-[#F6F5F0] p-4 text-left ${book ? '' : 'col-span-2'}`}>
                    <BarChart3 className="mb-1 h-6 w-6 text-[#1E4D2B]" aria-hidden="true" />
                    <span className="text-[15px] font-bold text-[#13251A]">Resultados</span>
                    <span className="text-sm text-[#4B5A50]">Ganancia, precios y plan · {monthTitle(month)}</span>
                </button>
            </div>
            {open === 'results' && <InsightsSheet data={data} close={() => setOpen(null)} inventory={() => go(inventory)} />}
            {book && (open === 'day' || open === 'bills') && <CashSheet data={data} book={book} refresh={refresh} initial={open} close={() => setOpen(null)} orders={() => go(orders)} />}
        </Card>
    );
}
