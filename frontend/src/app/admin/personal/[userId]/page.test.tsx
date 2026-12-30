// @vitest-environment jsdom
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";
import Page from "./page";
import MemberPage from "@/app/(user)/dashboard/personal/page";

vi.mock("@/components/admin/Sidebar", () => ({ default: () => null }));
vi.mock("next/link", () => ({
  default: ({ children, href }: React.PropsWithChildren<{ href: string }>) => <a href={href}>{children}</a>,
}));

const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit" }).format(new Date());

const interestOn = {
  settings: { enabled: true, effectiveRate: 0.0475, annualRate: 0.046496, dayBasis: 360, includeGroupCapital: true, startOn: "2026-10-19", accountLabel: "Cuenta de interés flexible" },
  rateLabel: "4,75 % efectiva → 4,6496 % nominal / 360",
  summary: {
    monthTotal: 1.24, yearTotal: 1.24, lifetimeTotal: 1.24, accrualCount: 2,
    last: null,
    next: { accrualOn: "2026-10-21", days: 1, estimatedAmount: 0.62, baseBalance: 4763.55, postsAt: "2026-10-22 00:30" },
  },
  accruals: [
    { id: "a2", accrualOn: "2026-10-20", days: 1, personalBalance: 2671.13, groupCapital: 2090.56, baseBalance: 4761.69, annualRate: 0.0466, dayBasis: 360, computedAmount: 0.62, bankAmount: null, recordedAmount: 0.62, estimated: false },
    { id: "a1", accrualOn: "2026-10-19", days: 1, personalBalance: 2671.13, groupCapital: 2089.94, baseBalance: 4761.07, annualRate: 0.0466, dayBasis: 360, computedAmount: 0.62, bankAmount: 0.63, recordedAmount: 0.63, estimated: true },
  ],
  upcomingHolidays: [{ date: "2026-11-02", name: "Día de Difuntos" }],
};
const interestOff = { ...interestOn, settings: { ...interestOn.settings, enabled: false, startOn: null }, summary: { ...interestOn.summary, next: null, accrualCount: 0, monthTotal: 0, yearTotal: 0, lifetimeTotal: 0 }, accruals: [] };

const projection = {
  baseBalance: 4761.07, personalBalance: 2681.13, groupCapital: 2079.94, effectiveRate: 0.0475, annualRate: 0.046496, dayBasis: 360,
  monthlyDeposit: 0, fromDate: "2026-10-19",
  months: [
    { month: "2026-10", interest: 9.87, endBalance: 4770.94, businessDays: 10, partial: true },
    { month: "2026-11", interest: 16.7, endBalance: 4787.64, businessDays: 19, partial: false },
    { month: "2026-12", interest: 21.08, endBalance: 4808.72, businessDays: 22, partial: false },
  ],
  totalInterest: 47.65, endBalance: 4808.72, holidaysKnownUntil: "2027-01-01", approximate: true,
};

const baseData = {
  profile: { can_view_soma_fund: false, first_name: "Nixon", middle_name: "José", last_name: "Andrade", second_last_name: "Velez", opening_balance: "100" },
  month,
  interest: interestOn as unknown,
  summary: { personal_balance: 100, linked_capital: 200, balance: 300, income: "30", loan_recovered: "10", expense: "5", loaned: "24", pending_expenses: "5" },
  transactions: [
    { id: "t", kind: "expense", amount: "5", occurred_on: "2026-09-01", description: "Luz pagada", obligation_id: "o" },
    { id: "ti", kind: "income", amount: "0.62", occurred_on: "2026-10-20", description: "Interés cuenta de interés flexible", notes: "Saldo base $4.761,07 · 1 día", interest_accrual_id: "a2", interest_days: 1 },
  ],
  categories: [],
  linked_groups: [{ id: "g1", name: "Grupo 2026", capital_available: 200 }],
  descriptions: [],
  obligations: [{ id: "o", kind: "expense", frequency: "monthly", amount: "5", description: "Luz", due_on: "2020-01-01", reminder_due: true }],
  loans: [{ id: "l", borrower_name: "María López", description: "Préstamo", original_amount: "24", outstanding_amount: "14", lent_on: "2026-01-01", reminder_due: false, payments: [{ id: "p", amount: "10", paid_on: "2026-02-01" }] }],
};

