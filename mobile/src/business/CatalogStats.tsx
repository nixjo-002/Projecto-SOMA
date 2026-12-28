import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand, typography } from "../brand";
import { Card, Eyebrow, s } from "../member/ui";
import { Chips, GhostButton, FormError } from "../member/finance/kit";
import { money } from "./model";

const modes = { auto: "Automática", coupon: "Cupón", combo: "Combo" };
type Totals = { requests: number; confirmed: number; amount: number };
type Stats = Totals & {
  visits: number;
  baskets: number;
  converted: number;
  products: { name: string; views: number; adds: number }[];
  campaigns: (Totals & { kind: keyof typeof modes; savings: number })[];
};
function countText(n: number, label: string) {
  return n + " " + label + (n === 1 ? "" : label === "solicitud" ? "es" : "s");
}
function Bar({ label, count, max, detail }: { label: string; count: number; max: number; detail?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={[s.label, { flex: 1 }]}>{label}</Text>
        <Text style={s.label}>{count}</Text>
      </View>
      <View
        accessible={false}
        style={{ height: 7, borderRadius: 6, backgroundColor: brand.inactive, overflow: "hidden" }}
      >
        <View
          style={{
            height: 7,
            borderRadius: 6,
            backgroundColor: brand.forest,
            width: max ? ((Math.min(100, (100 * count) / max) + "%") as `${number}%`) : "0%",
          }}
        />
      </View>
      {detail && <Text style={s.small}>{detail}</Text>}
    </View>
  );
}
export function CatalogStats({ session }: { session: Session }) {
  const [days, pick] = useState("30");
  const [reload, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; stats?: Stats; error?: string }>();
  const key = days + "-" + reload;
  useEffect(() => {
    let live = true;
    api<Stats>("business/catalog-stats", session, { days: Number(days) })
      .then((stats) => {
        if (live) setResult({ key, stats });
      })
      .catch((e: Error) => {
        if (live) setResult({ key, error: e.message });
      });
    return () => {
      live = false;
    };
  }, [key, session, days]);
  const data = result?.key === key ? result.stats : undefined;
  return (
    <>
      <Chips
        items={["7", "30", "90"].map((n) => ({ key: n, label: n + " días" }))}
        selected={days}
        onPick={pick}
      />
      {result?.key !== key ? (
        <ActivityIndicator />
      ) : !data ? (
        <FormError text={result.error ?? "No se pudieron consultar las estadísticas."} />
      ) : (
        <>
          <View style={{ gap: 8, backgroundColor: brand.forestDeep, borderRadius: 24, padding: 20 }}>
            <Text style={[typography.label, { color: brand.goldSoft }]}>Visitas con solicitud</Text>
            <Text
              accessibilityLiveRegion="polite"
              style={[typography.heading, { fontSize: 38, color: brand.surface }]}
            >
              {data.visits
                ? ((100 * data.converted) / data.visits).toLocaleString("es-EC", {
                    maximumFractionDigits: 1,
                  }) + " %"
                : "Sin visitas"}
            </Text>
            <Text style={[typography.body, { color: brand.surface }]}>
              {data.visits
                ? data.converted + " de " + countText(data.visits, "visita") + " con solicitud."
                : "Las visitas aparecerán cuando alguien abra la tienda. Las vistas previas se excluyen."}
            </Text>
          </View>
          <Card>
            <Eyebrow>Actividad de la tienda</Eyebrow>
            <Bar label="Visitas" count={data.visits} max={data.visits} />
            <Bar label="Con productos añadidos" count={data.baskets} max={data.visits} />
            <Bar label="Con solicitud" count={data.converted} max={data.visits} />
            <Text style={s.small}>
              Cada apertura de la tienda cuenta como una visita. Una visita puede generar varias solicitudes.
            </Text>
          </Card>
          <Card>
            <Eyebrow>Pedidos de la web</Eyebrow>
            <Text style={s.title}>{money(data.amount)} confirmados</Text>
            <Text style={s.text}>
              {countText(data.requests, "solicitud")} · {data.confirmed} con pedido
            </Text>
            <Text style={s.small}>
              Cada carrito cuenta una vez. Se suman solo los productos confirmados, con descuentos y sin
              cancelaciones. El cobro se consulta en Caja.
            </Text>
          </Card>
          <Card>
            <Eyebrow>Fichas más vistas</Eyebrow>
            {data.products.length ? (
              data.products.map((p, i) => (
                <Bar
                  key={i}
                  label={p.name}
                  count={p.views}
                  max={data.products[0].views}
                  detail={"Añadido al carrito en " + countText(p.adds, "visita")}
                />
              ))
            ) : (
              <Text style={s.text}>Todavía no hay fichas vistas en este período.</Text>
            )}
            <Text style={s.small}>
              Cada barra muestra las visitas en las que se vio la ficha. Se muestran hasta diez productos.
            </Text>
          </Card>
          <Card>
            <Eyebrow>Promociones aplicadas</Eyebrow>
            {data.campaigns.length ? (
              data.campaigns.map((c) => (
                <View key={c.kind} style={{ gap: 5 }}>
                  <Text style={s.label}>
                    {modes[c.kind]} · {money(c.amount)} confirmados
                  </Text>
                  <Text style={s.text}>
                    {countText(c.requests, "solicitud")} · {c.confirmed} con pedido
                  </Text>
                  <Text style={s.small}>Descuento solicitado · {money(c.savings)}</Text>
                </View>
              ))
            ) : (
              <Text style={s.text}>Sin solicitudes con descuento en este período.</Text>
            )}
            <Text style={s.small}>
              Agrupadas por tipo. El descuento incluye solicitudes pendientes o rechazadas. El importe
              confirmado solo incluye artículos en oferta.
            </Text>
          </Card>
          <Text style={s.small}>
            Incluye hoy en Ecuador continental. Los pedidos se agrupan por fecha de solicitud. Las visitas y
            promociones se miden desde que se habilitaron las estadísticas.
          </Text>
        </>
      )}
      <GhostButton label="Actualizar estadísticas" onPress={() => retry((n) => n + 1)} />
    </>
  );
}
