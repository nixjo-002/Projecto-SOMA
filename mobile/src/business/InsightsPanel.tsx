import { Amount } from "./MoneyRows";
import { monthlyResult } from "./planning";
import { cashPeriod, monthlyExpenses } from "./cash";
import { Balance, PlanPanel } from "./PlanPanel";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { monthLong } from "../member/format";
import { todayEcuador } from "../member/finance/input";
import { GhostButton, FormError, Segmented } from "../member/finance/kit";
import { Bar, Card, Dot, Eyebrow, s } from "../member/ui";
import { money, type Workshop } from "./model";
import { percent, shiftMonth, supplyAlerts, type Report } from "./insights";

type Props = { session: Session; data: Workshop; inventory: () => void; plan?: boolean };
function Sales({ r, recorded, cash }: { r: Report; recorded: number; cash?: ReturnType<typeof cashPeriod> }) {
  const net = monthlyResult(r, recorded);
  const partial = r.missing > 0;
  const empty = !r.count && !net;
  const comparable = r.measured > 0 && r.profit >= 0 && r.cost >= 0;
  const peak = Math.max(1, ...r.products.map((p) => Math.abs(p.profit)));
  return (
    <>
      <Card>
        <Eyebrow>
          {partial
            ? "Resultado parcial del mes"
            : net < 0
              ? "Pérdida del mes"
              : net > 0
                ? "Ganancia del mes"
                : "Resultado del mes"}
        </Eyebrow>
        <Text style={[s.title, { fontSize: 30, color: net < 0 ? brand.danger : brand.forest }]}>
          {empty ? "Sin entregas" : partial && r.missing === r.count ? "Faltan costos" : money(net)}
        </Text>
        {partial && (
          <Text style={s.small}>
            {r.missing === 1
              ? "Se excluye una entrega sin costo real."
              : "Se excluyen " + r.missing + " entregas sin costo real."}
          </Text>
        )}
        <Amount label="Ventas con costo conocido" value={r.measured} />
        <Amount label="Costo de producción" value={r.cost} />
        <Amount label="Gastos registrados" value={recorded} />
        {!!r.commercial && <Amount label="Reembolsos definitivos" value={r.commercial} />}
        {!!(r.losses + r.cancelledCost) && (
          <Amount label="Bajas y cancelaciones" value={r.losses + r.cancelledCost} />
        )}
        <Text style={s.small}>
          Las ventas cuentan al entregar, aunque el cliente todavía deba parte del pago.
        </Text>
      </Card>
      <Card>
        <Eyebrow>Movimiento de caja del mes</Eyebrow>
        <Amount label="Cobros a clientes" value={r.collected} />
        {!!r.refunds && <Amount label="Devoluciones" value={-r.refunds} />}
        {cash &&
          cash.incoming === r.collected + (cash.movements.deposit ?? 0) &&
          (cash.movements.refund ?? 0) === -r.refunds && (
            <>
              {!!cash.movements.deposit && (
                <Amount label="Aportes de capital" value={cash.movements.deposit} />
              )}
              {cash.outgoing > r.refunds && (
                <Amount label="Pagos y retiros" value={r.refunds - cash.outgoing} />
              )}
              <View style={s.divider} />
              <Amount label="Cambio en caja" value={cash.change} strong />
            </>
          )}
        <Text style={s.small}>
          Los cobros incluyen anticipos y pagos de otros meses. Los aportes aumentan la caja sin generar
          ganancias.
        </Text>
      </Card>
      <Card>
        <Eyebrow>Antes de gastos y bajas</Eyebrow>
        <Text style={[s.title, { fontSize: 28, color: r.profit < 0 ? "#98351E" : brand.forest }]}>
          {r.count > r.missing ? money(r.profit) : "Sin datos"}
        </Text>
        {r.measured > 0 && (
          <View style={s.row}>
            {comparable && <Dot color={brand.forest} />}
            <Text style={[s.label, { flex: 1 }]}>
              Margen · {percent(r.profit, r.measured).replace(" ", "\u00a0")}
            </Text>
          </View>
        )}
        {comparable && (
          <View style={{ flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden" }}>
            <View style={{ flex: r.cost, backgroundColor: brand.gold }} />
            <View style={{ flex: r.profit, backgroundColor: brand.forest }} />
          </View>
        )}
        <Amount label={"Ventas entregadas (" + (r.saleCount ?? r.count) + ")"} value={r.sales} />
        {r.missing > 0 && (
          <>
            <Text style={s.small}>Se excluyen del resultado {r.missing} entregas sin costo real.</Text>
            <Amount label="Ventas con costo" value={r.measured} />
          </>
        )}
        <Amount label="Producción" value={r.cost} color={comparable ? brand.gold : undefined} />
        <Text style={s.small}>
          El margen compara la ganancia antes de gastos con las ventas de costo conocido.
        </Text>
        {r.undated > 0 && (
          <Text style={s.small}>Entregas antiguas sin fecha verificable fuera del informe · {r.undated}</Text>
        )}
      </Card>
      <Balance r={r} recorded={recorded} />
      <Text style={s.title}>Resultado por producto</Text>
      {!r.products.length && (
        <Text style={s.small}>Aquí aparecerán las entregas con una preparación cerrada.</Text>
      )}
      {r.products.length > 1 && (
        <Text style={s.small}>
          Las barras comparan el importe de cada ganancia o pérdida. La más larga indica el mayor importe.
        </Text>
      )}
      {r.products.map((p) => (
        <Card key={p.family}>
          <Text style={s.label}>
            {p.name} · {p.quantity} uds.
          </Text>
          <Amount label={"Margen " + percent(p.profit, p.sale)} value={p.profit} strong />
          {r.products.length > 1 && (
            <Bar
              pct={(100 * Math.abs(p.profit)) / peak}
              color={p.profit < 0 ? "#98351E" : brand.forest}
              track={brand.line}
              height={8}
            />
          )}
          <Amount label="Ventas" value={p.sale} />
          <Amount label="Costo" value={p.cost} />
        </Card>
      ))}
    </>
  );
}
function WorkshopReview({ r, data, inventory }: { r: Report; data: Workshop; inventory: () => void }) {
  const alerts = supplyAlerts(data);
  return (
    <>
      <Card>
        <Eyebrow>Costos del mes</Eyebrow>
        <Amount label="Bajas de inventario" value={r.losses} />
        <Amount label="Pedidos cancelados" value={r.cancelledCost} />
        <Text style={s.small}>
          Las cancelaciones incluyen el costo cerrado o, si la tanda quedó abierta, solo lo retirado.
        </Text>
      </Card>
      <Card>
        <Eyebrow>Excedentes al cerrar tandas</Eyebrow>
        {!r.waste.length && <Text style={s.text}>Sin excedentes registrados este mes.</Text>}
        {r.waste.map((w) => (
          <View key={w.recipe}>
            <Text style={s.label}>
              {w.name} · v{data.recipes.find((i) => i.id === w.recipe)?.revision ?? 1}
            </Text>
            <Text style={s.text}>
              Porciones descartadas · {w.discarded}
              {"\n"}Porciones guardadas · {w.keep}
            </Text>
          </View>
        ))}
        <Text style={s.small}>El costo de la tanda ya incluye los descartes.</Text>
      </Card>
      <Card>
        <Eyebrow>Insumos para pedidos confirmados</Eyebrow>
        <Text style={s.title}>
          {alerts.length
            ? "Por comprar · " + money(alerts.reduce((n, i) => n + i.cost, 0))
            : "Sin faltantes previstos"}
        </Text>
        {alerts.map((i) => (
          <View key={i.id + i.date} style={{ gap: 5 }}>
            <View style={s.divider} />
            <Amount label={i.name + " · " + i.supplier} value={i.cost} />
            <Text style={s.small}>
              {i.date.split("-").reverse().join("/")} · {i.packs} × {i.size} {i.unit}
            </Text>
          </View>
        ))}
        <Text style={s.small}>
          Proyección de hoy, independiente del mes elegido. No descuenta preparaciones hasta que decidas
          reutilizarlas.
        </Text>
        <GhostButton label="Abrir inventario" onPress={inventory} />
      </Card>
    </>
  );
}
function Suppliers({ r }: { r: Report }) {
  return (
    <>
      <Card>
        <Eyebrow>Compras del mes</Eyebrow>
        <Text style={s.title}>{money(r.purchases)}</Text>
        <Text style={s.small}>
          Último costo registrado en el mes frente a la compra anterior del mismo insumo y proveedor, incluso
          si fue en otro mes.
        </Text>
      </Card>
      {!r.prices.length && <Text style={s.text}>Sin compras registradas en este mes.</Text>}
      {r.prices.map((p) => {
        const delta = p.current - (p.previous ?? p.current);
        return (
          <Card key={JSON.stringify([p.name, p.supplier, p.unit])}>
            <Eyebrow>
              {p.supplier} · {p.day}
            </Eyebrow>
            <Text style={s.label}>{p.name}</Text>
            <Text style={s.title}>
              {money(p.current)} / {p.unit === "g" ? "kg" : p.unit === "ml" ? "L" : "unidad"}
            </Text>
            {p.previous == null ? (
              <Text style={s.small}>Primera compra registrada</Text>
            ) : (
              <>
                <Text style={s.label}>
                  {delta
                    ? (delta > 0 ? "Subió " : "Bajó ") + percent(Math.abs(delta), p.previous)
                    : "Sin cambio"}
                </Text>
                <Text style={s.small}>
                  Anterior · {money(p.previous)} · {p.prior}
                </Text>
              </>
            )}
          </Card>
        );
      })}
    </>
  );
}

export function InsightsPanel({ session, data, inventory, plan }: Props) {
  const now = (data.cash?.today ?? todayEcuador()).slice(0, 7);
  const [month, setMonth] = useState(now);
  const [tab, setTab] = useState<"sales" | "suppliers" | "work" | "plan">(plan ? "plan" : "sales");
  const [attempt, retry] = useState(0);
  const [loaded, setResult] = useState<{
    source: Workshop;
    attempt: number;
    month: string;
    report?: Report;
    error?: string;
  }>();
  useEffect(() => {
    let active = true;
    api<Report>("business/insights/" + month, session)
      .then((report) => {
        if (active) setResult({ source: data, attempt, month, report });
      })
      .catch((e) => {
        if (active)
          setResult({ source: data, attempt, month, error: e.message || "No se pudo cargar el informe." });
      });
    return () => {
      active = false;
    };
  }, [session, month, attempt, data]);
  const result = loaded?.source === data && loaded.attempt === attempt ? loaded : undefined;
  const r = result?.month === month ? result.report : undefined;
  return (
    <>
      <Segmented
        adaptive
        value={tab}
        onChange={setTab}
        options={[
          { value: "plan", label: "Plan" },
          { value: "sales", label: "Ventas" },
          { value: "suppliers", label: "Precios" },
          { value: "work", label: "Taller" },
        ]}
      />
      {tab === "plan" ? (
        <PlanPanel data={data} inventory={inventory} />
      ) : (
        <>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            {([-1, 0, 1] as const).map((step) => {
              if (!step)
                return (
                  <Text
                    key={step}
                    style={[s.label, { flex: 1, textAlign: "center", textTransform: "capitalize" }]}
                  >
                    {monthLong(Number(month.slice(5)) - 1)} {month.slice(0, 4)}
                  </Text>
                );
              const disabled = step === 1 ? month >= now : month <= "2000-01";
              return (
                <Tap
                  key={step}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel={step === 1 ? "Mes siguiente" : "Mes anterior"}
                  accessibilityState={{ disabled }}
                  onPress={() => setMonth(shiftMonth(month, step))}
                  style={{
                    backgroundColor: "white",
                    borderRadius: 16,
                    width: 48,
                    height: 46,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: disabled ? 0.4 : 1,
                  }}
                >
                  <Text style={s.title}>{step === 1 ? "›" : "‹"}</Text>
                </Tap>
              );
            })}
          </View>
          {result?.month === month && result.error ? (
            <Card>
              <FormError text={result.error} />
              <GhostButton label="Reintentar" onPress={() => retry(attempt + 1)} />
            </Card>
          ) : !r ? (
            <ActivityIndicator color={brand.forest} />
          ) : tab === "sales" ? (
            <Sales
              key={month}
              cash={data.cash && cashPeriod(data.cash, month)}
              r={r}
              recorded={monthlyExpenses(data.cash, month)}
            />
          ) : tab === "suppliers" ? (
            <Suppliers r={r} />
          ) : (
            <WorkshopReview r={r} data={data} inventory={inventory} />
          )}
        </>
      )}
    </>
  );
}
