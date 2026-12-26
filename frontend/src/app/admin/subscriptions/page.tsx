'use client';

import { useEffect, useState } from 'react';
import { CircleDollarSign, UsersRound, Store, Wallet, Globe } from 'lucide-react';
import { serviceIncome, type GroupIncome } from '@/lib/serviceIncome';
import Link from 'next/link';
import AdminFeePayoutPanel from '@/components/admin/groups/[slug]/admin-fee/AdminFeePayoutPanel';
import AdminSidebar from '@/components/admin/Sidebar';
import SomaSelect from '@/components/ui/SomaSelect';
import { somaConfirm, somaPrompt } from '@/components/ui/SomaDialog';
import { formatMemberName, type MemberNameParts } from '@/lib/memberName';

type Code = 'group' | 'business' | 'personal' | 'web';
type Plan = {
  grace: number;
  code: Code;
  title: string;
  service: string;
  months: number;
  cents: number;
  revision: number;
};
type Entry = {
  id: string;
  plan: Code;
  service: string;
  target: string;
  action: 'payment' | 'pause' | 'resume';
  cents: number;
  units: number;
  starts: string;
  ends: string;
  accessUntil: string;
  reference: string;
  created: string;
  recordedOn: string;
};
type Data = {
  pending: {
    id: string;
    target: string;
    plan: Code;
    reference: string;
    cents: number;
    months: number;
    submitted: string;
  }[];
  today: string;
  plans: Plan[];
  events: Entry[];
  payouts: (GroupIncome & MemberNameParts)[];
  groups: {
    id: string;
    name: string;
    cycle_year: number;
    slug: string | null;
    amount: string | null;
    enabled: boolean | null;
  }[];
  users: (MemberNameParts & { id: string; cedula: string; personal: boolean })[];
};
const money = (cents: number) => '$' + (cents / 100).toFixed(2);
const day = (date: string) => date.split('-').reverse().join('/');
const period = (months: number) => (months === 1 ? 'mes' : months + ' meses');
const route = '/api/admin/subscriptions';
const field =
  'block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-medium text-slate-900';
const primary = 'rounded-xl bg-emerald-900 px-5 py-3 font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-300 px-4 py-3 font-semibold disabled:opacity-50';
const icons = { group: UsersRound, business: Store, personal: Wallet, web: Globe };

