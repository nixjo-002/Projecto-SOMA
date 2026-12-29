import { ChevronRight, type LucideIcon } from 'lucide-react';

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

export function CashTools({ tools }: { tools: CashTool[] }) {
  return (
    <section aria-labelledby="cash-tools-title" className="mx-auto w-full max-w-xl space-y-5 text-[#13251A]">
      <h2 id="cash-tools-title" className="text-2xl font-extrabold tracking-tight">Herramientas de Caja</h2>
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
