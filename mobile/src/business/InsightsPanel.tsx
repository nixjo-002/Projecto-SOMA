import { monthlyExpenses } from "./cash";
import { Balance, PlanPanel } from "./PlanPanel";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { monthLong } from "../member/format";
import { todayEcuador } from "../member/finance/input";
import { GhostButton, FormError, Segmented } from "../member/finance/kit";
import { Card, Eyebrow, s } from "../member/ui";
import { money, type Workshop } from "./model";
import { percent, shiftMonth, supplyAlerts, type Report } from "./insights";

type Props = { session: Session; data: Workshop; inventory: () => void };
function Amount({ label, value }: { label: string; value: number }) {
  return (
    <View style={s.row}>
      <Text style={[s.text, { flex: 1 }]}>{label}</Text>
      <Text style={s.label}>{money(value)}</Text>
    </View>
  );
}
function Sales({ r, recorded }: { r: Report; recorded: number }) {
  const peak = Math.max(1, ...r.products.map((p) => Math.abs(p.profit)));
  return (
    <>
      <Card>
        <Eyebrow>Resultado de entregas con costo</Eyebrow>
        <Text style={[s.title, { fontSize: 28, color: r.profit < 0 ? "#98351E" : brand.forest }]}>
          {r.count > r.missing ? money(r.profit) : "Sin datos"}
        </Text>
        {r.measured > 0 && <Text style={s.label}>Margen sobre venta · {percent(r.profit, r.measured)}</Text>}
        <Amount label={"Ventas entregadas (" + r.count + ")"} value={r.sales} />
        {r.missing > 0 && (
          <>
            <Text style={s.small}>Se excluyen del resultado {r.missing} entregas sin costo real.</Text>
            <Amount label="Ventas con costo" value={r.measured} />
          </>
        )}
        <Amount label="Costo de producción" value={r.cost} />
        <Text style={s.small}>
          La venta cuenta al registrar la entrega. Las bajas y cancelaciones se muestran en Taller.
        </Text>
        {r.undated > 0 && (
          <Text style={s.small}>Entregas antiguas sin fecha verificable fuera del informe · {r.undated}</Text>
        )}
      </Card>
      <Balance r={r} recorded={recorded} />
      <Card>
        <Eyebrow>Cobros del mes</Eyebrow>
        <Amount label="Recibido" value={r.collected} />
        <Amount label="Devuelto" value={r.refunds} />
        <Amount label="Cobro neto" value={r.collected - r.refunds} />
        <Text style={s.small}>Incluye anticipos y pagos de pedidos de otros meses.</Text>
      </Card>
      <Text style={s.title}>Resultado por producto</Text>
      {!r.products.length && (
        <Text style={s.small}>Aquí aparecerán las entregas con una preparación cerrada.</Text>
      )}
      {r.products.map((p) => (
        <Card key={p.family}>
          <Text style={s.label}>
            {p.name} · {p.quantity} uds.
          </Text>
          <Text style={s.title}>
            {money(p.profit)} · {percent(p.profit, p.sale)}
          </Text>
          <View style={{ height: 8, borderRadius: 5, backgroundColor: brand.line }}>
            <View
              style={{
                height: 8,
                borderRadius: 5,
                width: `${(Math.abs(p.profit) * 100) / peak}%`,
                backgroundColor: p.profit < 0 ? "#98351E" : brand.forest,
              }}
            />
          </View>
          <Text style={s.small}>
            Ventas {money(p.sale)} · Costo {money(p.cost)}
          </Text>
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
      <Card style={{ backgroundColor: alerts.length ? brand.goldWash : "white" }}>
        <Eyebrow>Existencias actuales · todos los pedidos confirmados</Eyebrow>
        <Text style={s.title}>
          {alerts.length
            ? "Por comprar · " + money(alerts.reduce((n, i) => n + i.cost, 0))
            : "Sin faltantes previstos"}
        </Text>
        {alerts.map((i) => (
          <View key={i.id + i.date}>
            <Text style={s.label}>
              {i.name} · {i.supplier}
            </Text>
            <Text style={s.text}>
              {i.date.split("-").reverse().join("/")} · {i.packs} × {i.size} {i.unit} · {money(i.cost)}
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
          Último precio pagado en el mes frente a la compra anterior del mismo insumo y proveedor, incluso si
          fue en otro mes.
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

export function InsightsPanel({ session, data, inventory }: Props) {
  const now = todayEcuador().slice(0, 7);
  const [month, setMonth] = useState(now);
  const [tab, setTab] = useState<"sales" | "suppliers" | "work" | "plan">("sales");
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
                  <Text key={step} style={[s.label, { textTransform: "capitalize" }]}>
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
            <Sales key={month} r={r} recorded={monthlyExpenses(data.cash, month)} />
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