export default function Subscriptions() {
  const [collapsed, collapse] = useState(false);
  const [data, setData] = useState<Data>();
  const [code, select] = useState<Code>('group');
  const [summary, showSummary] = useState(true);
  const [focus, setFocus] = useState('');
  function manage(plan: Code, target = '') {
    select(plan);
    setFocus(target);
    showSummary(false);
    notify('');
  }
  const [version, reload] = useState(0);
  const [notice, notify] = useState('');
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(route, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result = await r.json();
        if (!controller.signal.aborted) {
          setData(result);
          fail('');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail('No se pudo actualizar el panel. Revisa la conexión.');
      });
    return () => controller.abort();
  }, [version]);
  async function save(body: object, message: string, edit: boolean | 'review' = false) {
    fail('');
    notify('');
    setBusy(true);
    try {
      const res = await fetch(route + (edit === 'review' ? '?edit=review' : edit ? '?edit=plan' : ''), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const response = await res.json();
        throw Error(response.message || 'No se pudo guardar.');
      }
      notify(message);
      reload((v) => v + 1);
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Revisa el historial antes de reintentar.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  const plan = data?.plans.find((p) => p.code === code);
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <AdminSidebar collapsed={collapsed} setCollapsed={collapse} />
      <main
        data-management-content
        className={'min-w-0 flex-1 pt-14 pb-28 lg:pt-0 ' + (collapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]')}
      >
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-8">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-bold">Servicios de SOMA</h1>
              <p className="mt-1 text-slate-600">Planes, cobros y acceso por cuenta</p>
            </div>
            <button className={secondary} disabled={busy} onClick={() => reload((v) => v + 1)}>
              Actualizar
            </button>
          </header>
          <nav className="flex gap-2 border-b border-slate-200" aria-label="Servicios">
            {['Resumen financiero', 'Gestionar servicios'].map((label, i) => (
              <button
                key={label}
                disabled={busy}
                aria-pressed={summary === (i === 0)}
                className={
                  'border-b-2 px-3 py-3 text-sm font-semibold ' +
                  (summary === (i === 0)
                    ? 'border-emerald-800 text-emerald-900'
                    : 'border-transparent text-slate-600')
                }
                onClick={() => {
                  if (summary !== (i === 0)) {
                    showSummary(i === 0);
                    notify('');
                    setFocus('');
                    reload((v) => v + 1);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="font-semibold text-emerald-800">
              {notice}
            </p>
          )}
          {!data && !error && <p>Cargando servicios…</p>}
          {data && data.pending.length > 0 && (
            <Reviews data={data} busy={busy} submit={(body, message) => save(body, message, 'review')} />
          )}
          {data && summary && <Income data={data} manage={manage} />}
          {!summary && (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {data &&
                  [
                    { code: 'group' as const, title: 'Administración de grupos' },
                    ...data.plans.filter((p) => p.code !== 'group'),
                  ].map((p) => {
                    const Icon = icons[p.code];
                    return (
                      <button
                        key={p.code}
                        disabled={busy}
                        aria-pressed={code === p.code}
                        onClick={() => {
                          manage(p.code);
                          notify('');
                          fail('');
                        }}
                        className={
                          'flex flex-col items-start gap-2 rounded-2xl border p-4 text-left ' +
                          (code === p.code
                            ? 'border-emerald-950 bg-emerald-950 text-white'
                            : 'border-slate-200 bg-white hover:border-emerald-700')
                        }
                      >
                        <Icon size={21} />
                        <span className="grow font-semibold">{p.title}</span>
                        {!('cents' in p) ? (
                          <>
                            <strong className="text-xl">Según el grupo</strong>
                            <span className="text-sm">Ver liquidaciones</span>
                          </>
                        ) : (
                          <>
                            <strong className="text-2xl">{money(p.cents)}</strong>
                            <span className="text-sm">Cada {period(p.months)}</span>
                          </>
                        )}
                      </button>
                    );
                  })}
              </div>
              {data && code === 'group' && (
                <GroupService initial={focus} groups={data.groups} version={version} />
              )}
              {data && code !== 'group' && plan && (
                <Account initial={focus} key={code + focus} plan={plan} data={data} save={save} busy={busy} />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function Account({
  initial,
  plan,
  data,
  save,
  busy,
}: {
  initial: string;
  plan: Plan;
  data: Data;
  save: (body: object, message: string, edit?: boolean) => Promise<boolean>;
  busy: boolean;
}) {
  const [editing, edit] = useState(false);
  const [price, setPrice] = useState('');
  const [grace, setGrace] = useState('0');
  const [months, setMonths] = useState('');
  const [target, choose] = useState(initial);
  const [search, find] = useState('');
  const [reference, change] = useState('');
  const accounts = data.users.map((u) => ({
    value: u.id,
    label: formatMemberName(u) + ' · ' + u.cedula,
    units: 1,
  }));
  const account = accounts.find((a) => a.value === target);
  const rows = data.events.filter((e) => e.service === plan.service && e.target === target);
  const last = rows[0];
  const current = last && last.ends > data.today;
  const paused = last?.action === 'pause';
  const other = current && last.plan !== plan.code;
  const pending = data.pending.some(
    (p) => p.target === target && data.plans.some((x) => x.code === p.plan && x.service === plan.service),
  );
  const planName = (code: Code) => data.plans.find((p) => p.code === code)?.title;
  const total = plan.cents * (account?.units ?? 0);
  const cents = Math.round(Number(price.replace(',', '.')) * 100);
  const valid = /^\d{1,6}([.,]\d{1,2})?$/.test(price) && cents > 0 && cents <= 10000000;
  async function tariff() {
    if (
      !valid ||
      !(await somaConfirm({
        title: 'Guardar tarifa',
        message:
          plan.title +
          ' · ' +
          money(cents) +
          ' cada ' +
          period(Number(months)) +
          ' · ' +
          grace +
          ' días de gracia. Se aplicará a los próximos cobros.',
        confirmText: 'Guardar tarifa',
      }))
    )
      return;
    if (
      await save(
        { plan: plan.code, cents, months: Number(months), grace: Number(grace), revision: plan.revision },
        'Tarifa actualizada.',
        true,
      )
    )
      edit(false);
  }
  async function record(action: Entry['action']) {
    if (!account) return;
    const pay = action === 'payment';
    const title = pay ? 'Registrar cobro' : action === 'pause' ? 'Suspender servicio' : 'Reactivar servicio';
    const message =
      account.label +
      ' · ' +
      plan.title +
      '. ' +
      (pay
        ? money(total) +
          ' por ' +
          period(plan.months) +
          ' desde el ' +
          day(current ? last.ends : data.today) +
          '. Comprobante ' +
          reference.trim() +
          '. Confirma que ya recibiste el dinero. El acceso se activa al guardar.'
        : action === 'pause'
          ? 'Se interrumpe el acceso. La fecha de renovación se mantiene.'
          : 'Se restablece el acceso hasta el corte previsto.');
    if (!(await somaConfirm({ title, message, confirmText: title, danger: action === 'pause' }))) return;
    if (
      await save(
        {
          plan: plan.code,
          revision: plan.revision,
          months: plan.months,
          cents: plan.cents,
          target,
          units: account.units,
          previous: last?.id ?? '0',
          action,
          today: data.today,
          reference: pay ? reference.trim() : '',
        },
        pay
          ? 'Cobro registrado. Servicio activo.'
          : action === 'pause'
            ? 'Servicio suspendido.'
            : 'Servicio reactivado.',
      )
    )
      change('');
  }
  return (
    <>
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{plan.title}</h2>
          <button
            className="font-semibold text-emerald-800"
            disabled={busy}
            onClick={() => {
              edit(!editing);
              setPrice((plan.cents / 100).toFixed(2));
              setMonths(String(plan.months));
              setGrace(String(plan.grace));
            }}
          >
            {editing ? 'Cancelar' : 'Editar tarifa'}
          </button>
        </div>
        {editing && (
          <div className="mt-5 grid items-end gap-4 md:grid-cols-4">
            <label>
              Precio en USD
              <input
                className={field}
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <SomaSelect
              label="Frecuencia"
              value={months}
              options={Array.from({ length: 36 }, (_, i) => ({
                value: String(i + 1),
                label: 'Cada ' + period(i + 1),
              }))}
              onChange={setMonths}
            />
            <SomaSelect
              label="Días de gracia"
              value={grace}
              onChange={setGrace}
              options={Array.from({ length: 31 }, (_, n) => ({
                value: String(n),
                label: n === 0 ? 'Sin gracia' : n === 1 ? '1 día' : n + ' días',
              }))}
            />
            <button className={primary} disabled={busy || !valid} onClick={tariff}>
              Guardar tarifa
            </button>
          </div>
        )}
        <p className="my-4 text-sm leading-6 text-slate-600">
          {plan.code === 'personal'
            ? 'Se conserva el saldo del perfil existente. Un perfil nuevo empieza en cero.'
            : plan.code === 'web'
              ? 'Incluye la gestión y la página pública. La publicación se controla desde Mi negocio.'
              : 'Incluye la gestión. La página pública queda fuera de este plan.'}
        </p>
        <div className="grid items-end gap-4 md:grid-cols-2">
          <label>
            Buscar persona
            <input
              type="search"
              className={field}
              value={search}
              onChange={(e) => {
                find(e.target.value);
                choose('');
                change('');
              }}
              placeholder="Nombre o cédula"
            />
          </label>
          <SomaSelect
            label="Persona"
            disabled={busy}
            value={target}
            onChange={(v) => {
              choose(v);
              change('');
            }}
            options={[
              { value: '', label: 'Selecciona una cuenta' },
              ...accounts.filter((a) => a.label.toLowerCase().includes(search.trim().toLowerCase())),
            ]}
          />
        </div>
      </section>
      {account && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">
                {!last
                  ? 'Sin suscripción registrada'
                  : !current && last.accessUntil <= data.today
                    ? 'Vencida'
                    : !current && !paused
                      ? 'En gracia hasta el ' + day(last.accessUntil) + ' (sin incluir)'
                      : paused
                        ? 'Suspendida'
                        : 'Activa'}
              </h2>
              {last && last.accessUntil > data.today && last.plan === plan.code && (
                <button
                  role="switch"
                  aria-label="Acceso al servicio"
                  aria-checked={!paused}
                  disabled={busy}
                  className={
                    'rounded-full px-4 py-2 font-semibold ' +
                    (paused ? 'bg-slate-100' : 'bg-emerald-100 text-emerald-950')
                  }
                  onClick={() => record(paused ? 'resume' : 'pause')}
                >
                  {paused ? 'Reactivar' : 'Suspender'}
                </button>
              )}
            </div>
            {last ? (
              <p>
                {planName(last.plan)} · {current ? 'Renovación' : 'Venció'} el {day(last.ends)}
              </p>
            ) : (
              <p className="text-sm text-slate-600">Se mantiene el acceso anterior hasta el primer cobro.</p>
            )}
            {pending ? (
              <p>
                Hay un comprobante pendiente. Revísalo en la parte superior antes de registrar otro cobro.
              </p>
            ) : other ? (
              <p>
                Para gestionar el acceso elige {planName(last.plan)}. Podrás cambiar de plan al vencer el
                periodo.
              </p>
            ) : (
              <>
                <div className="border-t border-slate-200 pt-4">
                  <p className="text-sm text-slate-600">Importe por {period(plan.months)}</p>
                  <strong className="text-3xl">{money(total)}</strong>
                </div>
                <label className="block">
                  Referencia única del comprobante
                  <input
                    className={field}
                    maxLength={100}
                    value={reference}
                    onChange={(e) => change(e.target.value)}
                    placeholder="Transferencia o recibo de caja"
                  />
                </label>
                <button
                  className={primary + ' flex w-full items-center justify-center gap-2'}
                  disabled={busy || !reference.trim() || !total}
                  onClick={() => record('payment')}
                >
                  <CircleDollarSign size={20} />
                  {current ? 'Registrar renovación' : 'Registrar cobro y activar'}
                </button>
              </>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-lg font-bold">Historial del servicio</h2>
            {!last && <p className="text-slate-600">Aquí aparecerán los cobros y cambios de acceso.</p>}
            {rows.map((e) => (
              <div key={e.id} className="border-t border-slate-200 py-3 text-sm">
                <div className="flex justify-between gap-2 font-semibold">
                  <span>
                    {e.action === 'payment'
                      ? planName(e.plan)
                      : e.action === 'pause'
                        ? 'Suspensión'
                        : 'Reactivación'}
                  </span>
                  {e.action === 'payment' && <span>{money(e.cents * e.units)}</span>}
                </div>
                <p>{new Date(e.created).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })}</p>
                {e.reference && (
                  <p className="break-words text-slate-600">
                    {e.units} × {money(e.cents)} · Desde {day(e.starts)} · Renovación {day(e.ends)} ·{' '}
                    {e.reference}
                  </p>
                )}
              </div>
            ))}
          </section>
        </div>
      )}
    </>
  );
}

function GroupService({
  initial,
  groups,
  version,
}: {
  initial: string;
  groups: Data['groups'];
  version: number;
}) {
  const [id, select] = useState(initial);
  const [search, find] = useState('');
  const group = groups.find((g) => g.id === id);
  const options = groups
    .map((g) => ({ value: g.id, label: g.name + ' · ' + g.cycle_year }))
    .filter((o) => o.label.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-bold">Gestión de grupos</h2>
        <p className="my-3 text-sm leading-6 text-slate-600">
          Al día siguiente del vencimiento, SOMA reúne los cargos de gestión y registra el ingreso en la
          cuenta personal configurada si el corte está activo. Los importes pendientes se cubren con
          anticipos.
        </p>
        <div className="grid items-end gap-4 md:grid-cols-2">
          <label>
            Buscar grupo
            <input
              type="search"
              className={field}
              value={search}
              placeholder="Nombre o año"
              onChange={(e) => {
                find(e.target.value);
                select('');
              }}
            />
          </label>
          <SomaSelect
            label="Grupo y ciclo"
            value={id}
            options={[{ value: '', label: 'Selecciona un grupo' }, ...options]}
            onChange={select}
          />
        </div>
        {group && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div>
              <p className="text-sm text-slate-600">Tarifa configurada por socio</p>
              <strong className="text-xl">
                {!group.enabled
                  ? 'Gestión desactivada'
                  : group.amount && Number.isFinite(Number(group.amount))
                    ? money(Math.round(Number(group.amount) * 100))
                    : 'Sin importe configurado'}
              </strong>
              <p className="text-sm text-slate-600">El corte usa el importe de cada cargo emitido.</p>
            </div>
            {group.slug && (
              <Link
                className={secondary}
                href={'/admin/groups/' + encodeURIComponent(group.slug) + '?tab=config'}
              >
                Configuración del grupo
              </Link>
            )}
          </div>
        )}
      </section>
      {group && <AdminFeePayoutPanel key={group.id + version} groupId={group.id} />}
    </div>
  );
}

const monthLabel = (month: string) =>
  new Date(month + '-01T00:00:00Z').toLocaleDateString('es-EC', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
function Income({ data, manage }: { data: Data; manage: (plan: Code, target: string) => void }) {
  const [selected, choose] = useState('');
  const month = selected || data.today.slice(0, 7);
  const report = serviceIncome(data.today, month, data.events, data.payouts);
  const users = new Map(data.users.map((u) => [u.id, formatMemberName(u)]));
  const groups = new Map(data.groups.map((g) => [g.id, g.name]));
  const [expired, toggle] = useState(false);
  const [limit, more] = useState(5);
  const accounts = expired ? report.expired : [...report.grace, ...report.soon];
  const categories = [
    { title: 'Gestión de grupos', value: report.groups },
    ...data.plans
      .filter((p) => p.code !== 'group')
      .map((p) => ({ title: p.title, value: report.amounts.get(p.code) ?? 0 })),
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1fr_1.25fr]">
        <section className="flex flex-col justify-between gap-5 rounded-2xl bg-emerald-950 p-6 text-white">
          <div>
            <p className="text-sm text-emerald-100">Ingresos registrados · {monthLabel(month)}</p>
            <h2 className="my-2 break-words text-4xl font-bold tabular-nums">{money(report.total)}</h2>
            <p className="text-sm leading-6 text-emerald-100">
              Incluye las liquidaciones de todos los grupos y los cobros individuales registrados en el mes.
            </p>
          </div>
          <div className="rounded-xl bg-white px-3 py-2 text-slate-900">
            <SomaSelect
              label="Mes de ingreso"
              value={month}
              onChange={choose}
              options={report.months.map((value) => ({ value, label: monthLabel(value) }))}
            />
          </div>
        </section>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-lg">Ingresos por servicio</h2>
          {categories.map(({ title, value }) => (
            <div key={title}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span>{title}</span>
                <strong className="tabular-nums">{money(value)}</strong>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-700"
                  style={{ width: (report.total ? (100 * value) / report.total : 0) + '%' }}
                />
              </div>
            </div>
          ))}
        </section>
      </div>
      {report.paid.length > 0 && (
        <details className="rounded-2xl border border-slate-200 bg-white p-5">
          <summary className="cursor-pointer font-semibold">
            Liquidaciones del mes ({report.paid.length}) · {money(report.groups)}
          </summary>
          {report.paid.map((p, i) => (
            <button
              key={i}
              className="mt-3 flex w-full items-center justify-between gap-3 border-t border-slate-100 pt-3 text-left"
              onClick={() => manage('group', p.groupId)}
            >
              <span>
                <strong className="text-emerald-900">{groups.get(p.groupId)}</strong>
                <span className="block text-sm text-slate-600">
                  Gestión de {monthLabel(p.period)} · {day(p.day)} · {formatMemberName(p)}
                </span>
              </span>
              <strong>{money(p.cents)} ›</strong>
            </button>
          ))}
        </details>
      )}
      <h2 className="text-lg font-bold">Estado actual · {day(data.today)}</h2>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold">Anticipos pendientes de recuperar</h3>
          <strong className="block text-3xl">{money(report.savings + report.fund)}</strong>
          <p className="flex justify-between gap-3 text-sm">
            Del ahorro de los socios <strong>{money(report.savings)}</strong>
          </p>
          <p className="flex justify-between gap-3 text-sm">
            De los grupos <strong>{money(report.fund)}</strong>
          </p>
          <p className="text-sm leading-6 text-slate-600">
            La administración ya recibió este dinero. Incluye todos los periodos. Cuando el socio paga, se
            repone el ahorro o el fondo que cubrió la gestión.
          </p>
          {report.savings + report.fund > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold text-emerald-900">
                Ver anticipos por liquidación
              </summary>
              {data.payouts
                .filter((p) => p.savings + p.fund > 0)
                .map((p, i) => (
                  <button
                    key={i}
                    className="flex w-full justify-between gap-3 border-t py-3 text-left text-sm"
                    onClick={() => manage('group', p.groupId)}
                  >
                    <span>
                      {groups.get(p.groupId)} · {monthLabel(p.period)}
                    </span>
                    <strong>{money(p.savings + p.fund)} ›</strong>
                  </button>
                ))}
            </details>
          )}
        </section>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold">Suscripciones individuales</h3>
          <p className="text-sm text-slate-600">
            {report.active} activas · {report.grace.length} en gracia · {report.paused} suspendidas ·{' '}
            {report.expired.length} vencidas
          </p>
          <div className="flex flex-wrap gap-2">
            {['En gracia y próximos 7 días', 'Vencidas'].map((label, i) => (
              <button
                key={label}
                className={
                  'rounded-full px-3 py-2 text-sm font-semibold ' +
                  (expired === (i === 1) ? 'bg-emerald-900 text-white' : 'bg-slate-100')
                }
                aria-pressed={expired === (i === 1)}
                onClick={() => {
                  toggle(i === 1);
                  more(5);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {!accounts.length && (
            <p className="text-sm text-slate-600">
              {expired ? 'No hay suscripciones vencidas.' : 'No hay renovaciones en los próximos siete días.'}
            </p>
          )}
          {accounts.slice(0, limit).map((a) => (
            <button
              key={a.id}
              disabled={!users.has(a.target)}
              onClick={() => manage(a.plan, a.target)}
              className="flex w-full items-center justify-between gap-2 border-t border-slate-100 pt-3 text-left text-sm"
            >
              <span>
                <strong>{users.get(a.target) || 'Cuenta no disponible'}</strong>
                <span className="block text-slate-600">
                  {data.plans.find((p) => p.code === a.plan)?.title}
                </span>
              </span>
              <span className="text-emerald-900">
                {a.ends <= data.today && a.accessUntil > data.today ? 'En gracia · ' : ''}
                {day(a.ends)} ›
              </span>
            </button>
          ))}
          {accounts.length > limit && (
            <button className={secondary} onClick={() => more(limit + 5)}>
              Ver más
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function Reviews({
  data,
  busy,
  submit,
}: {
  data: Data;
  busy: boolean;
  submit: (body: object, message: string) => Promise<boolean>;
}) {
  const [photo, setPhoto] = useState<{ id: string; src: string }>();
  const [error, fail] = useState('');
  const [loading, load] = useState(false);
  async function view(id: string) {
    load(true);
    fail('');
    setPhoto(undefined);
    try {
      const r = await fetch(route + '?proof=' + id, { cache: 'no-store' });
      if (!r.ok) throw Error();
      setPhoto({ id, src: 'data:image/jpeg;base64,' + (await r.json()).photo });
    } catch {
      fail('No se pudo abrir el comprobante. Actualiza el panel.');
    } finally {
      load(false);
    }
  }
  async function decide(item: Data['pending'][number], name: string, approve: boolean) {
    const reason = approve
      ? ''
      : await somaPrompt({
          title: 'Solicitar corrección',
          message: 'El cliente verá este motivo en la aplicación.',
          label: '¿Qué debe corregir?',
          confirmText: 'Devolver comprobante',
        });
    if (!approve && !reason?.trim()) return;
    if (
      approve &&
      !(await somaConfirm({
        title: 'Validar pago y renovar',
        message:
          name +
          ' · ' +
          money(item.cents) +
          ' · ' +
          item.reference +
          '. Confirma que recibiste el dinero. Se registrará el ingreso y se renovará el servicio.',
        confirmText: 'Confirmar ingreso',
      }))
    )
      return;
    if (
      await submit(
        { id: item.id, decision: approve ? 'approve' : 'reject', reason: reason?.trim() ?? '' },
        approve ? 'Pago validado y servicio renovado.' : 'Comprobante devuelto al cliente.',
      )
    )
      setPhoto(undefined);
  }
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h2 className="text-lg font-bold">Comprobantes por revisar · {data.pending.length}</h2>
      {error && <p role="alert">{error}</p>}
      {data.pending.map((item) => {
        const user = data.users.find((u) => u.id === item.target);
        const paused =
          data.events.find((e) => e.target === item.target && e.plan === item.plan)?.action === 'pause';
        const name = user ? formatMemberName(user) + ' · ' + user.cedula : 'Cuenta no disponible';
        return (
          <div key={item.id} className="mt-3 space-y-3 border-t border-amber-200 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 break-words">
                <strong>{name}</strong>
                <p>
                  {data.plans.find((p) => p.code === item.plan)?.title} · {money(item.cents)} por{' '}
                  {period(item.months)}
                </p>
                <p className="text-sm">
                  Referencia {item.reference} ·{' '}
                  {new Date(item.submitted).toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' })}
                </p>
              </div>
              <button
                className={secondary}
                disabled={busy || loading}
                onClick={() => (photo?.id === item.id ? setPhoto(undefined) : view(item.id))}
              >
                {photo?.id === item.id ? 'Cerrar imagen' : 'Revisar comprobante'}
              </button>
            </div>
            {photo?.id === item.id && (
              <>
                <div className="max-h-[65vh] overflow-auto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="mx-auto max-w-full" src={photo.src} alt={'Comprobante de ' + name} />
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    className={primary}
                    disabled={busy || !user || paused}
                    onClick={() => decide(item, name, true)}
                  >
                    {paused ? 'Reactiva la cuenta antes de validar' : 'Validar pago y renovar'}
                  </button>
                  <button className={secondary} disabled={busy} onClick={() => decide(item, name, false)}>
                    Solicitar corrección
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}
