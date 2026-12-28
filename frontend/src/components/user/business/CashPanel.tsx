"use client";

import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ArrowDownCircle, ArrowUpCircle, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Clock, Receipt, Wallet } from 'lucide-react';
import { ActionButton, BrandField, InlineNotice, MoneyInput, fieldClass } from '@/components/ui/BrandForm';
import { BigMoney, Card, Eyebrow, Segmented, Sheet } from '@/components/user/panel/ui';
import { forecast, kinds, monthlyExpenses, payableExtras, receivables, unlinkedExpenses, type Bill, type Book, type Kind } from '@/lib/business/cash';
import { cashEntry } from '@/lib/business/cashEntry';
import { cashFlow, cashRange, periods, type Period, type Selection } from '@/lib/business/cashRange';
import { money, type Workshop } from '@/lib/business/model';
import { searchRows } from '@/lib/business/navigation';
import { paymentLabel as dueLabel, when, type Order } from '@/lib/business/orders';
import { palette } from '@/lib/business/panelIdentity';
import { cashPayments, paymentLabel } from '@/lib/business/paymentHistory';
import { linkExpense, recordCash } from './businessApi';

// La Caja de la app (mobile/src/business/CashPanel.tsx, CashFlow.tsx, CashPayments.tsx y ExpensePicker.tsx;
// lib/business/cash.ts, cashRange.ts, cashEntry.ts y paymentHistory.ts copiados tal cual). La web solo dibuja:
// cada número sale de esas funciones. Como en la app, ya no hay «Resultados»: el mes se lee en Flujo.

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
const Section = ({ children, className = '' }: { children: ReactNode; className?: string }) => <section className={`space-y-3 rounded-[22px] border border-[#E4E1D6] bg-white p-4 ${className}`}>{children}</section>;

/** Lista con buscador y «Ver más», como Browse de la app: la búsqueda aparece cuando hay más de cinco filas. */
function Browse<T>({ items, hint, label, children }: { items: T[]; hint: string; label: (item: T) => string; children: (item: T) => ReactNode }) {
    const [term, setTerm] = useState('');
    const [shown, setShown] = useState(6);
    const rows = searchRows(items, term, label);
    return (
        <div className="space-y-3">
            {items.length > 5 && <input type="search" aria-label={hint} placeholder={hint} className={fieldClass} value={term} onChange={(e) => { setTerm(e.target.value); setShown(6); }} />}
            {rows.slice(0, shown).map(children)}
            {!rows.length && <Small>Sin resultados.</Small>}
            {rows.length > shown && <ActionButton label={`Ver más · ${shown} de ${rows.length}`} variant="text" onClick={() => setShown((n) => n + 12)} className="w-full rounded-2xl bg-[#F6F5F0]" />}
        </div>
    );
}

