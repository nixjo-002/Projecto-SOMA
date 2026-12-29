import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CashStep } from '@/components/ui/CashStep';
import { mobileDollars as fmt } from '@/lib/mobileDollars';
import { apiErrorMessage } from '@/lib/apiPayloads';
import { fromCents, toCents } from '@/utils/money';
import { OwnerPicker, hasOwner, type Owner } from './OwnerPicker';
import type { Movement } from '../LiquidityDetailModal';

const date = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'short', year: 'numeric' });
const action = 'min-h-11 rounded-xl bg-[#19472D] px-4 text-sm font-bold text-white disabled:opacity-40';

export function OwnerBatch({ groupId, rows, initial, onCancel, onRefresh }: {
  groupId: string; rows: Movement[]; initial?: string; onCancel: () => void; onRefresh: () => void;
}) {
  const [ids, setIds] = useState(() => new Set(initial ? [initial] : []));
  const [review, setReview] = useState(!!initial);
  const [owner, select] = useState<Owner>({});
  const [busy, saving] = useState(false);
  const [error, fail] = useState('');
  const [stale, setStale] = useState(false);
  const selected = rows.filter(m => ids.has(m.id));
  const total = selected.reduce((n, m) => n + toCents(m.amount), 0);
  const pending = selected.reduce((n, m) => n + (m.recoverable === false ? 0 : Math.max(0, toCents(m.amount) - toCents(m.paid_amount))), 0);
  const groups = useMemo(() => {
    const map = new Map<string, Movement[]>();
    for (const row of rows) {
      const key = row.description.trim().toUpperCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(row);
    }
    return [...map.values()];
  }, [rows]);

  function toggle(items: Movement[], checked: boolean) {
    const next = new Set(ids);
    for (const item of items) {
      if (checked) next.add(item.id);
      else next.delete(item.id);
    }
    setIds(next);
  }

  function back() {
    if (busy) return;
    if (stale) return onRefresh();
    if (!review || initial) return onCancel();
    select({});
    fail('');
    setReview(false);
  }

  async function save() {
    if (busy || !selected.length || !hasOwner(owner)) return;
    saving(true);
    try {
      const items = selected.map(m => ({ id: m.id, ownerId: m.owner_id ?? null, paidCents: toCents(m.paid_amount) }));
      const result = await fetch(`/api/admin/groups/${groupId}/liquidity/movements/assign-owner`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...owner, items }),
      });
      const body = await result.json();
      if (result.status === 409) setStale(true);
      if (!result.ok) throw Error(apiErrorMessage(body, 'No se pudo guardar el responsable.'));
      toast.success(body.changed === 0 ? 'Las salidas ya tenían ese responsable.' :
        body.changed === 1 ? 'Responsable actualizado en una salida.' : `Responsable actualizado en ${body.changed} salidas.`);
      onRefresh();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'No se pudo guardar el responsable.');
    } finally { saving(false); }
  }

  const summary = <div aria-live="polite" className="min-w-0 text-sm text-[#19472D]">
    <strong className="block tabular-nums">{selected.length === 1 ? '1 salida' : selected.length + ' salidas'} · {fmt(fromCents(total))}</strong>
    {pending !== total && <span>Por devolver {fmt(fromCents(pending))}</span>}
  </div>;

  function info(m: Movement) {
    return <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm">
      <span className="min-w-0 break-words">
        {review && <strong className="block">{m.description}</strong>}
        <span className="block">{m.owner_name || 'Sin asignar'}</span>
        <span className="text-xs text-slate-500">{date.format(new Date(m.date))}</span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <strong>{fmt(Number(m.amount))}</strong>
        <span className="block text-xs text-slate-600">{m.recoverable === false ? 'Gasto' :
          toCents(m.paid_amount) >= toCents(m.amount) ? 'Devuelto' :
          toCents(m.paid_amount) > 0 ? 'Faltan ' + fmt(fromCents(toCents(m.amount) - toCents(m.paid_amount))) : 'Pendiente'}</span>
      </span>
    </span>;
  }

  return <>
    <CashStep onBack={back} busy={busy}/>
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4">
      <h3 className="text-lg font-bold text-[#19472D]">{review ? 'Asignar responsable' : 'Seleccionar salidas'}</h3>
      <button type="button" disabled={busy} className="min-h-12 text-sm font-bold text-emerald-800" onClick={back}>
        {review && !initial && !stale ? 'Volver' : 'Cancelar'}
      </button>
    </div>
    {review ? <div className="min-h-0 overflow-y-auto p-4">
      <div className="rounded-xl bg-[#EFF4EE] p-3">{summary}</div>
      <fieldset disabled={busy || stale} className="my-4 min-w-0 space-y-3">
        <OwnerPicker groupId={groupId} value={owner} required onChange={v => { select(v); fail(''); }}/>
        <p className="text-sm text-slate-600">Solo cambia el responsable. Se conservan las fechas y los abonos.</p>
        {!stale && <button className={action + ' w-full'} disabled={!hasOwner(owner)} onClick={save}>
          {busy ? 'Guardando…' : 'Guardar responsable'}
        </button>}
      </fieldset>
      {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
      {stale && <button onClick={onRefresh} className={action}>Actualizar salidas</button>}
      <ul className="divide-y divide-slate-100">{selected.map(m => <li key={m.id} className="py-3">{info(m)}</li>)}</ul>
    </div> : <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {groups.map(items => {
          const all = items.every(m => ids.has(m.id));
          const label = items[0].description;
          return <section key={items[0].id} className="border-b border-slate-100 py-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="min-w-0 break-words font-semibold">{label}</h4>
              {items.length > 1 && <button className="min-h-11 shrink-0 text-sm font-bold text-emerald-800"
                aria-label={(all ? 'Desmarcar ' : 'Seleccionar ') + label} onClick={() => toggle(items, !all)}>
                {all ? 'Desmarcar' : 'Todas (' + items.length + ')'}
              </button>}
            </div>
            {items.map(m => <label key={m.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg p-2 has-checked:bg-[#EFF4EE]">
              <input type="checkbox" className="size-5 shrink-0 accent-[#19472D]" checked={ids.has(m.id)}
                onChange={e => toggle([m], e.target.checked)} />
              {info(m)}
            </label>)}
          </section>;
        })}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 p-4">
        {summary}
        <button className={action} disabled={!selected.length} onClick={() => setReview(true)}>Continuar</button>
      </div>
    </>}
  </>;
}
