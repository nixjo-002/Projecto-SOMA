import { describe, expect, it } from "vitest";
import { nativeSettings, nativeRoster, nativeReportSlug, nativeToolsTarget, nativePaymentTarget, groupTabs, cashToolsPath, samePanel, cashSettings, nativePortfolioSlug, groupBackPath, groupPath, managementBackPath, managementLocation, paymentPath, validManagementPath } from "./management";
const origin = "https://bancasoma.online";
describe("management navigation", () => {
  it("returns to the inbox or the group cash board according to the payment origin", () => {
    const cash = "/admin/groups/sol?tab=pagos";
    const inbox = "/admin/receipt-review";
    const at = (path: string) => managementLocation(origin + path, origin);
    for (const tab of ["overview", "pagos", "reportes"] as const) {
      const parent = groupPath("sol", tab);
      expect(managementBackPath(at(parent + "&member=123"), null)).toBe(parent);
    }
    const payment = at(paymentPath("sol", "member", "receipt"));
    expect(managementBackPath(payment, inbox)).toBe(inbox);
    expect(managementBackPath(payment, null)).toBe(cash);
    expect(managementBackPath(at(cash + "&review=loan"), null)).toBe(cash);
    expect(managementBackPath(at(cash), null)).toBe("/admin/groups");
  });
  it("keeps the correct section when a group member profile opens", () => {
    expect(
      managementLocation(
        `${origin}/admin/groups/soma-2026?tab=overview&profile=member-1`,
        origin,
      ),
    ).toEqual({
      path: "/admin/groups/soma-2026?tab=overview&profile=member-1",
      group: "soma-2026",
      tab: "overview",
      pay: null,
      review: null,
      panel: "groups",
    });
  });
  it("shows the native cash board unless a payment is open", async () => {
    const { showsNativeCash } = await import("./management");
    const at = (path: string) => managementLocation(origin + path, origin);
    expect(showsNativeCash(at("/admin/groups/soma-2026?tab=pagos"))).toBe(true);
    expect(showsNativeCash(at("/admin/groups/soma-2026?tab=pagos&pay=0f0e7c6a-1111-4222-8333-444455556666"))).toBe(false);
    expect(showsNativeCash(at("/admin/groups/soma-2026?tab=overview"))).toBe(false);
    expect(showsNativeCash(at("/admin/groups/soma-2026?tab=pagos&review=loan"))).toBe(false);
    expect(showsNativeCash(at("/admin/groups"))).toBe(false);
  });
  it("detects group tabs and personal account details", () => {
    expect(
      managementLocation(`${origin}/admin/groups/soma-2026?tab=pagos`, origin)
        ?.tab,
    ).toBe("pagos");
    expect(
      managementLocation(`${origin}/admin/personal/member-1`, origin)?.panel,
    ).toBe("personal");
    expect(
      managementLocation(`${origin}/admin/receipt-review`, origin)?.panel,
    ).toBe("receipts");
  });
  it("distinguishes the native group directory from group administration", () => {
    expect(validManagementPath("/admin/groups?view=manage")).toBe(true);
    expect(validManagementPath("/admin/groups?view=https://other.example")).toBe(false);
    expect(managementLocation(`${origin}/admin/groups?view=manage`, origin)?.panel).toBe("groups");
  });
  it("rejects other hosts, login screens and arbitrary API paths", () => {
    expect(
      managementLocation("https://other.example/admin", origin),
    ).toBeNull();
    expect(managementLocation(`${origin}/login`, origin)).toBeNull();
    expect(validManagementPath("/api/admin/users")).toBe(false);
    expect(validManagementPath("//other.example")).toBe(false);
  });
});

it("conserva el comprobante elegido al pasar al panel de pago", () => {
  const url = new URL(paymentPath("sol", "ana", "segundo"), origin);
  expect(managementLocation(url.href, origin)).toMatchObject({ group: "sol", tab: "pagos", pay: "ana" });
  expect(url.searchParams.get("intake")).toBe("segundo");
  expect(paymentPath("sol", "ana")).toBe("/admin/groups/sol?tab=pagos&pay=ana");
});

it("ambos roles vuelven a la pestaña de origen sin abrir el directorio global del socio", () => {
  const at = (path: string) => managementLocation(origin + path, origin);
  const review = at(groupPath("sol", "pagos", "a&tab=config"));
  expect(review?.review).toBe("a&tab=config");
  expect(groupBackPath(review)).toBe(groupPath("sol", "pagos"));
  const profile = at(groupPath("sol", "overview") + "&profile=ana");
  expect(groupBackPath(profile)).toBe(groupPath("sol", "overview"));
  expect(managementBackPath(profile, null)).toBe(groupBackPath(profile));
  expect(groupBackPath(at(groupPath("sol", "config")))).toBeNull();
});

it("abre herramientas y capital sin perder la Caja del grupo", async () => {
  const { showsNativeCash } = await import("./management");
  const at = (path: string) => managementLocation(origin + path, origin);
  const tools = cashToolsPath("sol");
  const march = cashToolsPath("sol", "2027-03");
  expect(march).toBe(tools + "&period=2027-03");
  expect(groupBackPath(at("/admin/groups/sol?tab=capital&period=2027-03"))).toBe(march);
  expect(cashToolsPath("sol", "cycle")).toBe(tools);
  expect(tools).toBe("/admin/groups/sol?tab=pagos&view=tools");
  expect(showsNativeCash(at(tools))).toBe(false);
  expect(showsNativeCash(at(groupPath("sol", "pagos")))).toBe(true);
  for (const path of [tools, "/admin/groups/sol?tab=capital"]) {
    const parent = path === tools ? groupPath("sol", "pagos") : tools;
    expect(groupBackPath(at(path))).toBe(parent);
    expect(managementBackPath(at(path), null)).toBe(parent);
  }
});

