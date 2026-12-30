import { webExtra } from "../businessPricing";
import { useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import { money } from "../business/model";
import Tap from "../components/Tap";
import { Card, Eyebrow, s } from "../member/ui";
import { Row } from "./ServiceRow";
import { conversions, type Plan, type Services } from "./services";
import { welcomeOffer } from "./planPricing";

export function ServicePlans({
  data,
  loading,
  configure,
  instructions,
}: {
  data: Services;
  loading: boolean;
  configure: (plan: Plan) => void;
  instructions: () => void;
}) {
  const [expanded, toggle] = useState(false);
  const ready = !!data.settings?.instructions.trim();
  const r = data.summary;
  const business = data.plans.find((p) => p.code === "business");
  const web = data.plans.find((p) => p.code === "web");
  const extra = webExtra(business, web);
  const categories = [
    { title: "Tarifas", plans: data.plans.filter((p) => p.code !== "business" && p.code !== "web") },
    { title: "Mi negocio", plans: [business, web].filter((p): p is Plan => !!p) },
  ];
  return (
    <>
      {data.settings && (
        <Tap
          accessibilityRole="button"
          disabled={loading}
          onPress={instructions}
          style={[c.setup, !ready && { backgroundColor: brand.goldWash }]}
        >
          <Ionicons
            name={ready ? "checkmark-circle-outline" : "card-outline"}
            color={ready ? brand.forest : "#83500B"}
            size={24}
          />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.label}>{ready ? "Instrucciones de pago" : "Configurar cómo cobrar"}</Text>
            <Text style={s.small}>
              {ready
                ? "Publicadas en la tienda"
                : "Faltan los datos de pago para aceptar nuevas contrataciones."}
            </Text>
          </View>
          <Ionicons name="chevron-forward" color={brand.muted} size={18} />
        </Tap>
      )}
      {categories.map(
        (category) =>
          category.plans.length > 0 && (
            <View key={category.title} style={{ gap: 8 }}>
              <Text style={c.heading}>{category.title}</Text>
              <View style={c.list}>
                {category.plans.map((p, i) => {
                  const personal = p.code === "personal",
                    isWeb = p.code === "web";
                  const offer = welcomeOffer(p, data.today);
                  return (
                    <Tap
                      key={p.code}
                      accessibilityRole="button"
                      disabled={loading}
                      onPress={() => configure(p)}
                      style={[c.item, i > 0 && c.line]}
                    >
                      <View
                        style={[
                          c.icon,
                          { backgroundColor: personal ? "#E2F0F6" : isWeb ? "#F0EAF9" : "#E3F0E5" },
                        ]}
                      >
                        <Ionicons
                          name={personal ? "wallet-outline" : isWeb ? "globe-outline" : "storefront-outline"}
                          size={22}
                          color={personal ? brand.finance : isWeb ? "#674C87" : brand.forest}
                        />
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={s.label}>
                          {p.code === "business"
                            ? "Gestión"
                            : isWeb
                              ? extra === null
                                ? "Gestión + Web"
                                : "Web"
                              : p.title}
                        </Text>
                        <Text style={s.small}>
                          {p.months === 1 ? "Mensual" : "Cada " + p.months + " meses"}
                        </Text>
                        {offer && (
                          <Text style={c.offer}>
                            {isWeb ? "Total de bienvenida " : "Primer pago "}
                            {money(offer.first)}
                          </Text>
                        )}
                      </View>
                      <Text style={c.price}>
                        {isWeb && extra !== null ? "+" + money(extra) : money(p.cents)}
                      </Text>
                      <Ionicons name="chevron-forward" color={brand.muted} size={16} />
                    </Tap>
                  );
                })}
                {category.title === "Mi negocio" && web && extra !== null && (
                  <View style={[c.line, c.item]}>
                    <Text style={[s.label, { flex: 1 }]}>Gestión + Web</Text>
                    <Text style={c.price}>{money(web.cents)}</Text>
                  </View>
                )}
              </View>
            </View>
          ),
      )}
      <Card>
        <Tap
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => toggle(!expanded)}
          style={c.summary}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>Suscripciones</Text>
            <Text style={s.small}>
              {[
                r.active + " activas",
                r.grace && r.grace + " en gracia",
                r.paused && r.paused + " pausadas",
                r.expired && r.expired + " vencidas",
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} color={brand.forest} size={19} />
        </Tap>
        {expanded && (
          <>
            <View style={s.divider} />
            <Row title="Proyección a 30 días" value={money(r.forecast)} />
            <Text style={s.small}>
              Si cada suscripción de pago que vence se renueva una vez. Se usa la tarifa actual o el importe
              en revisión.
            </Text>
            <View style={s.divider} />
            <Eyebrow>De prueba a pago</Eyebrow>
            <Text style={s.small}>
              Clientes que pagaron el mismo plan tras probarlo. El total incluye las pruebas en curso.
            </Text>
            {data.plans.map((p) => {
              const x = conversions(data.events, p.code);
              return (
                <Row
                  key={p.code}
                  title={p.code === "business" ? "Gestión" : p.code === "web" ? "Gestión + Web" : p.title}
                  detail={x.trials ? x.converted + " de " + x.trials + " pasaron a pago" : "Sin pruebas"}
                  value={x.percent === null ? undefined : x.percent + " %"}
                />
              );
            })}
          </>
        )}
      </Card>
    </>
  );
}
const c = StyleSheet.create({
  setup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: "#E5EFE6",
  },
  heading: { fontSize: 20, fontFamily: display, color: brand.ink },
  list: { backgroundColor: brand.surface, borderRadius: 20, paddingHorizontal: 14 },
  item: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 18 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
  icon: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  price: { fontSize: 18, fontFamily: display, color: brand.forest },
  offer: { fontWeight: "700", fontSize: 13, color: brand.forest },
  summary: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
});
