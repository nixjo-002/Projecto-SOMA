import { useMemo, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Browse } from "../business/Browse";
import { searchRows } from "../business/navigation";
import { money } from "../business/model";
import { Card, Hero, Eyebrow, s } from "../member/ui";
import { periodName, longDay } from "../member/format";
import { GhostButton, Sheet } from "../member/finance/kit";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { FieldInput } from "../components/FieldInput";
import { Row } from "./ServiceRow";
import { movementList, filterMovements, reconciliation } from "./collections";
import type { Services, Transfer } from "./services";

const date = (d: string) => d.split("-").reverse().join("/");
export default function Collections({
  data,
  open,
  onGroup,
  month,
  choose,
}: {
  data: Services;
  open: (id: string) => void;
  onGroup: (slug: string) => void;
  month: string;
  choose: (m: string) => void;
}) {
  const [filter, filterBy] = useState("all");
  const [term, search] = useState("");
  const [limit, more] = useState(12);
  const [selected, select] = useState("");
  const months = data.collections ?? [];
  const current =
    months.find((m) => m.month === month) ?? months.find((m) => m.month === data.today.slice(0, 7));
  const rows = useMemo(() => (current ? movementList(data, current) : []), [data, current]);
  if (!current)
    return (
      <Card>
        <Text style={s.text}>Actualiza para consultar la recaudación.</Text>
      </Card>
    );
  const options = [
    { key: "all", label: "Todos", amount: current.total },
    ...data.plans
      .filter((p) => current.amounts[p.code] > 0)
      .map((p) => ({ key: "plan/" + p.code, label: p.title, amount: current.amounts[p.code] })),
    ...(current.transfers.length ? [{ key: "group", label: "Grupos", amount: current.groups }] : []),
    ...(current.flagged ? [{ key: "issues", label: "Por revisar", amount: current.flagged }] : []),
  ];
  const active = options.find((o) => o.key === filter) ?? options[0];
  const visible = searchRows(filterMovements(rows, active.key), term, (x) => x.search);
  const detail = rows.find((x) => x.key === selected);
  function reset(key = "all") {
    filterBy(key);
    search("");
    more(12);
    select("");
  }
  const close = () => select("");
  return (
    <>
      <Hero>
        <Tap
          disabled={months.length < 2}
          accessibilityRole="button"
          onPress={() => select("month")}
          style={c.period}
        >
          <Ionicons name="calendar-outline" size={19} color={brand.goldSoft} />
          <Text style={c.month}>{periodName(current.month)}</Text>
          {months.length > 1 && <Ionicons name="chevron-down" size={17} color="white" />}
        </Tap>
        <Text style={s.heroTitle}>{money(current.total)}</Text>
        <Text style={s.heroText}>Total registrado del mes</Text>
        {!!rows.length && (
          <View style={c.split}>
            {[
              ["Planes", current.individual],
              ["Grupos", current.groups],
            ].map(([label, value]) => (
              <View key={label} style={{ flex: 1 }}>
                <Text style={c.caption}>{label}</Text>
                <Text style={c.value}>{money(Number(value))}</Text>
              </View>
            ))}
          </View>
        )}
      </Hero>
      {current.flagged > 0 && (
        <Tap
          accessibilityRole="button"
          style={c.alert}
          onPress={() => reset(active.key === "issues" ? "all" : "issues")}
        >
          <Ionicons name="alert-circle-outline" size={22} color="#82500B" />
          <Text style={[s.label, { flex: 1 }]}>{money(current.flagged)} del total por conciliar</Text>
          <Text style={c.link}>{active.key === "issues" ? "Ver todos" : "Revisar"}</Text>
        </Tap>
      )}
      {!rows.length ? (
        <Card style={{ alignItems: "center", paddingVertical: 26 }}>
          <Ionicons name="receipt-outline" size={32} color={brand.forest} />
          <Text style={c.heading}>Sin cobros este mes</Text>
          {months.length > 1 && <GhostButton label="Consultar otro mes" onPress={() => select("month")} />}
        </Card>
      ) : (
        <>
          <View style={c.head}>
            <Text style={c.heading}>Movimientos</Text>
            <Tap accessibilityRole="button" onPress={() => select("filters")} style={c.filter}>
              <Ionicons name="options-outline" size={18} color={brand.forest} />
              <Text style={[c.link, { flexShrink: 1 }]}>
                {active.key === "all" ? "Desglose" : active.label}
              </Text>
            </Tap>
          </View>
          <View style={{ justifyContent: "center" }}>
            <FieldInput
              accessibilityLabel="Buscar por cliente, grupo, plan o referencia"
              placeholder="Cliente, grupo o referencia"
              value={term}
              onChangeText={(v) => {
                search(v);
                more(12);
              }}
              autoCorrect={false}
              returnKeyType="search"
              style={{ paddingLeft: 41, paddingRight: 44, fontSize: 15, backgroundColor: brand.surface }}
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
          {(!!term || active.key !== "all") && (
            <View style={c.head}>
              <Text style={s.label}>
                {visible.length
                  ? visible.length + " · " + money(visible.reduce((sum, x) => sum + x.cents, 0))
                  : "Sin coincidencias"}
              </Text>
              <Tap accessibilityRole="button" onPress={() => reset()} style={{ paddingVertical: 12 }}>
                <Text style={c.link}>Limpiar filtros</Text>
              </Tap>
            </View>
          )}
          {visible.slice(0, limit).map((x, i) => {
            const group = x.kind === "group";
            const issue = group && x.entry.reconciliation !== "matched";
            return (
              <View key={x.key} style={{ gap: 7 }}>
                {visible[i - 1]?.day !== x.day && <Eyebrow>{longDay(x.day, data.today)}</Eyebrow>}
                <Tap accessibilityRole="button" onPress={() => select(x.key)} style={c.item}>
                  <View
                    style={[
                      c.icon,
                      group && { backgroundColor: "#E2EFF6" },
                      issue && { backgroundColor: brand.goldWash },
                    ]}
                  >
                    <Ionicons
                      name={issue ? "alert-circle-outline" : group ? "people-outline" : "receipt-outline"}
                      size={21}
                      color={issue ? "#82500B" : group ? brand.finance : brand.forest}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.label}>{x.name}</Text>
                    <Text style={s.small}>{group ? "Gestión · " + periodName(x.entry.period) : x.label}</Text>
                    {issue && <Text style={c.warn}>Por conciliar</Text>}
                  </View>
                  <Text style={s.label}>{money(x.cents)}</Text>
                  <Ionicons name="chevron-forward" size={16} color={brand.muted} />
                </Tap>
              </View>
            );
          })}
          {visible.length > limit && (
            <GhostButton label="Ver más movimientos" onPress={() => more(limit + 12)} />
          )}
        </>
      )}
      {selected === "month" && (
        <Sheet visible title="Elegir mes" onClose={close}>
          <Browse items={months} hint="Buscar mes o año" label={(m) => periodName(m.month)}>
            {(m) => (
              <Row
                key={m.month}
                title={periodName(m.month)}
                value={money(m.total)}
                detail={m.flagged ? "Por conciliar" : undefined}
                open={() => {
                  choose(m.month);
                  reset();
                }}
              />
            )}
          </Browse>
        </Sheet>
      )}
      {selected === "filters" && (
        <Sheet visible title="Desglose del mes" subtitle={periodName(current.month)} onClose={close}>
          {options
            .filter((o) => o.key !== "issues")
            .map((o) => (
              <Row key={o.key} title={o.label} value={money(o.amount)} open={() => reset(o.key)} />
            ))}
          {!!current.transfers.length && (
            <>
              <View style={s.divider} />
              <Eyebrow>De los ingresos de grupos</Eyebrow>
              <Row title="Conciliados" value={money(current.matched)} />
              {!!current.flagged && (
                <Row title="Por revisar" value={money(current.flagged)} open={() => reset("issues")} />
              )}
            </>
          )}
        </Sheet>
      )}
      {detail?.kind === "payment" && (
        <Sheet visible title={detail.name} subtitle={detail.label} onClose={close}>
          <Hero>
            <Eyebrow light>Recibido el {date(detail.day)}</Eyebrow>
            <Text style={s.heroTitle}>{money(detail.cents)}</Text>
          </Hero>
          <Row title="Referencia" detail={detail.entry.reference || "Sin referencia"} />
          <Row title="Vencimiento registrado" value={date(detail.entry.ends)} />
          {(detail.entry.units ?? 1) > 1 && (
            <Row title="Cantidad" value={detail.entry.units + " × " + money(detail.entry.cents)} />
          )}
          {!!detail.entry.discount && (
            <Row
              title="Descuento aplicado"
              value={money(detail.entry.discount)}
              detail={detail.entry.reason ?? undefined}
            />
          )}
          {!!detail.entry.actor && <Row title="Registrado por" detail={detail.entry.actor} />}
          {detail.hasClient && (
            <GhostButton
              label="Ver cliente"
              onPress={() => {
                close();
                open(detail.entry.target);
              }}
            />
          )}
        </Sheet>
      )}
      {detail?.kind === "group" && (
        <TransferDetail
          entry={detail.entry}
          name={detail.name}
          slug={detail.slug}
          onGroup={onGroup}
          close={close}
        />
      )}
    </>
  );
}
function TransferDetail({
  entry,
  name,
  slug,
  onGroup,
  close,
}: {
  entry: Transfer;
  name: string;
  slug?: string | null;
  onGroup: (slug: string) => void;
  close: () => void;
}) {
  return (
    <Sheet visible title={name} subtitle={"Gestión de " + periodName(entry.period)} onClose={close}>
      <Hero>
        <Eyebrow light>Entrega del {date(entry.day)}</Eyebrow>
        <Text style={s.heroTitle}>{money(entry.cents)}</Text>
        <Text style={s.heroText}>{entry.name}</Text>
      </Hero>
      <Text style={entry.reconciliation === "matched" ? s.label : s.fine}>
        {reconciliation[entry.reconciliation]}
      </Text>
      <Text style={s.small}>Comparación con el ingreso personal vinculado en SOMA.</Text>
      <View style={s.divider} />
      <Eyebrow>Origen al cierre</Eyebrow>
      <Row title="Pagado por socios" value={money(entry.paid)} />
      <Row title="Anticipo de ahorros" value={money(entry.coveredSavings)} />
      <Row title="Anticipo del fondo" value={money(entry.coveredFund)} />
      <View style={s.divider} />
      <Row title="Pendiente de recuperar hoy" value={money(entry.outstanding)} />
      <Text style={s.small}>
        Los pagos posteriores reducen el anticipo pendiente. La entrega original se contabiliza una sola vez.
      </Text>
      {slug && <GhostButton label="Abrir configuración del grupo" onPress={() => onGroup(slug)} />}
    </Sheet>
  );
}
const c = StyleSheet.create({
  period: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, alignSelf: "flex-start" },
  month: { fontWeight: "700", color: "white", fontSize: 16, textTransform: "capitalize" },
  split: {
    flexDirection: "row",
    gap: 12,
    borderTopWidth: 1,
    borderColor: "#ffffff35",
    paddingTop: 12,
    marginTop: 8,
  },
  caption: { color: "#DAE9DC", fontSize: 13 },
  value: { color: "white", fontSize: 18, fontFamily: display },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  heading: { fontFamily: display, fontSize: 20, color: brand.ink },
  filter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 16,
    paddingHorizontal: 12,
    backgroundColor: brand.inactive,
    maxWidth: "100%",
  },
  link: { fontWeight: "700", color: brand.forest, fontSize: 14 },
  alert: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 14,
    backgroundColor: brand.goldWash,
    borderRadius: 16,
  },
  warn: { fontWeight: "700", color: "#82500B", fontSize: 13 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: brand.surface,
    borderRadius: 17,
    gap: 9,
    padding: 13,
  },
  icon: {
    backgroundColor: "#E6F1E7",
    alignItems: "center",
    justifyContent: "center",
    width: 38,
    height: 38,
    borderRadius: 13,
  },
});