const matricula = { id: "p1", kind: "expense", amount: "300", planned_on: "2099-11-30", description: "Matrícula", status: "planned" };
const sueldo = { id: "p2", kind: "income", amount: "500", planned_on: "2099-12-15", description: "Sueldo", status: "planned" };
const planning = {
  today: "2099-10-29", until: "2099-12-15", maxUntil: "2104-12-31",
  personalBalance: 100, plannedExpense: 300, plannedIncome: 500, available: -200, projectedWithoutInterest: 300,
  interest: { enabled: true, included: true, effectiveRate: 0.0475, groupCapital: 0, fromDate: "2099-10-30", total: 0.9, approximate: false },
  endBalance: 300.9,
  lowest: { date: "2099-11-30", balance: -199.6 },
  firstShortfall: { date: "2099-11-30", balance: -199.6 },
  events: [
    { id: "payment:o:2020-01-01", source: "payment", refId: "o", description: "Luz", actionable: true, frequency: "monthly", plannedOn: "2020-01-01", appliedOn: "2099-10-29", overdue: true, kind: "expense", amount: 5, interestBefore: 0, balanceAfter: 95 },
    { id: "payment:o:2099-11-01", source: "payment", refId: "o", description: "Luz", actionable: false, frequency: "monthly", plannedOn: "2099-11-01", appliedOn: "2099-11-01", overdue: false, kind: "expense", amount: 5, interestBefore: 0, balanceAfter: 90 },
    { id: "plan:p1", source: "plan", refId: "p1", description: "Matrícula", actionable: true, plannedOn: "2099-11-30", appliedOn: "2099-11-30", overdue: false, kind: "expense", amount: 300, interestBefore: 0.4, balanceAfter: -199.6 },
    { id: "plan:p2", source: "plan", refId: "p2", description: "Sueldo", actionable: true, plannedOn: "2099-12-15", appliedOn: "2099-12-15", overdue: false, kind: "income", amount: 500, interestBefore: 0, balanceAfter: 300.4 },
  ],
  points: [{ date: "2099-10-29", balance: 100 }, { date: "2099-11-30", balance: -199.6 }, { date: "2099-12-15", balance: 300.4 }],
  months: [
    { month: "2099-11", income: 0, expense: 300, interest: 0.4, endBalance: -199.6 },
    { month: "2099-12", income: 500, expense: 0, interest: 0.5, endBalance: 300.9 },
  ],
};

let current: typeof baseData & { plans?: unknown[] | null; goals?: unknown };
const posts = () => vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method && options.method !== "GET");

beforeEach(() => {
  current = baseData;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (String(url).endsWith("/groups") ? [] : String(url).includes("/interest/projection") ? projection : String(url).includes("/plans/projection") ? planning : String(url).includes("?month=") ? current : {}),
    })),
  );
});

const open = async () => {
  render(<Page params={Promise.resolve({ userId: "u" })} />);
  await screen.findByText("Andrade Velez - Nixon José");
};
const goTo = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("gestión personal: resumen", () => {
  it("muestra el nombre completo y el total bajo gestión con su desglose", async () => {
    await open();
    expect(screen.getByText("Total bajo gestión")).toBeInTheDocument();
    expect(screen.getByText(/Dinero propio/)).toBeInTheDocument();
    expect(screen.getByText(/Grupos gestionados/)).toBeInTheDocument();
    expect(screen.queryByText(/Fondos de SOMA/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/300,00/).length).toBeGreaterThan(0);
  });

  it("sigue funcionando si el interés no se pudo cargar (interest: null)", async () => {
    current = { ...baseData, interest: null };
    await open();
    expect(screen.getByText("Total bajo gestión")).toBeInTheDocument();
    goTo("Interés");
    expect(screen.getByText("El interés no está disponible")).toBeInTheDocument();
  });

  it("ya no ofrece planificación recurrente ni presupuestos (funciones sin uso retiradas)", async () => {
    await open();
    expect(screen.queryByText(/Recurrentes/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Presupuesto por categoría/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Panorama proyectado/)).not.toBeInTheDocument();
  });
});

