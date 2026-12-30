import { AdminPayouts } from "./AdminPayouts";
import { CycleAdjustment } from "./CycleAdjustment";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import Tap from "../components/Tap";
import { brand, typography } from "../brand";
import { money, periodName, shortDay } from "../member/format";
import { FormError, GhostButton, Sheet, TextBox } from "../member/finance/kit";
import { Card, Row, s } from "../member/ui";
import { FineReceipt } from "../member/FineReceipt";
import { balanceRows, type Balances } from "./cycle";
import { ManualPayment } from "./ManualPayment";
import { forgetCash } from "../offline/store";

type Props = {
  session: Session;
  slug: string;
  admin: boolean;
  period: string | null;
  end: () => void;
  manage: (period: string) => void;
};
const dollars = (cents: number) => money(cents / 100);
export function CycleBalances({ session, slug, admin, period, end, manage }: Props) {
  const [data, set] = useState<Balances>();
  const [query, search] = useState("");
  const [month, pick] = useState<number>();
  const [annual, toggle] = useState(false);
  const [selected, show] = useState("");
  const [payouts, openPayouts] = useState(false);
  const [adjusting, adjust] = useState(false);
  const [paying, pay] = useState(false);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const reload = () => {
    fail("");
    retry((v) => v + 1);
  };
  useEffect(() => {
    let active = true;
    api<Balances>("manage/groups/" + slug + "/cycle/" + (admin ? "admin" : "fees"), session)
      .then((value) => {
        if (active) set(value);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, slug, admin, end, attempt]);
  const initial = period || data?.today.slice(0, 7) || "";
  const index =
    month ??
    (Number(initial.slice(0, 4)) === data?.year
      ? Number(initial.slice(5, 7))
      : Number(initial.slice(0, 4)) < Number(data?.year)
        ? 1
        : 12);
  const current = String(data?.year) + "-" + String(index).padStart(2, "0");
  const rows = useMemo(
    () => (data ? balanceRows(data, annual ? "" : current, query) : []),
    [data, annual, current, query],
  );
  const person = rows.find((r) => r.id === selected);
  const finish = () => {
    void forgetCash(session.user.id, slug).catch(() => undefined);
    adjust(false);
    pay(false);
    show("");
    set(undefined);
    reload();
  };
  if (error)
    return (
      <View style={st.head}>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={reload} />
      </View>
    );
  if (!data) return <ActivityIndicator style={st.fill} color={brand.forest} />;
  return (
    <View style={st.fill}>
      <View style={st.head}>
        <Row>
          <Text style={[typography.title, st.fill]}>{admin ? "Cuotas de gestión" : "Aportes"}</Text>
          <Tap accessibilityRole="button" style={st.action} onPress={() => toggle(!annual)}>
            <Text style={s.label}>{annual ? "Ver mes" : "Ver año"}</Text>
          </Tap>
        </Row>
        <View style={st.summary}>
          <Row>
            <Tap
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              disabled={annual || index <= 1}
              style={st.arrow}
              onPress={() => pick(index - 1)}
            >
              {!annual && index > 1 && <Ionicons name="chevron-back" size={21} color="white" />}
            </Tap>
            <Text style={st.period}>{annual ? "Ciclo " + data.year : periodName(current)}</Text>
            <Tap
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              disabled={annual || index >= 12}
              style={st.arrow}
              onPress={() => pick(index + 1)}
            >
              {!annual && index < 12 && <Ionicons name="chevron-forward" size={21} color="white" />}
            </Tap>
          </Row>
          <Row>
            {(["paid", "pending"] as const).map((key) => (
              <View key={key} style={st.fill}>
                <Text style={st.caption}>{key === "paid" ? "Cobrado" : "Por cobrar"}</Text>
                <Text style={st.sum} adjustsFontSizeToFit numberOfLines={1}>
                  {dollars(rows.reduce((n, r) => n + r[key], 0))}
                </Text>
              </View>
            ))}
          </Row>
          {!annual && rows.some((r) => r.lines.some((l) => l.gift)) && (
            <Text style={st.caption}>Incluye el agasajo anual durante su plazo.</Text>
          )}
        </View>
        <TextBox
          value={query}
          onChangeText={search}
          placeholder="Buscar socio"
          accessibilityLabel="Buscar socio"
          autoCorrect={false}
        />
        <Row style={{ gap: 12 }}>
          {admin && (
            <Tap accessibilityRole="button" style={st.manage} onPress={() => openPayouts(true)}>
              <Ionicons name="wallet-outline" size={19} color={brand.forest} />
              <Text style={s.label}>Entregas</Text>
            </Tap>
          )}
          <Tap
            accessibilityRole="button"
            style={[st.manage, st.fill]}
            onPress={() => (session.role === "admin" ? adjust(true) : manage(current))}
          >
            <Text style={[s.label, st.fill]}>
              {session.role === "admin"
                ? "Administrar cargos"
                : admin
                  ? "Configuración"
                  : "Configuración de aportes"}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={brand.muted} />
          </Tap>
        </Row>
      </View>
      {payouts && (
        <AdminPayouts
          session={session}
          slug={slug}
          end={end}
          close={() => openPayouts(false)}
          changed={() => {
            reload();
            void forgetCash(session.user.id, slug).catch(() => undefined);
          }}
        />
      )}
      {adjusting && (
        <CycleAdjustment
          slug={slug}
          session={session}
          current={current}
          data={data}
          admin={admin}
          end={end}
          close={() => adjust(false)}
          done={finish}
          manage={() => {
            adjust(false);
            manage(current);
          }}
        />
      )}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={st.list}
        keyboardShouldPersistTaps="handled"
        onRefresh={reload}
        refreshing={false}
        ListEmptyComponent={
          <Text style={s.small}>{query ? "Sin coincidencias." : "Sin cargos en este período."}</Text>
        }
        renderItem={({ item }) => (
          <Tap style={st.item} accessibilityRole="button" onPress={() => show(item.id)}>
            <Row>
              <Text style={[s.label, st.fill]}>{item.name}</Text>
              <Text style={[s.label, { color: item.pending ? "#925119" : brand.forest }]}>
                {item.pending ? dollars(item.pending) : "Al día"}
              </Text>
            </Row>
            <Text style={s.small}>
              {item.pending ? "Por cobrar" : "Cobrado"}
              {item.pending && item.paid
                ? " · Abonado " + dollars(item.paid)
                : !item.pending
                  ? " · " + dollars(item.paid)
                  : ""}
              {item.fine ? " · Multa " + dollars(item.fine) : ""}
              {item.finePaid ? " · Multa pagada " + dollars(item.finePaid) : ""}
            </Text>
          </Tap>
        )}
      />
      {person &&
        (paying ? (
          <ManualPayment
            session={session}
            slug={slug}
            member={person.id}
            period={annual ? undefined : current}
            onClose={() => pay(false)}
            onDone={finish}
            onSavingsDone={finish}
            onSessionEnd={end}
          />
        ) : (
          <Sheet
            visible
            fullHeight
            title={person.name}
            subtitle={annual ? "Ciclo " + data.year : periodName(current)}
            onClose={() => show("")}
          >
            {person.pending > 0 && <GhostButton label="Registrar pago en Caja" onPress={() => pay(true)} />}
            {person.lines.map((line) => (
              <Card key={line.id}>
                <Text style={s.label}>
                  {line.label} · {line.gift ? "Anual" : periodName(line.period)}
                </Text>
                <Text style={s.small}>Vencimiento · {shortDay(line.due)}</Text>
                {line.settled && <Text style={s.small}>Gestión entregada a la administración</Text>}
                <Row>
                  <Text style={s.small}>Cobrado</Text>
                  <Text style={s.label}>{dollars(line.paid + line.finePaid)}</Text>
                </Row>
                <Row>
                  <Text style={s.small}>Por cobrar</Text>
                  <Text style={s.label}>{dollars(line.pending + line.fine)}</Text>
                </Row>
                <FineReceipt fine={line.finePaid / 100} base={line.paid / 100} />
                <FineReceipt fine={line.fine / 100} base={line.pending / 100} pending />
              </Card>
            ))}
          </Sheet>
        ))}
    </View>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  head: { padding: 16, gap: 10, paddingBottom: 4 },
  action: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
    backgroundColor: "#E7F2E9",
    borderRadius: 14,
  },
  summary: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
    backgroundColor: brand.forestDeep,
    borderRadius: 20,
  },
  period: { color: "white", fontWeight: "700", textTransform: "capitalize", fontSize: 16 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  caption: { color: "#D1E7D9", fontSize: 14 },
  sum: { ...typography.title, color: "white" },
  list: { gap: 9, padding: 16, paddingTop: 4 },
  item: { gap: 6, padding: 16, borderRadius: 16, backgroundColor: brand.surface },
  manage: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
});
