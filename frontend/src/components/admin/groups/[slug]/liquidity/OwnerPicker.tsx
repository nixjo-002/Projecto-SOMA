import { useEffect, useState } from 'react';
import { UserPlus, UserRound } from 'lucide-react';
import { apiErrorMessage } from '@/lib/apiPayloads';

type Person = { name: string; id: string; external: boolean };
export type Owner = { memberId?: string; externalId?: string; externalName?: string };
export const hasOwner = (value: Owner) => !!(value.memberId || value.externalId || value.externalName?.trim());

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const input = 'min-h-11 w-full rounded-xl bg-white px-3 text-base ring-1 ring-slate-300 focus:ring-2 focus:ring-emerald-600';

export function OwnerPicker({ groupId, value, onChange, required }: {
  groupId: string; value: Owner; onChange: (owner: Owner) => void; required: boolean;
}) {
  const [people, setPeople] = useState<Person[]>([]);
  const [query, search] = useState('');
  const [open, show] = useState(false);
  const [state, status] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, reload] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`/api/admin/groups/${groupId}/liquidity/owners`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw Error();
        const data: Person[] = await response.json();
        if (!controller.signal.aborted) {
          setPeople(data.filter(p => p.name));
          status('ready');
        }
      }).catch(() => { if (!controller.signal.aborted) status('error'); });
    return () => controller.abort();
  }, [groupId, open, retry]);
  const selected = people.find(p => p.id === (p.external ? value.externalId : value.memberId));
  const matches = people.filter(p => normalize(query).split(/\s+/).every(word => normalize(p.name).includes(word)));
  return <div className="space-y-2 text-sm text-slate-700">
    <div className="flex items-center justify-between gap-2">
      <strong>A nombre de{!required && ' (opcional)'}</strong>
      {(open || value.externalName !== undefined || selected) && <button type="button" className="py-2 font-semibold text-emerald-800"
        onClick={() => { show(false); search(''); onChange({}); }}>{open ? 'Cancelar' : 'Quitar'}</button>}
    </div>
    {value.externalName !== undefined ?
      <input autoFocus aria-label="Nombre de la persona externa" placeholder="Nombre de la persona externa" className={input}
        maxLength={100} value={value.externalName} onChange={e => onChange({externalName: e.target.value})} /> :
      !open ? <button type="button" onClick={() => show(true)} className={input + ' flex items-center gap-2 text-left'}>
        <UserRound size={17} className="shrink-0 text-emerald-800" />
        <span className="min-w-0 break-words">{selected ? selected.name + (selected.external ? ' · Externo' : '') : 'Elegir persona'}</span>
      </button> :
      <>
        <input autoFocus className={input} aria-label="Buscar persona" placeholder="Buscar por nombre o apellido" value={query}
          onChange={e => search(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} />
        {state === 'error' ? <button type="button" onClick={() => { status('loading'); reload(retry + 1); }}>No se pudo cargar. Reintentar</button> :
          state === 'loading' ? <p>Cargando personas…</p> : <>
            <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto">
              {matches.map(p => <button key={p.id} type="button" className="block min-h-11 w-full break-words px-2 text-left hover:bg-emerald-50"
                onClick={() => { onChange(p.external ? {externalId:p.id} : {memberId:p.id}); show(false); search(''); }}>
                {p.name}{p.external && <span className="text-xs text-slate-500"> · Externo</span>}
              </button>)}
              {!matches.length && <p className="py-2">Sin coincidencias</p>}
            </div>
            <button type="button" className="flex min-h-11 items-center gap-2 font-semibold text-emerald-800"
              onClick={() => { onChange({externalName:query.trim()}); show(false); }}><UserPlus size={17}/>Nueva persona externa</button>
          </>}
      </>}
  </div>;
}

export function AssignOwner({ groupId, movementId, onSaved }: { groupId: string; movementId: string; onSaved: () => void }) {
  const [owner, select] = useState<Owner>({});
  const [busy, saving] = useState(false);
  const [error, fail] = useState('');
  async function assign() {
    saving(true);
    try {
      const result = await fetch(`/api/admin/groups/${groupId}/liquidity/movements/${movementId}/owner`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(owner),
      });
      if (!result.ok) throw Error(apiErrorMessage(await result.json(), 'No se pudo asignar.'));
      onSaved();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'No se pudo asignar.');
    } finally { saving(false); }
  }
  return <details>
    <summary className="cursor-pointer py-2 text-sm font-semibold text-emerald-800">Asignar responsable</summary>
    <fieldset disabled={busy} className="min-w-0 space-y-2">
      <OwnerPicker groupId={groupId} value={owner} onChange={v => { select(v); fail(''); }} required />
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="button" className="min-h-11 w-full rounded-xl bg-[#19472D] text-sm font-bold text-white disabled:opacity-50"
        disabled={!hasOwner(owner)} onClick={assign}>{busy ? 'Guardando…' : 'Guardar responsable'}</button>
    </fieldset>
  </details>;
}