describe("gestión personal: requiere atención y movimientos anotados a mano", () => {
  it("como en la app, avisa los planes cuya fecha llegó y los ingresos por recibir", async () => {
    current = {
      ...baseData,
      plans: [{ id: "p9", kind: "expense", amount: "20", planned_on: "2020-02-01", description: "Gas", status: "planned" }],
      obligations: [...baseData.obligations, { id: "oi", kind: "income", frequency: "monthly", amount: "450", description: "Arriendo del local", due_on: "2020-01-05", reminder_due: true }],
    } as typeof current;
    await open();
    expect(screen.getByText("Gas")).toBeInTheDocument();
    expect(screen.getByText("Arriendo del local")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ya lo recibí" })).toHaveLength(1);
  });

  it("un movimiento anotado a mano se elimina con confirmación; lo demás no se puede", async () => {
    current = { ...baseData, transactions: [{ id: "m1", kind: "expense", amount: "12", occurred_on: "2026-10-03", description: "Farmacia", can_void: true }, ...baseData.transactions] } as typeof current;
    await open();
    goTo("Movimientos");
    expect(screen.queryByRole("button", { name: /Eliminar Luz pagada/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Eliminar Farmacia/ })[0]);
    expect(screen.getByText("¿Eliminar movimiento?")).toBeInTheDocument();
    expect(screen.getByText(/Tu saldo en banco subirá/)).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Sí, eliminar" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/admin/personal/u/transactions/m1/void", expect.objectContaining({ method: "POST" })));
  });
});

describe("gestión personal: Fondos de SOMA", () => {
  it("sin permiso del titular oculta la pestaña aunque administre grupos", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Fondos de SOMA" })).not.toBeInTheDocument();
  });

  it("lista las multas del fondo con el socio completo, el concepto y el saldo", async () => {
    current = {
      ...baseData,
      profile: { ...baseData.profile, can_view_soma_fund: true },
      soma_fund_movements: [
        { id: "v:1", day: "2026-02-19", at: "2026-02-19T10:00:00.000", amount: 9.75, memberName: "Pérez Gómez - Ana María", chargeType: "fee", via: "payment", groupId: "g1", groupName: "Grupo 2026", balanceAfter: 9.75 },
        { id: "t:2", day: "2026-05-22", at: "2026-05-22T10:00:00.000", amount: 12, memberName: "Ruiz Mora - Luis Alberto", chargeType: "loan_interest", via: "savings", groupId: "g1", groupName: "Grupo 2026", balanceAfter: 21.75 },
      ],
    } as typeof current;
    await open();
    goTo("Fondos de SOMA");
    expect(screen.getByText("Pérez Gómez - Ana María")).toBeInTheDocument();
    expect(screen.getByText(/Multa de préstamo · Grupo 2026 .* con su ahorro/)).toBeInTheDocument();
    expect(screen.getAllByText(/21,75/).length).toBeGreaterThan(0);
  });
});

