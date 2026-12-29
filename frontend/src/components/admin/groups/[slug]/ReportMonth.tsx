import { useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';

export default function ReportMonth({ year, month, choose }: { year: number; month: number; choose: (index: number) => void }) {
  const [open, toggle] = useState(false);
  const change = (index: number) => { choose(index); toggle(false); };
  const names = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return <div>
    <div className="flex items-center justify-between">
      <button className="grid size-11 place-items-center disabled:opacity-25" disabled={!month} aria-label="Mes anterior" onClick={() => change(month - 1)}><ArrowLeft size={19}/></button>
      <button aria-expanded={open} onClick={() => toggle(!open)} className="flex min-h-11 items-center gap-2 font-display text-lg font-bold">
        {names[month]} {year}<ChevronDown size={16} className={open ? 'rotate-180' : ''}/>
      </button>
      <button className="grid size-11 place-items-center disabled:opacity-25" disabled={month === 11} aria-label="Mes siguiente" onClick={() => change(month + 1)}><ArrowRight size={19}/></button>
    </div>
    {open && <div className="grid grid-cols-4 gap-1 rounded-2xl bg-white p-2">
      {names.map((name, index) => <button key={name} aria-label={name} aria-pressed={index === month} onClick={() => change(index)}
        className="min-h-11 rounded-xl text-sm font-bold aria-pressed:bg-[#19472D] aria-pressed:text-white">{name.slice(0, 3)}</button>)}
    </div>}
  </div>;
}
