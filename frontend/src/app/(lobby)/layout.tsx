import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'SOMA | Ahorro personal y en grupo',
  description: 'Organiza tus ingresos, gastos y metas de ahorro con SOMA. Consulta también los aportes, cuotas y préstamos de tu grupo.',
};

export default function LobbyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
