import { useCashStep } from '@/components/ui/CashStep';
import { createContext, useEffect, useEffectEvent, useState } from 'react';
import { CalendarDays, ChevronRight, type LucideIcon } from 'lucide-react';

const sections = [
  { title: 'Cobros del grupo', tone: 'bg-[#E7F2E9] text-[#1E4D2B]' },
  { title: 'Financiamiento', tone: 'bg-[#E6F1F5] text-[#195369]' },
  { title: 'Consultas', tone: 'bg-[#F5ECD3] text-[#755623]' },
] as const;

export type CashTool = {
  section: (typeof sections)[number]['title'];
  label: string;
  title: string;
  icon: LucideIcon;
  onClick: () => void;
  badge?: number;
  on?: boolean;
};

export function CashTools({ tools, month }: { tools: CashTool[]; month?: string }) {
  return (
    <section aria-labelledby="cash-tools-title" className="mx-auto w-full max-w-xl space-y-4 text-[#13251A]">
      <header className="relative isolate overflow-hidden rounded-[22px] bg-[#19472D] px-5 py-4 text-white">
        <div aria-hidden="true" className="absolute -right-12 -top-20 -z-10 h-48 w-48 rounded-full border-[22px] border-white/[0.05] ring-[22px] ring-white/[0.04]" />
        <h2 id="cash-tools-title" className="text-[22px] font-extrabold leading-tight tracking-tight">Herramientas de Caja</h2>
        {month && <p className="mt-2 flex items-center gap-2 text-sm font-medium text-[#E0F2DC]">
          <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-[#F4CF81]" />
          <span className="first-letter:uppercase">{month}</span>
        </p>}
      </header>
      {sections.map(({ title, tone }) => {
        const items = tools.filter(item => item.on && item.section === title);
        if (!items.length) return null;
        return (
          <section key={title}>
            <h3 className="mb-2 px-1 text-sm font-semibold text-[#4B5A50]">{title}</h3>
            <div className="divide-y divide-[#E4E1D6] overflow-hidden rounded-[18px] border border-[#E4E1D6] bg-white">
              {items.map(({ title: action, icon: Icon, badge, onClick }) => (
                <button key={action} type="button" onClick={onClick}
                  className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-base font-semibold leading-snug hover:bg-[#F6F5F0] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1E4D2B] active:bg-[#E7F2E9]">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{action}</span>
                  {!!badge && <span className="rounded-full bg-[#F5ECD3] px-2.5 py-1 text-sm font-bold text-[#755623]">
                    {badge}<span className="sr-only"> solicitudes pendientes</span>
                  </span>}
                  <ChevronRight size={17} className="shrink-0 text-[#7B887D]" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

// Keep the web close button until the installed app acknowledges its back control.
export const NativeCashBack = createContext(false);

export function useCashToolBack(open: boolean, close: () => void, nestedOnly = false) {
  const step = useCashStep();
  const active = open || (nestedOnly && !!step);
  const nested = !!step;
  const [ready, setReady] = useState(false);
  const handleBack = useEffectEvent(step ?? close);
  useEffect(() => {
    if (!active) return;
    const bridge = (window as Window & {
      ReactNativeWebView?: { postMessage: (data: string) => void };
    }).ReactNativeWebView;
    if (!bridge) return;
    const acknowledge = () => setReady(true);
    const back = () => handleBack();
    window.addEventListener('soma.cashReady', acknowledge);
    window.addEventListener('soma.cashBack', back);
    return () => {
      window.removeEventListener('soma.cashReady', acknowledge);
      window.removeEventListener('soma.cashBack', back);
      setReady(false);
      bridge.postMessage(JSON.stringify({ type: 'soma.cashTool', open: false }));
    };
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const bridge = (window as Window & {
      ReactNativeWebView?: { postMessage: (data: string) => void };
    }).ReactNativeWebView;
    bridge?.postMessage(JSON.stringify({ type: 'soma.cashTool', open: true, ...(nested && { nested }) }));
  }, [active, nested]);
  useEffect(() => {
    if (!active || !ready) return;
    document.documentElement.setAttribute('data-cash-native', '');
    return () => document.documentElement.removeAttribute('data-cash-native');
  }, [active, ready]);
  return active && ready;
}