describe("gestión personal: pagos por realizar (Agenda de Planificar)", () => {
  it("pide confirmación antes de descontar un pago y no envía nada hasta confirmar", async () => {
    await open();
    goTo("Planificar");
    fireEvent.click(await screen.findByRole("button", { name: /Ya pagué/ }));
    expect(screen.getByText(/se descontarán/)).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Sí, ya pagué" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "/api/admin/personal/u/obligations/o/confirm",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ dueOn: "2020-01-01" }) }),
    ));
  });

  it("pide confirmación antes de eliminar un pendiente y envía solo el vencimiento elegido", async () => {
    await open();
    goTo("Planificar");
    fireEvent.click(await screen.findByRole("button", { name: "Detener serie: Luz" }));
    expect(screen.getByText("Eliminar pago pendiente")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(posts()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Detener serie: Luz" }));
    fireEvent.click(screen.getByRole("button", { name: "Eliminar pendiente" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "/api/admin/personal/u/obligations/o/deactivate",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ dueOn: "2020-01-01" }) }),
    ));
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/confirm"))).toBe(false);
  });

  it("como en la app, la agenda muestra el vencimiento actual del pago que se repite, atrasado, y se confirma uno a la vez", async () => {
    current = { ...baseData, plans: [] };
    await open();
    goTo("Planificar");
    await screen.findByText("Luz");
    expect(screen.getAllByText("Luz")).toHaveLength(1);
    expect(screen.getByText(/Por pagar · cada mes/)).toBeInTheDocument();
    expect(screen.getByText(/Atrasado/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Ya pagué/ })).toHaveLength(1);
  });
});

describe("gestión personal: me deben", () => {
  it("muestra el avance de la recuperación y el estado del recordatorio", async () => {
    await open();
    goTo("Me deben");
    expect(screen.getByText("María López")).toBeInTheDocument();
    expect(screen.getByText("Sin recordatorio pendiente")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "42");
  });
});