/** Opciones de una sola elección (Choice de la app). */
function Choice({ items, selected, pick, hint }: { items: { key: string; label: string }[]; selected: string; pick: (key: string) => void; hint: string }) {
    return (
        <div role="radiogroup" aria-label={hint}>
            <Browse items={items} hint={hint} label={(i) => i.label}>
                {(item) => (
                    <button key={item.key} type="button" role="radio" aria-checked={selected === item.key} onClick={() => pick(item.key)}
                        className={`press mb-2 flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left text-[15px] ${selected === item.key ? 'bg-[#1E4D2B] font-bold text-white' : 'bg-[#F6F5F0] text-[#13251A]'}`}>
                        <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${selected === item.key ? 'border-[#C9A24A] bg-[#C9A24A]' : 'border-[#4B5A50]'}`} aria-hidden="true" />
                        {item.label}
                    </button>
                )}
            </Browse>
        </div>
    );
}

// Los cuatro movimientos del día con el ejemplo cotidiano de la app (CashPanel.tsx → everyday).
const EVERYDAY = {
    expense: { title: 'Pagué un gasto', hint: 'Pagaste el alquiler del local o una reparación.', Icon: Receipt, effect: 'Sale dinero de Caja y baja la ganancia del mes.', question: '¿Qué pagaste?', example: 'Ej. Alquiler de diciembre', amount: '¿Cuánto pagaste?', button: 'Guardar gasto' },
    bill: { title: 'Tengo un gasto por pagar', hint: 'Repararon el horno y pagarás después.', Icon: CalendarClock, effect: 'El gasto cuenta este mes. El dinero saldrá de Caja cuando anotes el pago en Cuentas.', question: '¿Qué debes y a quién?', example: 'Ej. Reparación del horno · Luis', amount: '¿Cuánto debes?', button: 'Guardar deuda' },
    deposit: { title: 'Puse dinero mío', hint: 'Por ejemplo, pusiste $20 para dar cambio.', Icon: ArrowDownCircle, effect: 'Aumenta el dinero en Caja. Tu ganancia sigue igual.', question: '¿Para qué pusiste el dinero?', example: 'Ej. Cambio para la feria', amount: '¿Cuánto pusiste?', button: 'Añadir a Caja' },
    withdrawal: { title: 'Saqué dinero para mí', hint: 'Usaste dinero de Caja para tu casa.', Icon: Wallet, effect: 'Baja el dinero en Caja. Tu ganancia sigue igual.', question: '¿Para qué sacaste el dinero?', example: 'Ej. Compras de la casa', amount: '¿Cuánto sacaste?', button: 'Guardar retiro' },
} as const;
const DONE: Record<Kind, string> = { expense: 'Gasto guardado', bill: 'Deuda guardada', deposit: 'Dinero añadido a Caja', withdrawal: 'Retiro guardado', payment: 'Pago registrado', close: 'Mes cerrado' };
const EVERYDAY_KEYS = Object.keys(EVERYDAY) as (keyof typeof EVERYDAY)[];
type Expense = Book['entries'][number];

/** «¿Ya anotaste este adicional en Caja?» (ExpensePicker de la app): vincula un gasto anterior para no contarlo dos veces. */
function ExpensePicker({ book, cents, expense, skipped, select }: { book: Book; cents: number; expense?: Expense; skipped: boolean; select: (entry?: Expense) => void }) {
    const entries = useMemo(() => unlinkedExpenses(book), [book]);
    if (!entries.length || (!cents && !expense)) return null;
    return (
        <div className="space-y-2">
            <p className="text-[15px] font-bold text-[#13251A]">¿Ya anotaste este adicional en Caja?</p>
            <Choice hint="Buscar gasto por nombre o fecha" selected={expense ? String(expense.sequence) : skipped ? 'new' : ''}
                pick={(key) => select(entries.find((e) => String(e.sequence) === key))}
                items={[{ key: 'new', label: 'Registrar un pago nuevo' }, ...entries.map((e) => ({ key: String(e.sequence), label: `${e.label} · ${money(e.cents)} · ${date(e.day)} · #${e.sequence}` }))]} />
            <Small>
                {expense
                    ? expense.cents > cents
                        ? `El gasto supera el adicional por ${money(expense.cents - cents)}. Elige otro gasto o revisa el costo real.`
                        : `Se vinculará sin descontar dinero otra vez. ${expense.cents < cents ? `Faltarán ${money(cents - expense.cents)} por registrar.` : 'El adicional queda cubierto.'}`
                    : 'Si ya lo pagaste, elige el gasto para que se cuente una sola vez en la ganancia.'}
            </Small>
        </div>
    );
}

/** Gasto, cuenta por pagar, abono, aporte, retiro o cierre del mes: el formulario de la app (EntryForm), con su revisión solo cuando hace falta. */
export function EntryForm({ action, book, refresh, close, available = Number.POSITIVE_INFINITY, extras: options = [] }: { action: Action; book: Book; refresh: () => Promise<unknown>; close: () => void; available?: number; extras?: ReturnType<typeof payableExtras> }) {
    const { kind, bill, month } = action;
    const [label, setLabel] = useState(bill?.label ?? month ?? '');
    const [amount, setAmount] = useState('');
    const [deadline, setDeadline] = useState(book.today);
    const [busy, wait] = useState(false);
    const [error, fail] = useState('');
    const [confirm, setConfirm] = useState<number | undefined>(month ? 0 : undefined);
    // El número del movimiento se fija al abrir: si otro aparato registra antes, el backend lo rechaza.
    const [sequence] = useState(book.entries.length + 1);
    // Los adicionales se fijan al abrir para que la lista no cambie mientras se elige.
    const [extras] = useState(options);
    const [target, selectTarget] = useState('');
    const [expense, setExpense] = useState<Expense | null>();
    const [note, showNote] = useState(false);
    const linked = extras.find((item) => item.key === target);
    const choosing = kind === 'expense' && extras.length > 0;
    const guide = kind === 'close' || kind === 'payment' ? undefined : EVERYDAY[kind];
    const personal = kind === 'deposit' || kind === 'withdrawal';
    const name = linked?.label ?? (label.trim() || (personal ? kinds[kind] : ''));
    const question = guide?.question ?? 'Descripción';
    const amountQuestion = guide?.amount ?? '¿Cuánto pagaste?';
    const input = linked ? (linked.cents / 100).toFixed(2) : amount;
    const duplicate = kind === 'expense' && !linked && extras.some((e) => e.cents === Math.round(Number(amount.replace(',', '.')) * 100));
    const draft = cashEntry(kind, input, book.balance, available, bill?.remaining, duplicate);
    async function save(cents: number) {
        if (busy) return;
        wait(true);
        fail('');
        try {
            if (linked && expense) await linkExpense({ sequence: expense.sequence, cents: expense.cents, quote: linked.key });
            else await recordCash({ sequence, kind, label: name.slice(0, 100), cents, extraQuote: linked?.key, bill: bill?.sequence, due: kind === 'bill' ? deadline : undefined });
            await refresh();
            toast.success(month ? 'Mes cerrado' : expense ? 'Gasto vinculado' : bill ? 'Pago registrado' : DONE[kind], { description: month ? monthTitle(month) : `${bill?.supplier ?? name} · ${money(expense?.cents ?? cents)}` });
            close();
        } catch (e) {
            fail((e as Error).message);
            wait(false);
        }
    }
    const description = (
        <BrandField label={question} htmlFor="cash-label">
            <input id="cash-label" className={fieldClass} maxLength={100} placeholder={guide?.example} value={label} disabled={busy} onChange={(e) => { setLabel(e.target.value); fail(''); }} />
        </BrandField>
    );
    return (
        <Sheet title={guide?.title ?? (month ? kinds.close : bill ? 'Pagué una deuda' : kinds[kind])} onClose={() => { if (!busy) close(); }}>
            <div className="space-y-4">
                {!month && <Small>Hoy · {date(book.today)}</Small>}
                {confirm === undefined && !month ? (
                    <>
                        {!linked && (!choosing || target === 'general') && <p className="text-[15px] text-[#13251A]">{guide?.effect ?? 'El pago reduce lo que debes y el dinero en Caja. El gasto ya está registrado.'}</p>}
                        {personal && <Amount label="Ahora en Caja" value={book.balance} />}
                        {choosing && (
                            <div className="space-y-2">
                                <p className="text-[15px] font-bold text-[#13251A]">¿Qué pagaste?</p>
                                <Choice hint="Buscar pedido o cliente" selected={target} pick={(key) => { selectTarget(key); setExpense(undefined); fail(''); }}
                                    items={[{ key: 'general', label: 'Un gasto general, como el alquiler' }, ...extras.map((item) => ({ key: item.key, label: `${item.label} · ${money(item.cents)}` }))]} />
                                <Small>Si pagaste un adorno incluido en una torta, elige su pedido para evitar contar el gasto dos veces.</Small>
                            </div>
                        )}
                        {linked ? (
                            <>
                                <Title>{money(linked.cents)}</Title>
                                <ExpensePicker book={book} cents={linked.cents} expense={expense ?? undefined} skipped={expense === null} select={(e) => { setExpense(e ?? null); fail(''); }} />
                                {expense ? <ActionButton label="Vincular sin volver a pagar" disabled={expense.cents > linked.cents} onClick={() => setConfirm(expense.cents)} className="w-full" />
                                    : <Small>Registra un pago nuevo solo si aún no figura en Caja.</Small>}
                            </>
                        ) : (!choosing || target === 'general') && (
                            <>
                                {bill ? (
                                    <p className="rounded-2xl bg-[#F6F5F0] px-4 py-3 text-[15px] text-[#13251A]"><span className="font-bold">{bill.supplier ?? bill.label} · Cuenta #{bill.sequence}</span><br />{bill.item ? `${bill.item} · ` : ''}Pendiente {money(bill.remaining)}</p>
                                ) : !personal && description}
                                <BrandField label={`${amountQuestion} (USD)`} htmlFor="cash-amount">
                                    <MoneyInput id="cash-amount" maxLength={12} value={amount} disabled={busy} onChange={(e) => { setAmount(e.target.value); fail(''); }} />
                                </BrandField>
                                {personal && (note ? description : <ActionButton label="Añadir nota (opcional)" variant="text" onClick={() => showNote(true)} className="w-full rounded-2xl bg-[#F6F5F0]" />)}
                                {bill && draft.outstanding !== 0 && <ActionButton label={`Pagué todo · ${money(bill.remaining)}`} variant="text" onClick={() => { setAmount((bill.remaining / 100).toFixed(2)); fail(''); }} className="w-full rounded-2xl bg-[#F6F5F0]" />}
                                {kind === 'bill' && (
                                    <BrandField label="¿Cuándo vence el pago?" htmlFor="cash-due">
                                        <input id="cash-due" type="date" className={fieldClass} min={book.today} value={deadline} onChange={(e) => setDeadline(e.target.value || book.today)} />
                                    </BrandField>
                                )}
                            </>
                        )}
                        {!expense && (!choosing || !!target) && (
                            <>
                                {draft.cents !== undefined && (
                                    <div className="space-y-1.5 rounded-2xl bg-[#F6F5F0] p-3" aria-live="polite">
                                        <Amount label={kind === 'bill' ? 'Hoy quedan en Caja' : 'Quedará en Caja'} value={draft.after!} />
                                        {draft.outstanding !== undefined && (draft.outstanding ? <Amount label="Quedará por pagar" value={draft.outstanding} /> : <p className="text-[15px] font-bold text-[#1E4D2B]">La cuenta quedará pagada.</p>)}
                                    </div>
                                )}
                                <Small>El registro es permanente. SOMA no mueve dinero en tu banco.</Small>
                                {(draft.error || error) && <InlineNotice error>{draft.error || error}</InlineNotice>}
                                <ActionButton busy={busy} disabled={!name || !draft.cents} className="w-full"
                                    label={`${draft.review ? 'Revisar movimiento' : guide?.button ?? 'Guardar pago'}${draft.cents ? ` · ${money(draft.cents)}` : ''}`}
                                    onClick={() => {
                                        if (!draft.cents || !name) return;
                                        if (linked && expense === undefined && unlinkedExpenses(book).some((e) => e.cents === linked.cents)) {
                                            fail('Hay un gasto por este valor. Elige el gasto anterior o indica que es un pago nuevo.');
                                            return;
                                        }
                                        if (draft.review) setConfirm(draft.cents);
                                        else void save(draft.cents);
                                    }} />
                            </>
                        )}
                        {expense && error && <InlineNotice error>{error}</InlineNotice>}
                    </>
                ) : (
                    <>
                        <p className="font-display text-lg font-extrabold text-[#13251A]">{month ? monthTitle(month) : bill?.supplier ?? name}</p>
                        {linked && !expense && <p className="text-[15px] text-[#4B5A50]">Este pago sale de Caja. El pedido ya incluye el costo y tu ganancia se mantiene.</p>}
                        {expense ? (
                            <p className="text-[15px] text-[#13251A]">Vincular «{expense.label}» del {date(expense.day)} por {money(expense.cents)}. El saldo en Caja sigue igual y este gasto sale de los gastos generales.</p>
                        ) : month ? (
                            <p className="text-[15px] text-[#4B5A50]">Se guardará un resumen permanente de caja y resultado para este mes terminado. Solo puedes cerrarlo una vez.</p>
                        ) : (
                            <>
                                <p className="font-display text-3xl font-extrabold tabular-nums text-[#1E4D2B]">{bill ? 'Abono · ' : ''}{money(confirm!)}</p>
                                {bill && <p className="text-[15px] font-bold text-[#13251A]">Cuenta #{bill.sequence} · {bill.remaining === confirm ? 'Quedará pagada' : `Faltará pagar ${money(bill.remaining - confirm!)}`}</p>}
                                <p className="text-[15px] text-[#4B5A50]">{kind === 'bill' ? `Vence el ${date(deadline)}. Cuenta como gasto ahora y se descontará de caja al pagar. Evita incluir costos ya registrados en un pedido.` : `Saldo de caja después del movimiento · ${money(book.balance + (kind === 'deposit' ? confirm! : -confirm!))}`}</p>
                                {!linked && kind === 'expense' && extras.some((e) => e.cents === confirm) && <InlineNotice>Hay un adicional por este importe. Si corresponde a ese pedido, vuelve y selecciónalo. Como gasto general se descontará de la ganancia.</InlineNotice>}
                                {kind !== 'deposit' && kind !== 'bill' && confirm! > book.balance && <InlineNotice error>La caja quedará con saldo negativo. Comprueba los cobros y aportes.</InlineNotice>}
                                {kind === 'withdrawal' && confirm! > available && <InlineNotice error>El retiro compromete dinero previsto para compras o cuentas pendientes.</InlineNotice>}
                                <Small>El registro es permanente. SOMA no mueve dinero en tu banco.</Small>
                            </>
                        )}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <ActionButton label={expense ? 'Confirmar vínculo' : month ? 'Confirmar cierre' : bill ? 'Confirmar abono' : 'Confirmar movimiento'} busy={busy} onClick={() => void save(confirm ?? 0)} className="w-full" />
                        <ActionButton label={month ? 'Cancelar' : 'Volver y ajustar'} variant="text" tone="muted" disabled={busy} onClick={month ? close : () => { setConfirm(undefined); fail(''); }} className="w-full" />
                    </>
                )}
            </div>
        </Sheet>
    );
}

const method = (value: string) => (value === 'cash' ? 'Efectivo' : 'Transferencia');

/** Cobros (o ajustes y devoluciones) del período, cliente por cliente (CashPayments de la app). */
function CashPayments({ data, openOrder, start, end, total, gross, showGross }: { data: Workshop; openOrder: (order: Order) => void; start: string; end: string; total: number; gross: number; showGross: boolean }) {
    const refunds = total < 0;
    const { rows, cash, transfer } = useMemo(() => cashPayments(data, start, end, refunds), [data, start, end, refunds]);
    const corrections = rows.reduce((sum, r) => sum + (r.entry.correction ? r.entry.cents : 0), 0);
    return (
        <Section>
            <Amount strong label={refunds ? 'Ajustes y devoluciones' : showGross ? 'Cobros brutos' : 'Cobros a clientes'} value={total} />
            {cash + transfer !== total ? (
                <Small>El detalle está incompleto. Actualiza Caja para comprobar los movimientos.</Small>
            ) : (
                <>
                    <Small>Efectivo {money(cash)} · Transferencias {money(transfer)}</Small>
                    {refunds && (
                        <>
                            {!!corrections && <Amount label="Correcciones de registro" value={corrections} />}
                            <Amount strong label="Cobro neto del período" value={gross + total} />
                            <Small>El neto descuenta ajustes y devoluciones del período. Una corrección no implica entregar dinero al cliente.</Small>
                        </>
                    )}
                    <Browse items={rows} hint="Buscar cliente, producto o método de pago"
                        label={({ customer, products, entry }) => [customer, products, paymentLabel(entry), method(entry.method), when(entry.created), money(entry.cents)].join(' ')}>
                        {({ order, entry, customer, products }) => (
                            <button key={`${order.quote}:${entry.sequence}`} type="button" onClick={() => openOrder(order)} title="Abrir el detalle de la venta"
                                className="press flex w-full items-center gap-2 border-t border-[#F0EEE6] pt-3 text-left">
                                <span className="min-w-0 flex-1 space-y-0.5">
                                    <Amount label={customer} value={entry.cents} />
                                    <Small>{products}</Small>
                                    <Small>{refunds && `${paymentLabel(entry)} · `}{method(entry.method)} · {when(entry.created)}</Small>
                                </span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5A50]" aria-hidden="true" />
                            </button>
                        )}
                    </Browse>
                </>
            )}
        </Section>
    );
}

const BACK = { day: 'Volver a hoy', week: 'Volver a esta semana', month: 'Volver a este mes', year: 'Volver a este año' };
const PERIODS = (Object.keys(periods) as Period[]).map((value) => ({ value, label: periods[value] }));

/** Flujo por día, semana, mes o año (CashFlow de la app): saldo, entradas y salidas, y de dónde vino cada dólar. */
function CashFlow({ data, book, selection, select, openOrder }: { data: Workshop; book: Book; selection: Selection; select: (next: Selection) => void; openOrder: (order: Order) => void }) {
    const colors = palette(data.identity?.theme);
    const { period, anchor } = selection;
    const { range, totals, rows, deposits, payments } = useMemo(() => cashFlow(book, selection), [book, selection]);
    const current = range.end === book.today;
    const peak = Math.max(1, ...rows.map((row) => Math.max(row.incoming, row.outgoing)));
    const otherPayments = -totals.outgoing - (totals.movements.refund ?? 0);
    const byMonth = period === 'year';
    const arrow = (direction: 'previous' | 'next') => {
        const target = range[direction];
        const Icon = direction === 'previous' ? ChevronLeft : ChevronRight;
        return (
            <button type="button" aria-label={`${periods[period]} ${direction === 'previous' ? 'anterior' : 'siguiente'}`} disabled={!target} onClick={() => target && select({ period, anchor: target })}
                className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white disabled:text-white/40" style={{ background: colors.deep }}>
                <Icon className="h-6 w-6" aria-hidden="true" />
            </button>
        );
    };
    return (
        <>
            <div className="space-y-4 rounded-[22px] p-5 text-white" style={{ background: colors.color }}>
                <div role="tablist" aria-label="Período" className="flex gap-1 rounded-[16px] p-1" style={{ background: colors.deep }}>
                    {PERIODS.map((o) => (
                        <button key={o.value} type="button" role="tab" aria-selected={period === o.value} onClick={() => select({ period: o.value, anchor: current ? book.today : anchor })}
                            className={`press min-h-11 flex-1 rounded-[12px] text-[15px] font-bold ${period === o.value ? 'bg-[#F6F5F0] text-[#13251A]' : 'text-white/85'}`}>{o.label}</button>
                    ))}
                </div>
                <div className="flex items-center gap-2">
                    {arrow('previous')}
                    <div className="flex-1 text-center" aria-live="polite">
                        <p className="text-[15px] font-bold">{range.label}</p>
                        {current && period !== 'day' && <p className="text-sm text-white/80">Hasta hoy</p>}
                    </div>
                    {arrow('next')}
                </div>
                <div>
                    <Eyebrow className="!text-[#F6F5F0]">{current ? 'Saldo en caja hoy' : 'Saldo al final del período'}</Eyebrow>
                    <p className={`mt-1 font-display text-4xl font-extrabold ${totals.closing < 0 ? 'text-[#FFB4A8]' : ''}`}>{totals.closing < 0 && <span aria-hidden="true">−</span>}<span className="sr-only">{totals.closing < 0 ? 'menos ' : ''}</span><BigMoney value={Math.abs(totals.closing) / 100} /></p>
                </div>
                <div className="flex flex-wrap gap-4">
                    {([['Entradas', totals.incoming, ArrowDownCircle], ['Salidas', totals.outgoing, ArrowUpCircle]] as const).map(([label, value, Icon]) => (
                        <div key={label} className="min-w-[8rem] flex-1">
                            <p className="flex items-center gap-1.5 text-sm text-white/85"><Icon className="h-[18px] w-[18px]" aria-hidden="true" />{label}</p>
                            <p className="font-display text-2xl font-extrabold tabular-nums">{money(value)}</p>
                        </div>
                    ))}
                </div>
                <div className="space-y-1.5 rounded-2xl p-3" style={{ background: colors.deep }}>
                    <Amount light label="Saldo inicial" value={totals.opening} />
                    <Amount light label="Cambio en caja" value={totals.change} />
                </div>
                {!rows.length && <p className="text-sm text-white/85">Sin entradas ni salidas en este período.</p>}
            </div>
            {!current && <ActionButton label={BACK[period]} variant="text" onClick={() => select({ period, anchor: book.today })} className="w-full rounded-2xl bg-[#F6F5F0]" />}
            {(['collection', 'refund'] as const).map((key) => {
                const total = totals.movements[key];
                return total ? <CashPayments key={key + period + range.start} data={data} openOrder={openOrder} start={range.start} end={range.end} total={total} gross={totals.movements.collection ?? 0} showGross={!!totals.movements.refund} /> : null;
            })}
            {[
                { label: 'Aportes de capital', items: deposits, total: totals.movements.deposit ?? 0 },
                { label: 'Pagos y retiros', items: payments, total: otherPayments },
            ].map(({ label, items, total }) => total ? (
                <Section key={label + period + range.start}>
                    <Amount strong label={label} value={total} />
                    <Browse items={items} hint="Buscar por concepto o proveedor" label={(item) => `${item.label} ${item.detail}`}>
                        {(item) => (
                            <div key={item.id} className="space-y-0.5 border-t border-[#F0EEE6] pt-3">
                                <Amount label={item.label} value={item.cents} />
                                <Small>{date(item.day)} · {item.detail}</Small>
                            </div>
                        )}
                    </Browse>
                    {items.reduce((sum, item) => sum + item.cents, 0) !== total && <Small>Faltan movimientos por mostrar. Actualiza Caja para ver el detalle completo.</Small>}
                </Section>
            ) : null)}
            {period !== 'day' && rows.length > 0 && (
                <Section>
                    <Eyebrow>{byMonth ? 'Meses con movimientos' : 'Días con movimientos'}</Eyebrow>
                    <div className="flex gap-3 text-sm text-[#4B5A50]" aria-hidden="true">
                        <span className="flex-1">Fecha</span><span className="flex-1 text-right">Entradas</span><span className="flex-1 text-right">Salidas</span><span className="w-4" />
                    </div>
                    {rows.map((row) => (
                        <button key={row.anchor} type="button" onClick={() => select({ period: byMonth ? 'month' : 'day', anchor: row.anchor })}
                            aria-label={`${row.label}, entradas ${money(row.incoming)}, salidas ${money(row.outgoing)}`}
                            className="press flex min-h-11 w-full items-center gap-3 text-left">
                            <span className="flex-1 text-[15px] font-bold text-[#13251A]">{row.label}</span>
                            {[row.incoming, row.outgoing].map((value, i) => (
                                <span key={i} className="flex-1 space-y-1">
                                    <span className="block text-right text-[15px] font-bold tabular-nums text-[#13251A]">{money(value)}</span>
                                    <Bar pct={(100 * value) / peak} color={i ? GOLD : colors.color} height={5} />
                                </span>
                            ))}
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5A50]" aria-hidden="true" />
                        </button>
                    ))}
                </Section>
            )}
        </>
    );
}

type Tab = 'flow' | 'bills' | 'plan';

/** La Caja de la app: Flujo (por período), Cuentas (lo que debo y me deben) y Previsión. */
function CashSheet({ data, book, refresh, close, orders, openOrder, buy, initial }: Props & { book: Book; close: () => void; orders: () => void; openOrder: (order: Order) => void; buy: () => void; initial: { tab: Tab; period?: Period } }) {
    const [tab, select] = useState<Tab>(initial.tab);
    const [action, open] = useState<Action>();
    const current = book.today.slice(0, 7);
    const [selected, setSelected] = useState<Selection>();
    const selection = useMemo(() => selected ?? { period: initial.period ?? ('day' as const), anchor: book.today }, [selected, initial.period, book.today]);
    const viewingCurrent = cashRange(selection, book.today).end === book.today;
    const month = selection.anchor.slice(0, 7);
    const f = useMemo(() => forecast(book, data), [book, data]);
    const colors = palette(data.identity?.theme);
    const immediate = f.bills.filter((b) => b.due <= book.today).reduce((sum, b) => sum + b.remaining, 0);
    const nextDue = f.bills[0]?.due;
    const peak = f.timeline.reduce((max, t) => Math.max(max, t.incoming, t.outgoing), 0);
    const names = new Map(data.customers.map((c) => [c.id, c.name]));
    const extras = useMemo(() => payableExtras(book, data), [book, data]);
    const reviewBeforeClose = useMemo(() => {
        if (!extras.length || selection.period !== 'month') return false;
        const amounts = new Set(extras.map((item) => item.cents));
        return unlinkedExpenses(book).some((e) => e.day.startsWith(month) && amounts.has(e.cents));
    }, [book, extras, month, selection.period]);
    const closed = book.entries.find((e) => e.kind === 'close' && e.label === month)?.snapshot;
    if (action) return <EntryForm action={action} extras={action.kind === 'expense' ? extras : undefined} book={book} refresh={refresh} available={f.available} close={() => open(undefined)} />;
    return (
        <Sheet title="Caja" onClose={close}>
            <div className="space-y-4">
                <Segmented label="Vista de la caja" value={tab} onChange={select} options={[{ value: 'flow', label: 'Flujo' }, { value: 'bills', label: 'Cuentas' }, { value: 'plan', label: 'Previsión' }]} />
                {tab !== 'flow' && (
                    <div className="space-y-4 rounded-[22px] p-5 text-white" style={{ background: colors.color }}>
                        <div>
                            <Eyebrow className="!text-[#F6F5F0]">Saldo actual en caja</Eyebrow>
                            <p className={`mt-1 font-display text-4xl font-extrabold ${book.balance < 0 ? 'text-[#FFB4A8]' : ''}`}>{book.balance < 0 && <span aria-hidden="true">−</span>}<span className="sr-only">{book.balance < 0 ? 'menos ' : ''}</span><BigMoney value={Math.abs(book.balance) / 100} /></p>
                        </div>
                        {(!!f.owed || !!f.plan.total) && (
                            <>
                                <div className="space-y-1.5">
                                    <Amount light label="Cuentas por pagar" value={f.owed} />
                                    <Amount light label="Compras previstas · 7 días" value={f.plan.total} />
                                </div>
                                <div className="space-y-2 rounded-2xl p-3" style={{ background: colors.deep }}>
                                    <Amount light label={f.available < 0 ? 'Falta por cubrir' : 'Quedaría libre'} value={Math.abs(f.available)} />
                                    {book.balance > 0 && f.available >= 0 && <Bar pct={(100 * f.available) / book.balance} color={GOLD} height={8} track="rgba(255,255,255,.18)" />}
                                    <p className="text-sm text-[#F6F5F0]">{f.available < 0 ? 'El saldo actual no alcanza para los pagos previstos.' : 'Tras cubrir ambos importes, sin contar cobros pendientes.'}</p>
                                </div>
                            </>
                        )}
                    </div>
                )}
                {tab !== 'bills' && !!nextDue && (tab === 'plan' || (viewingCurrent && immediate > 0)) && (
                    <button type="button" onClick={() => select('bills')} className="press flex min-h-12 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left ring-1 ring-[#E4E1D6]">
                        <Clock className="h-[22px] w-[22px] shrink-0" style={{ color: colors.color }} aria-hidden="true" />
                        <span className={`flex-1 text-[15px] font-bold ${immediate > 0 ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{immediate > 0 ? `Por pagar hasta hoy · ${money(immediate)}` : `Próximo pago · ${date(nextDue)}`}</span>
                        <ChevronRight className="h-[18px] w-[18px] shrink-0" style={{ color: colors.color }} aria-hidden="true" />
                    </button>
                )}
                {tab !== 'flow' && !!f.delays.length && (
                    <div className="space-y-1.5 rounded-2xl bg-[#FBF5E6] p-4">
                        <p className="text-[15px] font-bold text-[#13251A]">Hay insumos que podrían llegar tarde</p>
                        {f.delays.map((d, i) => <p key={i} className="text-[15px] text-[#13251A]">{d.name} se necesita el {date(d.needed)}. La entrega del proveedor está prevista para el {date(d.expected)}. Reservamos {money(d.cost)} para cubrir el faltante.</p>)}
                        <Small>Un retraso podría afectar la entrega y el cobro. La proyección mantiene también la compra original. Revisa la fecha con tu proveedor antes de comprar de nuevo.</Small>
                    </div>
                )}
                {tab === 'flow' && (
                    <>
                        <CashFlow data={data} book={book} selection={selection} select={setSelected} openOrder={openOrder} />
                        {selection.period === 'day' && selection.anchor === book.today && book.balance < 0 && <Small>Las salidas superan las entradas. Revisa si falta registrar un cobro o el aporte inicial.</Small>}
                        {viewingCurrent && (
                            <Section>
                                <p className="font-display text-lg font-extrabold text-[#13251A]">¿Qué pasó hoy?</p>
                                {f.bills.length > 0 && <TodayRow Icon={CheckCircle2} title="Pagué una deuda pendiente" hint="Elige la cuenta para anotar el pago completo o una parte." onClick={() => select('bills')} />}
                                {EVERYDAY_KEYS.map((key) => <TodayRow key={key} Icon={EVERYDAY[key].Icon} title={EVERYDAY[key].title} hint={EVERYDAY[key].hint} onClick={() => open({ kind: key })} />)}
                                <Divider />
                                <Small>Los cobros y las compras de ingredientes ya actualizan Caja. Anótalos una sola vez.</Small>
                                <div className="flex flex-wrap gap-2 [&>*]:flex-1">
                                    <ActionButton label="Cobrar pedido" variant="text" onClick={orders} className="rounded-2xl bg-[#F6F5F0]" />
                                    <ActionButton label="Anotar compra" variant="text" onClick={buy} className="rounded-2xl bg-[#F6F5F0]" />
                                </div>
                            </Section>
                        )}
                    </>
                )}
                {tab === 'bills' && (
                    <>
                        <Section>
                            <Eyebrow>Lo que debo</Eyebrow>
                            <Title>{money(f.owed)}</Title>
                            {f.bills.map((b) => (
                                <div key={b.sequence} className="space-y-1.5 border-t border-[#E4E1D6] pt-3">
                                    <p className="text-[15px] font-bold text-[#13251A]">{b.supplier ?? b.label} · {money(b.remaining)}</p>
                                    <p className="text-[15px] text-[#4B5A50]">{b.item ? `${b.item} · ` : ''}Cuenta #{b.sequence}</p>
                                    <p className={`text-sm ${b.due < book.today ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>{b.due < book.today ? 'Vencida' : b.due === book.today ? 'Vence hoy' : 'Vence'} · {date(b.due)}</p>
                                    <ActionButton label="Anotar pago total o parcial" variant="text" onClick={() => open({ kind: 'payment', bill: b })} className="w-full rounded-2xl bg-[#F6F5F0]" />
                                </div>
                            ))}
                            <ActionButton label="Anotar otro gasto por pagar" onClick={() => open({ kind: 'bill' })} className="w-full" />
                        </Section>
                        <Section>
                            <Eyebrow>Lo que me deben</Eyebrow>
                            <Amount label="Ya entregado" value={f.outstanding} strong />
                            <Amount label="Pendiente de entrega" value={f.expected} />
                            {receivables(f.customers).map(({ order: o, balance }) => (
                                <div key={o.quote} className="space-y-1 border-t border-[#E4E1D6] pt-2">
                                    <Amount label={names.get(o.customer) ?? 'Cliente'} value={balance} />
                                    <Small>{o.cart ? 'Venta conjunta' : o.product} · {o.status === 'delivered' ? 'Entregado' : `Entrega prevista el ${date(o.delivery.slice(0, 10))}`}</Small>
                                    {o.paymentDue && <p className={`text-[15px] font-bold ${o.paymentDue <= book.today ? 'text-[#B42318]' : 'text-[#13251A]'}`}>{dueLabel(o.paymentDue, book.today)}</p>}
                                </div>
                            ))}
                            <ActionButton label="Ver pedidos y registrar cobros" variant="text" onClick={orders} className="w-full rounded-2xl bg-[#F6F5F0]" />
                        </Section>
                    </>
                )}
                {tab === 'plan' && (
                    <Section>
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
                    </Section>
                )}
                {tab === 'flow' && selection.period === 'month' && (
                    <Section key={month}>
                        <Eyebrow>{closed ? 'Cierre guardado' : 'Gastos y cierre'} · {monthTitle(month)}</Eyebrow>
                        <Amount label="Gastos del mes" value={monthlyExpenses(book, month)} />
                        <Small>Las cuentas por pagar cuentan como gasto al registrarlas. Las compras de inventario se reflejan al usar los insumos.</Small>
                        {closed ? (
                            <div className="space-y-2 rounded-2xl bg-[#F6F5F0] p-3">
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
                            <>
                                {reviewBeforeClose && (
                                    <>
                                        <p className="text-[15px] font-bold text-[#13251A]">Hay gastos del mismo importe que adicionales pendientes. Si corresponden al mismo pago, vincúlalos antes de cerrar.</p>
                                        <ActionButton label="Revisar adicionales" variant="text" onClick={() => open({ kind: 'expense' })} className="w-full rounded-2xl bg-[#F6F5F0]" />
                                    </>
                                )}
                                <ActionButton label="Cerrar mes" onClick={() => open({ kind: 'close', month })} className="w-full" />
                            </>
                        ) : (
                            <Small>El cierre estará disponible al terminar el mes.</Small>
                        )}
                    </Section>
                )}
            </div>
        </Sheet>
    );
}

