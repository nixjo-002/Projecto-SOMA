import { useState } from 'react';
import { Target, Users, Wallet } from 'lucide-react';

const examples = [
  { label: 'Personal', icon: Wallet, title: 'Mi viaje a la laguna', detail: 'Ahorrado', current: 450, total: 600, symbol: Target },
  { label: 'En grupo', icon: Users, title: 'Ahorro familiar', detail: 'Cuotas de mayo', current: 400, total: 500, symbol: Users },
];

export function ContextualDashboard() {
  const [selected, setSelected] = useState(0);
  const { title, detail, current, total, symbol: SymbolIcon } = examples[selected];
  const percent = (current / total) * 100;

  return (
    <div className="relative mx-auto w-full max-w-xl rounded-[2rem] bg-[#092f29] pb-5 pt-5 text-[#143c2b] shadow-xl shadow-green-950/10">
      <div aria-hidden="true" className="absolute inset-0 rounded-[2rem] bg-[url('/brand/laguna.svg')] bg-top bg-no-repeat bg-size-[100%_auto]" />
      <div role="group" aria-label="Ver ejemplo de ahorro" className="relative mx-auto flex w-fit rounded-full bg-white/95 p-1 text-sm font-semibold">
        {examples.map(({ label, icon: Icon }, index) => (
          <button key={label} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}
            className="flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 hover:bg-green-50 aria-pressed:bg-[#1e4d2b] aria-pressed:text-white">
            <Icon size={16} />{label}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true" className="relative mx-auto mt-[43%] w-[88%] rounded-3xl bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-[#faf1d7] p-2.5 text-[#856015]"><SymbolIcon size={22} /></span>
          <div>
            <p className="text-xs font-medium text-slate-500">Ejemplo de ahorro</p>
            <p className="font-display text-lg font-bold sm:text-xl">{title}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-1 text-sm">
          <span>{detail} <strong>${current}</strong> de ${total}</span>
          <strong>{percent}%</strong>
        </div>
        <div className="mt-2 h-2.5 rounded-full bg-green-100">
          <div className="h-full rounded-full bg-[#27754c] motion-safe:transition-all" style={{ width: percent + '%' }} />
        </div>
      </div>
    </div>
  );
}