describe("gestión personal: interés diario", () => {
  it("si está desactivado ofrece activarlo y envía el ajuste elegido", async () => {
    current = { ...baseData, interest: interestOff };
    await open();
    goTo("Interés");
    expect(screen.getByText(/Desactivado\. Actívalo/)).toBeInTheDocument();
    // Antes de guardar muestra qué nominal se aplicará con la efectiva escrita.
    expect(screen.getByText("4,6496 %")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Activar interés diario" }));
    await waitFor(() => {
      const put = posts().find(([url, options]) => String(url).endsWith("/interest") && options?.method === "PUT");
      expect(put).toBeTruthy();
      const body = JSON.parse(String(put![1]!.body));
      // Se envía la EFECTIVA del tarifario; el backend deriva la nominal.
      expect(body).toMatchObject({ enabled: true, effectiveRate: 0.0475, dayBasis: 360, includeGroupCapital: true });
      expect(body.annualRate).toBeUndefined();
      expect(body.startOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  it("muestra el próximo interés, su cálculo y el historial con la base de cada día", async () => {
    await open();
    goTo("Interés");
    expect(screen.getByText("Cómo se calculará el próximo")).toBeInTheDocument();
    expect(screen.getByText("Historial de interés")).toBeInTheDocument();
    expect(screen.getAllByText(/base \$4\.761,07/).length).toBeGreaterThan(0);
    expect(screen.getByText("Estimado")).toBeInTheDocument();
    expect(screen.getByText("Día de Difuntos")).toBeInTheDocument();
  });

  it("concilia un día con el monto que acreditó el banco", async () => {
    await open();
    goTo("Interés");
    fireEvent.click(screen.getAllByRole("button", { name: /Conciliar el interés del/ })[0]);
    const input = await screen.findByPlaceholderText("0,00");
    fireEvent.change(input, { target: { value: "0,63" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      expect.stringMatching(/\/interest\/accruals\/a[12]\/reconcile$/),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ bankAmount: 0.63 }) }),
    ));
  });

  it("desactivar el interés conserva el historial y solo envía enabled:false", async () => {
    await open();
    goTo("Interés");
    fireEvent.click(screen.getByRole("switch", { name: "Interés diario" }));
    await waitFor(() => {
      const put = posts().find(([, options]) => options?.method === "PUT");
      expect(JSON.parse(String(put![1]!.body))).toEqual({ enabled: false });
    });
  });
});

describe("gestión personal: modelo predictivo y horario del interés", () => {
  it("explica que el interés se entrega a las 00:30 del día siguiente", async () => {
    await open();
    goTo("Interés");
    expect(screen.getByText(/00:30 del día siguiente/)).toBeInTheDocument();
    expect(screen.queryByText(/23:55/)).not.toBeInTheDocument();
  });

  it("proyecta el interés mensual con el saldo actual y avisa de los supuestos", async () => {
    await open();
    goTo("Interés");
    expect(await screen.findByText("Proyección de interés")).toBeInTheDocument();
    expect(await screen.findByText("Un mes típico")).toBeInTheDocument();
    expect(screen.getByText("En 12 meses")).toBeInTheDocument();
    expect(screen.getByText("Saldo al final")).toBeInTheDocument();
    expect(screen.getByText(/Supuestos de la estimación/)).toBeInTheDocument();
    expect(screen.getByText("Aproximado")).toBeInTheDocument();
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(expect.stringContaining("/interest/projection?months=12"), expect.anything());
  });

  it("recalcula con un aporte mensual y con otro horizonte", async () => {
    await open();
    goTo("Interés");
    await screen.findByText("Un mes típico");
    fireEvent.change(screen.getByLabelText("Aporte mensual"), { target: { value: "200" } });
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith(expect.stringContaining("months=12&monthlyDeposit=200"), expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: "24 meses" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith(expect.stringContaining("months=24&monthlyDeposit=200"), expect.anything()));
  });

  it("también proyecta con el interés desactivado, para ver qué rendiría", async () => {
    current = { ...baseData, interest: interestOff };
    await open();
    goTo("Interés");
    expect(await screen.findByText("Proyección de interés")).toBeInTheDocument();
  });
});

describe("gestión personal: movimientos", () => {
  it("identifica el interés como un tipo propio y permite filtrarlo", async () => {
    await open();
    goTo("Movimientos");
    expect(screen.getByText("Luz pagada")).toBeInTheDocument();
    const interest = screen.getByText("Interés cuenta de interés flexible");
    expect(interest).toBeInTheDocument();
    // En el estado de cuenta el interés va en una fila delgada, con su monto en el color del interés.
    expect(within(interest.closest("li")!).getByText(/^\+\$0,62$/)).toHaveClass("text-teal-700");

    fireEvent.click(screen.getByRole("button", { name: "Interés", pressed: false }));
    expect(screen.queryByText("Luz pagada")).not.toBeInTheDocument();
    expect(screen.getByText("Interés cuenta de interés flexible")).toBeInTheDocument();
  });
});

describe("gestión personal: movimientos de toda la cuenta (con grupos vinculados)", () => {
  it("muestra el pago del grupo con su multa pegada debajo y el saldo de la cuenta", async () => {
    current = {
      ...baseData,
      account_statement: {
        month_start: 1000,
        month_end: 1020,
        rows: [
          { id: "p:t", source: "personal", transactionId: "t", day: "2026-09-02", amount: -5, balanceAfter: 1020 },
          { id: "g1:v:1", source: "group", groupId: "g1", groupName: "Grupo 2026", kind: "payment", day: "2026-09-01", title: "Pago de Pérez Gómez - Ana María", detail: "Cuota", amount: 25, balanceAfter: 1025, transfer: false, parentId: null },
          { id: "g1:sf:v:1", source: "group", groupId: "g1", groupName: "Grupo 2026", kind: "soma_fines", day: "2026-09-01", title: "Multa al Fondo SOMA", detail: "Multa de Pérez Gómez - Ana María", amount: -3, balanceAfter: 1025, transfer: true, parentId: "g1:v:1" },
        ],
      },
    } as typeof current;
    await open();
    // En el Resumen, los últimos movimientos también son los de toda la cuenta.
    expect(within(screen.getByText("Pago de Pérez Gómez - Ana María").closest("li")!).getAllByText(/1\.025,00/).length).toBeGreaterThan(0);
    goTo("Movimientos");
    const payment = screen.getByText("Pago de Pérez Gómez - Ana María").closest("li")!;
    expect(within(payment).getByText(/^\+\$25,00$/)).toBeInTheDocument();
    expect(within(payment).getByText(/\$3,00 de multa → Fondos de SOMA/)).toBeInTheDocument();
    expect(within(payment).getByText("Multa de Pérez Gómez - Ana María")).toBeInTheDocument();
    // El movimiento propio muestra el saldo de TODA la cuenta, no solo el personal.
    expect(within(screen.getByText("Luz pagada").closest("li")!).getByText(/1\.020,00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Grupos", pressed: false }));
    expect(screen.queryByText("Luz pagada")).not.toBeInTheDocument();
    expect(screen.getByText("Pago de Pérez Gómez - Ana María")).toBeInTheDocument();
  });
});

describe("gestión personal: planificar (proyección de la app)", () => {
  // Lo que calcula el servidor (`outlook`, personal-forecast.ts): aquí solo se dibuja.
  const outlook = {
    bank: 300,
    months: [
      { month: "2099-11", opening: 100, income: 0, expense: 300, bank: -100, ownBank: -200, free: -350, reserved: 150, savings: [{ name: "Útiles", amount: 150 }],
        movements: [{ description: "Matrícula", date: "2099-11-30", amount: -300, balance: -200 }], groups: [{ id: "g1", name: "Grupo 2026", amount: 40, details: [{ concept: "fee", amount: 40 }] }] },
      { month: "2099-12", opening: -200, income: 500, expense: 0, bank: 400, ownBank: 300, free: 0, reserved: 300, savings: [], movements: [{ description: "Sueldo", date: "2099-12-15", amount: 500, balance: 300 }], groups: [] },
    ],
  };

  it("proyecta mes a mes con lo que apartan las metas, avisa qué no alcanza y no mueve dinero", async () => {
    current = { ...baseData, plans: [matricula, sueldo], outlook } as typeof current;
    await open();
    goTo("Planificar");
    expect(screen.getByText("Tu dinero libre, mes a mes")).toBeInTheDocument();
    expect(screen.getByText(/No alcanza: el .* tu parte en banco quedaría en/)).toBeInTheDocument();
    expect(screen.getByText("Libre personal al cierre")).toBeInTheDocument();
    expect(screen.getByText("Reservado para metas")).toBeInTheDocument();
    expect(screen.getByText("Reserva sugerida para este mes")).toBeInTheDocument();
    expect(screen.getByText("Cobros previstos de grupos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(screen.getByText("Sueldo")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("planear desde un mes de la proyección arranca la fecha en ese mes", async () => {
    current = { ...baseData, plans: [], outlook } as typeof current;
    await open();
    goTo("Planificar");
    goTo("Planear gasto");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByDisplayValue("2099-11-01")).toBeInTheDocument();
  });

  it("un ingreso también puede repetirse (sueldo cada mes)", async () => {
    current = { ...baseData, plans: [] };
    await open();
    goTo("Planificar");
    goTo("Por recibir");
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByPlaceholderText(/Sueldo/), { target: { value: "Sueldo" } });
    fireEvent.change(within(dialog).getByPlaceholderText("0,00"), { target: { value: "500" } });
    const repeat = within(dialog).getAllByRole("combobox").find((element) => element.tagName === "SELECT")!;
    fireEvent.change(repeat, { target: { value: "monthly" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Agregar a la planificación" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const [url, options] = posts()[0];
    expect(url).toBe("/api/admin/personal/u/obligations");
    expect(JSON.parse(String(options?.body))).toMatchObject({ kind: "income", frequency: "monthly", description: "Sueldo", amount: 500 });
  });

  it("al cumplir envía solo monto, fecha y nota, y el movimiento se registra recién ahí", async () => {
    current = { ...baseData, plans: [matricula] };
    await open();
    goTo("Planificar");
    await screen.findByText("Matrícula");
    const buttons = screen.getAllByRole("button", { name: /Ya pagué/ });
    fireEvent.click(buttons[buttons.length - 1]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Se registrará un gasto real/)).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Sí, ya lo pagué" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const [url, options] = posts()[0];
    expect(url).toBe("/api/admin/personal/u/plans/p1/complete");
    expect(Object.keys(JSON.parse(String(options?.body)))).toEqual(["amount", "occurredOn"]);
    expect(JSON.parse(String(options?.body)).amount).toBe(300);
  });

  it("sigue funcionando si la planificación no se pudo cargar (plans: null)", async () => {
    current = { ...baseData, plans: null };
    await open();
    goTo("Planificar");
    expect(screen.getByText("Luz")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Proyección" }));
    expect(screen.getByText("Proyección no disponible")).toBeInTheDocument();
  });
});

describe("gestión personal: metas de ahorro", () => {
  const goal = {
    id: "g1", name: "Útiles escolares", target_amount: "600.00", target_on: "2027-03-15", movements: [],
    plan: { saved: 150, remaining: 450, progress: 0.25, achieved: false, monthsLeft: 3, perMonth: 150, late: false },
  };

  it("muestra el avance, cuánto apartar al mes y cuánto queda libre", async () => {
    current = { ...baseData, goals: { goals: [goal], totalSaved: 150, free: 2531.13, shortfall: 0 } };
    await open();
    goTo("Planificar");
    fireEvent.click(screen.getByRole("button", { name: /^Metas/ }));
    expect(screen.getByRole("img", { name: /Útiles escolares: 25 %/ })).toBeInTheDocument();
    expect(screen.getByText(/Aparta \$150,00 al mes hasta marzo de 2027/)).toBeInTheDocument();
    expect(screen.getByText("Libre para gastar")).toBeInTheDocument();
  });

  it("apartar envía solo el monto a la meta, sin mover el saldo", async () => {
    current = { ...baseData, goals: { goals: [goal], totalSaved: 150, free: 2531.13, shortfall: 0 } };
    await open();
    goTo("Planificar");
    fireEvent.click(screen.getByRole("button", { name: /^Metas/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apartar" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Apartar" }));
    await waitFor(() => expect(posts().some(([url, options]) => String(url).endsWith("/goals/g1/movements")
      && options?.body === JSON.stringify({ kind: "deposit", amount: 150 }))).toBe(true));
    expect(posts().some(([url]) => String(url).includes("/transactions"))).toBe(false);
  });

  it("sin metas invita a crear la primera", async () => {
    current = { ...baseData, goals: { goals: [], totalSaved: 0, free: 2681.13, shortfall: 0 } };
    await open();
    goTo("Planificar");
    fireEvent.click(screen.getByRole("button", { name: /^Metas/ }));
    expect(screen.getByRole("button", { name: /Crear mi primera meta/ })).toBeInTheDocument();
  });
});

describe("gestión personal del propio usuario", () => {
  const openMine = async () => {
    render(<MemberPage />);
    // El socio ve un saludo con su primer nombre, no su nombre completo como el admin.
    await screen.findByText("Hola, Nixon");
  };

  it("usa solo sus rutas (/api/user/personal), nunca las del admin", async () => {
    await openMine();
    goTo("Interés");
    await screen.findByText("Feriados bancarios");
    const urls = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    await waitFor(() => expect(urls().some((url) => url.startsWith("/api/user/personal/interest/projection"))).toBe(true));
    expect(urls().some((url) => url.startsWith("/api/user/personal?month="))).toBe(true);
    expect(urls().some((url) => url.includes("/api/admin/"))).toBe(false);
  });

  it("maneja sus pagos como el admin, con la misma confirmación", async () => {
    await openMine();
    goTo("Planificar");
    fireEvent.click(await screen.findByRole("button", { name: /Ya pagué/ }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, ya pagué" }));
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      "/api/user/personal/obligations/o/confirm",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ dueOn: "2020-01-01" }) }),
    ));
  });

  it("no puede quitar la gestión ni editar los feriados, y vuelve a Mis grupos", async () => {
    await openMine();
    expect(screen.queryByText("Eliminar gestión personal")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Mis grupos/ })).toHaveAttribute("href", "/dashboard");
    goTo("Interés");
    expect(await screen.findByText(/los carga el administrador/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Eliminar el feriado/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar" })).not.toBeInTheDocument();
  });
});
