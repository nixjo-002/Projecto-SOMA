'use client';

import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import ModuleCard from '@/components/admin/ModuleCard';
import { SettingDialog } from './config/brand';

import { configurationChanges, labels, type Entry } from '@/lib/configHistory';
export { configurationChanges } from '@/lib/configHistory';

export default function ConfigurationHistory({ groupSlug, revision }: { groupSlug: string; revision: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`/api/admin/groups/${groupSlug}/config-history`, { signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error(); setEntries(await response.json()); setError(false); })
      .catch(error => { if (error.name !== 'AbortError') setError(true); });
    return () => controller.abort();
  }, [groupSlug, revision, open]);
  return <>
    <ModuleCard title="Historial de configuración" icon={History} enabled
      description="Quién cambió cada regla del grupo y cuándo, con el antes y el después."
      statusLabel="Registro" actionLabel="Ver cambios" onClick={() => setOpen(true)} />
    {open && <SettingDialog interactive label="Historial de configuración" onClose={() => setOpen(false)}>
    <div className="space-y-2">
      {error ? <p role="alert" className="text-sm text-rose-700">No se pudo cargar el historial.</p> : entries.length === 0 ? <p className="text-sm text-[#4B5A50]">Sin cambios registrados.</p> : entries.map(entry => <details key={entry.id} className="group rounded-2xl bg-[#F6F7F4] p-3.5">
        <summary className="cursor-pointer list-none text-sm text-[#13251A]">
          <span className="font-bold">{labels[entry.section]}</span>
          <span className="block text-xs text-[#4B5A50]">{new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Guayaquil' }).format(new Date(entry.changed_at))} · {entry.actor_name?.trim() && entry.actor_name.trim() !== '-' ? entry.actor_name : 'Sistema'}</span>
        </summary>
        <dl className="mt-3 space-y-2 text-sm">{configurationChanges(entry.previous_config, entry.applied_config).map(change => <div key={change.label} className="flex flex-wrap justify-between gap-2 border-t border-[#E7ECE8] pt-2"><dt className="text-[#4B5A50]">{change.label}</dt><dd><span className="text-[#8A8F87] line-through decoration-1">{change.before}</span> → <span className="font-bold text-[#1E4D2B]">{change.after}</span></dd></div>)}</dl>
      </details>)}
    </div>
    </SettingDialog>}
  </>;
}
