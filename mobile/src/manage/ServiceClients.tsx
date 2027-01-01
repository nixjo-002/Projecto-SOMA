import { useListField } from "../components/listMemory";
import { useMemo } from "react";
import { Text, View, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, display } from "../brand";
import { FieldInput } from "../components/FieldInput";
import Tap from "../components/Tap";
import { s } from "../member/ui";
import { GhostButton } from "../member/finance/kit";
import { indexedSearch } from "../business/navigation";
import { money } from "../business/model";
import { clientDirectory } from "./clientDirectory";
import type { Services, Review } from "./services";

const sections = ["Comprobantes por revisar", "Por vencer o vencidos", "Con servicios", "Otras cuentas"];
export function ServiceIcon({ service }: { service: string }) {
  const personal = service === "personal";
  return (
    <View style={[c.icon, { backgroundColor: personal ? "#E4F1F6" : "#E6F1E7" }]}>
      <Ionicons
        name={personal ? "wallet-outline" : "storefront-outline"}
        size={21}
        color={personal ? brand.finance : brand.forest}
      />
    </View>
  );
}
export function ServiceClients({
  data,
  open,
}: {
  data: Services;
  open: (id: string, review?: Review) => void;
}) {
  const people = useMemo(() => clientDirectory(data), [data]);
  const [term, change] = useListField<string>("services-search", "");
  const [pageSize, setSize] = useListField<string>("services-limit", "12");
  const limit = Number(pageSize);
  const more = (size: number) => setSize(String(size));
  const find = useMemo(() => indexedSearch(people, p => p.search), [people]);
  const rows = find(term);
  function search(v: string) {
    change(v);
    more(12);
  }
  return (
    <>
      <View style={{ justifyContent: "center" }}>
        <FieldInput
          accessibilityLabel="Buscar por nombre, cédula, teléfono, plan o referencia"
          placeholder="Nombre, cédula, teléfono o plan"
          value={term}
          onChangeText={search}
          autoCorrect={false}
          returnKeyType="search"
          style={{
            paddingLeft: 41,
            paddingRight: term ? 44 : 10,
            fontSize: 15,
            backgroundColor: brand.surface,
          }}
        />
        <Ionicons
          pointerEvents="none"
          name="search"
          size={20}
          color={brand.muted}
          style={{ position: "absolute", left: 13 }}
        />
        {!!term && (
          <Tap
            accessibilityRole="button"
            accessibilityLabel="Borrar búsqueda"
            onPress={() => search("")}
            style={{ position: "absolute", right: 0, padding: 12 }}
          >
            <Ionicons name="close-circle" size={21} color={brand.muted} />
          </Tap>
        )}
      </View>
      {!rows.length && (
        <Text style={s.text}>
          {term ? "Sin coincidencias. Prueba con otro nombre o plan." : "No hay clientes registrados."}
        </Text>
      )}
      {sections.map((label, index) => {
        const visible = rows.slice(0, limit).filter((p) => p.priority === index);
        if (!visible.length) return null;
        return (
          <View key={label} style={{ gap: 9 }}>
            <View style={c.head}>
              <Text style={c.heading}>{label}</Text>
              <Text style={c.count}>{rows.filter((p) => p.priority === index).length}</Text>
            </View>
            <View style={c.list}>
              {visible.map(({ id, name, user, services, proofs }, i) => {
                const legacy = user?.personal && !services.some((x) => x.service === "personal");
                const groups = user?.memberships.length ?? 0;
                return (
                  <View key={id} style={i ? c.line : undefined}>
                    <Tap
                      disabled={!user}
                      accessibilityRole="button"
                      onPress={() => open(id)}
                      style={c.person}
                    >
                      <View style={[c.avatar, index === 3 && { backgroundColor: brand.paper }]}>
                        <Text style={c.initials}>
                          {name
                            .split(/[^a-zA-ZÁÉÍÓÚÑÜáéíóúñü]+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join("")
                            .toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={s.label}>{name}</Text>
                        {user && !user.active && <Text style={c.expired}>Cuenta inactiva</Text>}
                        {services.map((x) => (
                          <View key={x.service} style={{ gap: 2, marginTop: 3 }}>
                            <Text style={s.small}>{x.title}</Text>
                            <View style={c.head}>
                              <Text
                                style={[
                                  c.state,
                                  x.attention && c.warn,
                                  x.status === "Vencido" && c.expired,
                                  x.status === "Pausado" && { color: brand.muted },
                                ]}
                              >
                                {x.status}
                              </Text>
                              <Text style={s.small}>
                                {x.status === "En gracia" ? "Hasta " : x.status === "Activo" ? "Vence " : ""}
                                {x.date.split("-").reverse().join("/")}
                              </Text>
                            </View>
                          </View>
                        ))}
                        {legacy && <Text style={s.small}>Finanzas personales · Perfil previo</Text>}
                        {!services.length && !legacy && !proofs.length && (
                          <Text style={s.small}>
                            {groups ? groups + (groups === 1 ? " grupo" : " grupos") : "Sin suscripción"}
                          </Text>
                        )}
                      </View>
                      {!!user && <Ionicons name="chevron-forward" color={brand.muted} size={17} />}
                    </Tap>
                    {proofs.map((p) => (
                      <Tap key={p.id} accessibilityRole="button" onPress={() => open(id, p)} style={c.proof}>
                        <Ionicons name="receipt-outline" color="#83500B" size={21} />
                        <View style={{ flex: 1 }}>
                          <Text style={s.label}>Revisar {money(p.cents)}</Text>
                          <Text style={s.small}>
                            {p.upgradeEnd
                              ? "Web proporcional"
                              : (data.plans.find((x) => x.code === p.plan)?.title ?? p.plan)}{" "}
                            · Ref. {p.reference}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={17} color={brand.muted} />
                      </Tap>
                    ))}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
      {rows.length > limit && (
        <GhostButton
          label={"Ver más clientes · " + limit + " de " + rows.length}
          onPress={() => more(limit + 12)}
        />
      )}
    </>
  );
}
const c = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  heading: { fontSize: 19, fontFamily: display, color: brand.ink },
  count: {
    fontWeight: "700",
    fontSize: 13,
    color: brand.forest,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: brand.inactive,
  },
  list: { borderRadius: 20, paddingHorizontal: 14, backgroundColor: brand.surface },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
  person: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 15 },
  avatar: {
    height: 39,
    width: 39,
    borderRadius: 20,
    backgroundColor: "#E4F0E6",
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontWeight: "700", color: brand.forest, fontSize: 14 },
  icon: { height: 40, width: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  state: { fontWeight: "700", fontSize: 13, color: brand.forest },
  expired: { fontWeight: "700", fontSize: 13, color: brand.danger },
  warn: { color: "#87520B" },
  proof: {
    backgroundColor: brand.goldWash,
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    marginBottom: 12,
  },
});
