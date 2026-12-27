import { Amount } from "./MoneyRows";
import { monthlyResult } from "./planning";
import { cashPeriod, monthlyExpenses } from "./cash";
import { Balance, PlanPanel } from "./PlanPanel";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { palette } from "./panelIdentity";
import { PanelSummary } from "./PanelSummary";
import { Details } from "./Details";
import { ItemIcon } from "./ItemIcon";
import { brand, space, typography } from "../brand";
import Tap from "../components/Tap";
import { monthLong } from "../member/format";
import { todayEcuador } from "../member/finance/input";
import { GhostButton, FormError, Segmented } from "../member/finance/kit";
import { BigMoney, Hero, Bar, Card, Eyebrow, s } from "../member/ui";
import { money, type Workshop } from "./model";
import { percent, shiftMonth, supplyAlerts, type Report } from "./insights";

type Props = { session: Session; data: Workshop; inventory: () => void; plan?: boolean };
function Sales({
  r,
  recorded,
  cash,
  theme,
}: {
  theme?: string;
  r: Report;
  recorded: number;
  cash?: ReturnType<typeof cashPeriod>;
}) {
  const net = monthlyResult(r, recorded);
  const partial = r.missing > 0;
  const empty = !r.count && !net;
  const colors = palette(theme);
  const expenses = r.cost + recorded + r.losses + r.cancelledCost + (r.commercial ?? 0);
  const scale = Math.max(1, r.measured, expenses);
  const completeCash =
    cash &&
    cash.incoming === r.collected + (cash.movements.deposit ?? 0) &&
    (cash.movements.refund ?? 0) === -r.refunds
      ? cash
      : undefined;
  const noCost = partial && r.missing === r.count;
  const peak = Math.max(1, ...r.products.map((p) => Math.abs(p.profit)));
  return (
    <>
      <Hero dots={false} style={{ backgroundColor: colors.color, gap: space.medium }}>
        <View style={{ gap: space.tight }}>
          <Text style={[s.eyebrow, { color: brand.surface }]}>
            {partial
              ? "Resultado parcial del mes"
              : net < 0
                ? "Pérdida del mes"
                : net > 0
                  ? "Ganancia del mes"
                  : "Resultado del mes"}
          </Text>
          {empty || noCost ? (
            <Text style={[typography.heading, { color: brand.surface }]}>
              {empty ? "Sin entregas" : "Faltan costos"}
            </Text>
          ) : (
            <BigMoney light value={net / 100} size={36} />
          )}
          {partial && (
            <Text style={s.heroText}>
              {r.missing === 1
                ? "Se excluye una línea sin costo real."
                : "Se excluyen " + r.missing + " líneas sin costo real."}
            </Text>
          )}
        </View>
        {noCost ? (
          <Amount light label="Ventas entregadas" value={r.sales} />
        ) : (
          (!empty || expenses > 0) && (
            <>
              <View style={{ gap: space.tight }}>
                <Amount light label={partial ? "Ventas con costo" : "Ventas entregadas"} value={r.measured} />
                <Bar pct={(100 * r.measured) / scale} color={brand.surface} height={space.small} />
              </View>
              <View style={{ gap: space.tight }}>
                <Amount light label="Costos y gastos" value={expenses} />
                <Bar pct={(100 * expenses) / scale} color={brand.gold} height={space.small} />
              </View>
            </>
          )
        )}
        <Text style={s.heroText}>
          {noCost
            ? "Todavía no se puede calcular la ganancia de estas ventas."
            : "Las ventas cuentan al entregar, aunque falte cobrar."}
        </Text>
      </Hero>
      <Details label="Cómo se calculó el resultado">
        <Card>
          <Amount label={"Ventas entregadas (" + (r.saleCount ?? r.count) + ")"} value={r.sales} />
          {partial && !noCost && <Amount label="Ventas con costo conocido" value={r.measured} />}
          {!noCost && <Amount label="Producción" value={r.cost} />}
          {!noCost && !!r.count && <Amount label="Antes de gastos y bajas" value={r.profit} strong />}
          {r.measured > 0 && (
            <Text style={s.label}>Margen antes de gastos · {percent(r.profit, r.measured)}</Text>
          )}
          <View style={s.divider} />
          <Amount label="Gastos registrados" value={recorded} />
          {!!r.commercial && <Amount label="Reembolsos definitivos" value={r.commercial} />}
          {!!r.losses && <Amount label="Bajas de inventario" value={r.losses} />}
          {!!r.cancelledCost && <Amount label="Cancelaciones" value={r.cancelledCost} />}
          {r.undated > 0 && (
            <Text style={s.small}>
              Entregas antiguas sin fecha verificable fuera del informe · {r.undated}
            </Text>
          )}
        </Card>
      </Details>
      <Card>
        <Eyebrow>Caja del mes</Eyebrow>
        {completeCash ? (
          <>
            <Amount label="Cambio en caja" value={completeCash.change} strong />
            <View style={{ flexDirection: "row", gap: space.page, flexWrap: "wrap" }}>
              {(
                [
                  ["Entradas", completeCash.incoming],
                  ["Salidas", completeCash.outgoing],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={{ flexGrow: 1, gap: space.tight }}>
                  <Text style={s.small}>{label}</Text>
                  <Text style={s.label}>{money(value)}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Amount label="Cobros a clientes" value={r.collected} />
        )}
        <Text style={s.small}>
          Los cobros incluyen anticipos y pagos de otros meses. Los aportes aumentan la caja sin generar
          ganancias.
        </Text>
        {completeCash ? (
          <Details label="Ver movimientos del mes">
            <Amount label="Cobros a clientes" value={r.collected} />
            {!!r.refunds && <Amount label="Devoluciones" value={-r.refunds} />}
            {!!completeCash.movements.deposit && (
              <Amount label="Aportes de capital" value={completeCash.movements.deposit} />
            )}
            {completeCash.outgoing > r.refunds && (
              <Amount label="Pagos y retiros" value={r.refunds - completeCash.outgoing} />
            )}
          </Details>
        ) : (
          !!r.refunds && <Amount label="Devoluciones" value={-r.refunds} />
        )}
      </Card>
      <Text style={s.title}>Resultado por producto</Text>
      {!!r.products.length && <Text style={s.small}>Antes de gastos generales, bajas y reembolsos.</Text>}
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
          <View style={s.row}>
            <ItemIcon name={p.name} size={48} />
            <View style={{ flex: 1, gap: space.tight }}>
              <Text style={s.label}>{p.name}</Text>
              <Text style={s.small}>
                {p.quantity} {p.quantity === 1 ? "unidad" : "unidades"}
              </Text>
            </View>
          </View>
          <Amount label={"Margen " + percent(p.profit, p.sale)} value={p.profit} strong />
          {r.products.length > 1 && (
            <Bar
              pct={(100 * Math.abs(p.profit)) / peak}
              color={p.profit < 0 ? brand.danger : colors.color}
              track={brand.line}
              height={8}
            />
          )}
          <Amount label="Ventas" value={p.sale} />
          <Amount label="Costo" value={p.cost} />
        </Card>
      ))}
      <Balance r={r} recorded={recorded} />
    </>
  );
}
function WorkshopReview({ r, data }: { r: Report; data: Workshop }) {
  const theme = data.identity?.theme;
  const colors = palette(theme);
  return (
    <>
      <PanelSummary
        theme={theme}
        label="Bajas y cancelaciones del mes"
        total={r.losses + r.cancelledCost}
        parts={[
          { label: "Inventario", value: r.losses },
          { label: "Cancelaciones", value: r.cancelledCost },
        ]}
      />
      <Text style={s.small}>
        En pedidos cancelados se incluye el costo final o, si la tanda quedó abierta, solo lo retirado.
      </Text>
      <Text style={s.title}>Sobrantes de pedidos</Text>
      {!r.waste.length ? (
        <Text style={s.text}>Sin sobrantes registrados este mes.</Text>
      ) : (
        <>
          {r.waste.map((w) => (
            <Card key={w.recipe}>
              <View style={s.row}>
                <ItemIcon name={w.name} size={54} />
                <View style={{ flex: 1, gap: space.tight }}>
                  <Text style={s.label}>
                    {w.name} · v{data.recipes.find((i) => i.id === w.recipe)?.revision ?? 1}
                  </Text>
                  <Text style={s.small}>
                    {w.keep + w.discarded} {w.keep + w.discarded === 1 ? "porción extra" : "porciones extra"}
                  </Text>
                </View>
              </View>
              <Bar
                pct={(100 * w.keep) / Math.max(1, w.keep + w.discarded)}
                color={colors.color}
                track={brand.gold}
                height={space.small}
              />
              <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
                <Text style={s.label}>Guardadas · {w.keep}</Text>
                <Text style={s.label}>Descartadas · {w.discarded}</Text>
              </View>
            </Card>
          ))}
          <Text style={s.small}>El costo de la tanda ya incluye los descartes.</Text>
        </>
      )}
    </>
  );
}
function CurrentSupplies({ data, inventory }: Pick<Props, "data" | "inventory">) {
  const alerts = supplyAlerts(data);
  const colors = palette(data.identity?.theme);
  return (
    <Card style={{ gap: space.small }}>
      <Eyebrow>Hoy · Pedidos confirmados</Eyebrow>
      <Text style={[s.title, { color: colors.color }]}>
        {alerts.length
          ? "Por comprar · " + money(alerts.reduce((n, i) => n + i.cost, 0))
          : "Sin faltantes previstos"}
      </Text>
      {!!alerts.length && (
        <Details label="Ver insumos pendientes">
          {alerts.map((i) => (
            <View key={i.id + i.date} style={s.row}>
              <ItemIcon kind="supply" name={i.name} size={44} />
              <View style={{ flex: 1, gap: space.tight }}>
                <Text style={s.label}>
                  {i.name} · {money(i.cost)}
                </Text>
                <Text style={s.small}>
                  {i.supplier} · {i.packs} × {i.size} {i.unit}
                </Text>
                <Text style={s.small}>Para el {i.date.split("-").reverse().join("/")}</Text>
              </View>
            </View>
          ))}
          <Text style={s.small}>
            Esta previsión no descuenta preparaciones guardadas hasta que elijas reutilizarlas.
          </Text>
        </Details>
      )}
      <GhostButton label="Abrir inventario" onPress={inventory} />
    </Card>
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
          {tab === "work" && (
            <>
              <CurrentSupplies data={data} inventory={inventory} />
              <Eyebrow>Historial del taller</Eyebrow>
            </>
          )}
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
              theme={data.identity?.theme}
              key={month}
              cash={data.cash && cashPeriod(data.cash, month)}
              r={r}
              recorded={monthlyExpenses(data.cash, month)}
            />
          ) : tab === "suppliers" ? (
            <Suppliers r={r} />
          ) : (
            <WorkshopReview r={r} data={data} />
          )}
        </>
      )}
    </>
  );
}
