export type ManagementPanel =
  "users" | "groups" | "personal" | "receipts" | "clock" | "services";
export const managementPanels = [
  { id: "users", label: "Usuarios", icon: "people-outline", path: "/admin" },
  {
    id: "groups",
    label: "Grupos",
    icon: "wallet-outline",
    path: "/admin/groups",
  },
  {
    id: "personal",
    label: "Personal",
    icon: "book-outline",
    path: "/admin/personal",
  },
  { id: "services", label: "Servicios", icon: "briefcase-outline", path: "/admin/subscriptions" },
] as const;
export const groupPanels = [
  { id: "prestamos", label: "Préstamos", icon: "cash-outline" },
  { id: "overview", label: "Miembros", icon: "people-outline" },
  { id: "pagos", label: "Caja", icon: "wallet-outline" },
  { id: "reportes", label: "Reportes", icon: "stats-chart-outline" },
  { id: "config", label: "Configuración", icon: "settings-outline" },
] as const;
export function groupTabs(slug: string, loansEnabled: boolean) {
  return groupPanels.filter(item => item.id !== (loansEnabled ? "overview" : "prestamos"))
    .map(item => ({ ...item, path: groupPath(slug, item.id) }));
}
export function groupPath(slug: string, tab: typeof groupPanels[number]["id"], review?: string) {
  const query = new URLSearchParams({ tab });
  if (review) query.set("review", review);
  return `/admin/groups/${encodeURIComponent(slug)}?${query}`;
}

export function cashToolsPath(slug: string, period?: string | null) {
  return groupPath(slug, "pagos") + "&view=tools" + (period && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) ? "&period=" + period : "");
}

export function isCashTools(location: { path?: string; tab: string } | null) {
  return location?.tab === "pagos" && new URLSearchParams(location.path?.split("?")[1]).get("view") === "tools";
}

export function paymentPath(slug: string, member: string, intake?: string) {
  const query = new URLSearchParams({ tab: "pagos", pay: member });
  if (intake) query.set("intake", intake);
  return `/admin/groups/${encodeURIComponent(slug)}?${query}`;
}