it("preserves the active tab but lets members and payments return to their list", () => {
  const panel = groupPath("sol", "overview");
  const at = (path: string) => managementLocation(origin + path, origin);
  expect(samePanel(at(panel), panel)).toBe(true);
  expect(samePanel(at(panel + "&profile=ana"), panel)).toBe(false);
  expect(samePanel(at(paymentPath("sol", "ana")), groupPath("sol", "pagos"))).toBe(false);
  expect(samePanel(at(panel), groupPath("luna", "overview"))).toBe(false);
});

it("opens the native services panel only on its exact route", () => {
  expect(managementLocation(origin + "/admin/subscriptions", origin)?.panel).toBe("services");
  expect(validManagementPath("/admin/subscriptions/proof")).toBe(false);
});

it("reserva el primer destino para préstamos solo si el grupo los utiliza", () => {
  expect(groupTabs("sol", true).map(t => t.id)).toEqual(["prestamos", "pagos", "reportes", "config"]);
  expect(groupTabs("sol", false).map(t => t.id)).toEqual(["overview", "pagos", "reportes", "config"]);
  const url = groupPath("sol", "prestamos");
  expect(managementLocation(origin + url, origin)?.tab).toBe("prestamos");
});

it("abre el pago nativo con el comprobante correcto", () => {
  const member = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const intake = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
  const at = (path: string) => nativePaymentTarget(managementLocation(origin + path, origin));
  expect(at(paymentPath("sol", member, intake))).toMatchObject({ slug: "sol", member, initial: intake });
  expect(at(paymentPath("sol", member, "inválido"))).toBeNull();
  expect(at(groupPath("sol", "pagos"))).toBeNull();
});

it("el menú y los eventos son nativos y vuelven al mes seleccionado", () => {
  const menu = "/admin/groups/sol?tab=pagos&view=tools&period=2026-06";
  const at = (path: string) => managementLocation(origin + path, origin);
  expect(nativeToolsTarget(at(menu))).toMatchObject({ slug: "sol", period: "2026-06", events: false });
  expect(nativeToolsTarget(at(menu + "&tool=events"))?.events).toBe(true);
  expect(nativeToolsTarget(at(menu + "&tool=history"))?.history).toBe(true);
  for (const tool of ["cycle", "contributions", "management", "activity"]) expect(nativeToolsTarget(at(menu + "&tool=" + tool))?.cycle).toBe(tool);
  expect(nativeToolsTarget(at(menu + "&tool=fees"))).toBeNull();
  for (const tool of ["history", "events", "admin", "fees", "activity", "cycle"]) {
    expect(groupBackPath(at(menu + "&tool=" + tool))).toBe(menu);
  }
  expect(groupBackPath(at(menu))).toBe(groupPath("sol", "pagos"));
});

it("abre Reportes nativo sin interceptar la ficha ni el cierre anual", () => {
  const root = groupPath("sol", "reportes");
  const at = (suffix: string) => managementLocation(origin + root + suffix, origin);
  expect(nativeReportSlug(at(""))).toBe("sol");
  expect(nativeReportSlug(at("&member=abc"))).toBeNull();
  expect(nativeReportSlug(at("&view=closeout"))).toBeNull();
  expect(groupBackPath(at("&view=closeout"))).toBe(root);
});

it("abre la lista y la cuenta en Miembros y reserva el detalle de liquidación", () => {
  const path = groupPath("sol", "overview");
  const id = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const at = (q: string) => managementLocation(origin + path + q, origin);
  expect(nativeRoster(at(""))).toEqual({ slug: "sol", profile: null });
  expect(nativeRoster(at("&profile=" + id))?.profile).toBe(id);
  expect(nativeRoster(at("&member=" + id))).toBeNull();
  expect(groupBackPath(at("&member=" + id))).toBe(path);
});

it("vuelve al panel nativo desde los detalles especializados de configuración", () => {
  const path = groupPath("sol", "config");
  expect(nativeSettings(managementLocation(origin + path, origin))).toBe("sol");
  for (const detail of ["welcome", "family", "notifications"]) {
    const location = managementLocation(origin + path + "&detail=" + detail, origin);
    expect(nativeSettings(location)).toBe("sol");
    expect(groupBackPath(location)).toBe(path);
  }
});

it("abre las reglas desde Caja y conserva el mes al volver", () => {
 const menu=cashToolsPath("sol","2027-03");
 for(const [tool,id] of [["fees","fees"],["admin","adminFee"]]){
  const path=menu+"&tool="+tool;
  const location=managementLocation(origin+path,origin);
  expect(nativeSettings(location)).toBe("sol");
  expect(cashSettings(path)).toBe(id);
  expect(groupBackPath(location)).toBe(menu);
 }
});
it("abre una revisión de préstamo desde Caja y vuelve a Caja",()=>{
 const location=managementLocation(origin+groupPath("sol","pagos","12345678-1234-1234-1234-123456789012"),origin);
 expect(nativePortfolioSlug(location)).toBe("sol");
 expect(groupBackPath(location)).toBe(groupPath("sol","pagos"));
 expect(nativePortfolioSlug(managementLocation(origin+groupPath("sol","pagos","bad"),origin))).toBeNull();
});
