import type { Renewal } from "./renewals";
export type ServiceCatalog = {
  plans: Renewal[];
  home?: { reminders: number | null; deliveries: { open: number; next: string | null } | null };
  identity?: import("../business/panelIdentity").PanelIdentity | null;
  shopId?: string | null;
  shopName?: string | null;
  offers?: Renewal[];
  today: string;
  access?: { personal: boolean; business: boolean };
};
export function availableModules(
  catalog: ServiceCatalog | undefined,
  groups: number,
  managed: number,
  offline: boolean,
  savedFinance: boolean,
) {
  const active = (codes: string[]) =>
    catalog?.plans.some(
      (p) =>
        codes.includes(p.plan) &&
        !p.paused &&
        p.previous !== "0" &&
        (p.accessUntil ?? p.ends ?? "") > catalog.today,
    ) ?? false;
  return {
    grupos: groups > 0 || managed > 0,
    finanzas: offline ? savedFinance : (catalog?.access?.personal ?? active(["personal"])),
    negocio: !offline && (catalog?.access?.business ?? active(["business", "web"])),
  };
}
export const mainTabs = [
  ["index", "Inicio", "home-outline", "home"],
  ["grupos", "Grupos", "people-outline", "people"],
  ["finanzas", "Finanzas", "wallet-outline", "wallet"],
  ["negocio", "Mi negocio", "storefront-outline", "storefront"],
  ["perfil", "Perfil", "person-outline", "person"],
] as const;
export function visibleTabs(modules: ReturnType<typeof availableModules>) {
  return mainTabs.filter(([id]) => id === "index" || id === "perfil" || modules[id]);
}