function TodayRow({ Icon, title, hint, onClick }: { Icon: typeof Wallet; title: string; hint: string; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} className="press flex min-h-14 w-full items-center gap-3 border-t border-[#F0EEE6] pt-3 text-left first-of-type:border-t-0 first-of-type:pt-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F5F0] text-[#1E4D2B]"><Icon className="h-[22px] w-[22px]" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold text-[#13251A]">{title}</span>
                <span className="block text-sm text-[#4B5A50]">{hint}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#4B5A50]" aria-hidden="true" />
        </button>
    );
}

/** Tarjeta del tablero: saldo de caja, cuentas por pagar y el flujo del mes. Abre la Caja de la app. */
export function CashCard({ data, refresh, orders, openOrder, buy }: Props & { orders: () => void; openOrder: (order: Order) => void; buy: () => void }) {
    const [open, setOpen] = useState<null | { tab: Tab; period?: Period }>(null);
    const book = data.cash;
    const f = useMemo(() => (book ? forecast(book, data) : null), [book, data]);
    const month = useMemo(() => (book ? cashFlow(book, { period: 'month', anchor: book.today }) : null), [book]);
    if (!book || !f || !month) return null;
    const late = f.bills.filter((b) => b.due < book.today).length;
    const colors = palette(data.identity?.theme);
    const go = (target: () => void) => () => { setOpen(null); target(); };
    return (
        <Card>
            <Eyebrow>Caja</Eyebrow>
            <button type="button" onClick={() => setOpen({ tab: 'flow' })} className="press mt-3 flex min-h-[96px] w-full items-center gap-4 rounded-[20px] p-4 text-left text-white" style={{ background: colors.color }}>
                <Wallet className="h-7 w-7 shrink-0 text-[#C9A24A]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="block font-display text-2xl font-extrabold tabular-nums">{money(book.balance)}</span>
                    <span className="block text-[15px] font-bold">Saldo en caja hoy</span>
                    <span className="block text-sm text-white/80">{f.available < 0 ? `Falta ${money(-f.available)} para cubrir todo` : `Quedaría libre ${money(f.available)}`}</span>
                </span>
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setOpen({ tab: 'bills' })} className="press flex min-h-[112px] flex-col items-start rounded-[20px] bg-[#F6F5F0] p-4 text-left">
                    <span className={`mb-2 h-2 w-8 rounded-full ${late ? 'bg-[#C2412D]' : 'bg-[#C9A24A]'}`} aria-hidden="true" />
                    <span className="text-[15px] font-bold text-[#13251A]">Lo que debo</span>
                    <span className="font-display text-xl font-extrabold tabular-nums text-[#13251A]">{money(f.owed)}</span>
                    <span className={`text-sm ${late ? 'font-bold text-[#B42318]' : 'text-[#4B5A50]'}`}>{late ? `${late} ${late === 1 ? 'vencida' : 'vencidas'}` : f.bills.length ? `${f.bills.length} ${f.bills.length === 1 ? 'cuenta' : 'cuentas'}` : 'Sin cuentas'}</span>
                </button>
                <button type="button" onClick={() => setOpen({ tab: 'flow', period: 'month' })} className="press flex min-h-[112px] flex-col items-start rounded-[20px] bg-[#F6F5F0] p-4 text-left">
                    <span className="text-[15px] font-bold text-[#13251A]">{month.range.label}</span>
                    <span className="mt-1 flex items-center gap-1 text-sm text-[#1E4D2B]"><ArrowDownCircle className="h-4 w-4" aria-hidden="true" />{money(month.totals.incoming)}</span>
                    <span className="flex items-center gap-1 text-sm text-[#8A6A1F]"><ArrowUpCircle className="h-4 w-4" aria-hidden="true" />{money(month.totals.outgoing)}</span>
                    <span className="mt-auto text-sm text-[#4B5A50]">Entradas y salidas</span>
                </button>
            </div>
            {open && <CashSheet data={data} book={book} refresh={refresh} initial={open} close={() => setOpen(null)} orders={go(orders)} buy={go(buy)} openOrder={(order) => { setOpen(null); openOrder(order); }} />}
        </Card>
    );
}