export function validManagementPath(path: string) {
  return (
    /^\/admin(?:\?mobileAction=clock)?$/.test(path) ||
    /^\/admin\/(groups|personal|receipt-review|subscriptions)$/.test(path) ||
    path === "/admin/groups?view=manage" ||
    /^\/admin\/(groups|personal)\/[a-zA-Z0-9-]{1,120}(?:\?[^#]*)?$/.test(path)
  );
}
export function managementLocation(url: string, origin: string) {
  try {
    const value = new URL(url);
    if (
      value.origin !== new URL(origin).origin ||
      !validManagementPath(value.pathname + value.search)
    )
      return null;
    const group = /^\/admin\/groups\/([a-zA-Z0-9-]{1,120})$/.exec(
      value.pathname,
    )?.[1];
    const rawTab = value.searchParams.get("tab") || "overview";
    const tab = ["summary", "distribucion"].includes(rawTab)
      ? "reportes"
      : ["fees", "extra-activity", "notificaciones"].includes(
            rawTab,
          )
        ? "pagos"
        : rawTab === "suspension"
          ? "overview"
          : rawTab;
    return {
      path: value.pathname + value.search,
      group,
      tab,
      // Pago de un socio abierto desde la Caja nativa (`?tab=pagos&pay=<id>`).
      pay: value.searchParams.get("pay"),
      review: value.searchParams.get("review"),
      panel: value.pathname.startsWith("/admin/groups")
        ? "groups"
        : value.pathname.startsWith("/admin/personal")
          ? "personal"
          : value.pathname === "/admin/receipt-review"
            ? "receipts"
            : value.pathname === "/admin/subscriptions" ? "services" : "users",
    };
  } catch {
    return null;
  }
}

export function cashSettings(route?: string) {
  const query = new URLSearchParams(route?.split("?")[1]);
  if (query.get("tab") !== "pagos" || query.get("view") !== "tools") return null;
  return query.get("tool") === "fees" ? "fees" : query.get("tool") === "admin" ? "adminFee" : null;
}

export function nativePortfolioSlug(location: ReturnType<typeof managementLocation>) {
  if (!location?.group) return null;
  if (location.tab === "prestamos") return location.group;
  return location.tab === "pagos" && !location.pay && location.review &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(location.review) ? location.group : null;
}

export function nativeSettings(location: ReturnType<typeof managementLocation>) {
  if (!location?.group || (location.tab !== "config" && !cashSettings(location.path))) return null;
  return location.group;
}

export function nativeClosing(location:ReturnType<typeof managementLocation>){
 if(!location?.group)return null;
 const query=new URLSearchParams(location.path.split("?")[1]);
 const id=query.get("member");
 if(id&&["overview","reportes","pagos"].includes(location.tab)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return {slug:location.group,id};
 return location.tab==="reportes"&&query.get("view")==="closeout"?{slug:location.group,id:undefined}:null;
}

export function nativeRoster(location: ReturnType<typeof managementLocation>) {
  if (!location?.group || location.tab !== "overview") return null;
  const query = new URLSearchParams(location.path.split("?")[1]);
  if (query.has("member")) return null;
  return { slug: location.group, profile: query.get("profile") };
}

export function nativeReportSlug(location: ReturnType<typeof managementLocation>) {
  if (!location?.group || location.tab !== "reportes") return null;
  const query = new URLSearchParams(location.path.split("?")[1]);
  return query.has("member") || query.get("view") === "closeout" ? null : location.group;
}

export function groupBackPath(location: ReturnType<typeof managementLocation>) {
  if (!location?.group) return null;
  if (isCashTools(location) && new URLSearchParams(location.path.split("?")[1]).has("tool")) return cashToolsPath(location.group, new URLSearchParams(location.path.split("?")[1]).get("period"));
  if (location.tab === "config" && location.path.includes("&detail=")) return groupPath(location.group, "config");
  if (location.tab === "capital") return cashToolsPath(location.group, new URLSearchParams(location.path.split("?")[1]).get("period"));
  if (isCashTools(location) || location.pay || location.review) return groupPath(location.group, "pagos");
  const query = new URLSearchParams(location.path.split("?")[1]);
  if (location.tab === "reportes" && query.get("view") === "closeout") return groupPath(location.group, "reportes");
  if (query.has("member")) {
    return groupPath(location.group, location.tab === "reportes" || location.tab === "pagos" ? location.tab : "overview");
  }
  if (query.has("profile")) return groupPath(location.group, "overview");
  return null;
}

export function managementBackPath(location: ReturnType<typeof managementLocation>, payFrom: string | null) {
  if (location?.group) {
    if (location.pay && payFrom) return payFrom;
    return groupBackPath(location) ?? "/admin/groups";
  }
  return location?.path.startsWith("/admin/personal/") ? "/admin/personal" : null;
}

/** El listado de Caja tiene su propia ruta, separada del pago y las herramientas. */
export function showsNativeCash(location: { path?: string; group?: string; tab: string; pay: string | null; review?: string | null } | null) {
  return !!location?.group && !isCashTools(location) && !new URLSearchParams(location.path?.split("?")[1]).has("member") && location.tab === "pagos" && !location.pay && !location.review;
}

/** Conserva el formulario al tocar de nuevo su pestaña. Los detalles sí vuelven a la raíz. */
export function samePanel(current: ReturnType<typeof managementLocation>, target: string) {
  return current?.path === target;
}

export function nativePaymentTarget(location: ReturnType<typeof managementLocation>) {
  if (!location?.group || location.tab !== "pagos" || !location.pay) return null;
  const valid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
  const intake = new URLSearchParams(location.path.split("?")[1]).get("intake");
  if (!valid.test(location.pay) || (intake !== null && !valid.test(intake))) return null;
  return { slug: location.group, member: location.pay, initial: intake ?? undefined, key: location.path };
}

export function nativeToolsTarget(location: ReturnType<typeof managementLocation>) {
  if (!location?.group || !isCashTools(location) || location.pay || location.review) return null;
  const query = new URLSearchParams(location.path.split("?")[1]);
  const tool = query.get("tool");
  const cycle = tool === "cycle" || tool === "contributions" || tool === "management" || tool === "activity" ? tool : null;
  if (tool && !cycle && tool !== "events" && tool !== "history") return null;
  return { slug: location.group, cycle, period: query.get("period"), history: tool === "history", events: tool === "events", key: location.path };
}
