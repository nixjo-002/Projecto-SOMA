import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import type { Group } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { homeSummary } from "./homeSummary";
import { money } from "./format";
import { Bar, BigMoney, Card, Row, s } from "./ui";
import type { MemberGroupView } from "./types";

type Props = {
  group: Group;
  data?: MemberGroupView;
  savedAt?: number | null;
  unavailable: boolean;
  onOpen: () => void;
};

export function GroupSummary({ group, data, savedAt, unavailable, onOpen }: Props) {
  const path = `/socio/${group.slug}` as const;
  const payment = data && homeSummary(data);
  const closeout = data?.closeout;
  return (
    <Card style={styles.card}>
      <Tap accessibilityRole="button" accessibilityHint="Abrir resumen del grupo" onPress={() => { onOpen(); router.push(path); }} style={styles.header}>
        <Row>
          <Text style={styles.cycle}>CICLO {group.cycleYear}</Text>
          <Ionicons name="arrow-forward" size={21} color="white" />
        </Row>
        <Text style={s.heroTitle}>{group.name}</Text>
        {data ? (
          <>
            <Text style={s.heroText}>{closeout ? "Por recibir del cierre" : "Tu ahorro acumulado"}</Text>
            <BigMoney light value={closeout ? closeout.remaining : data.savings.saved} size={38} />
            {closeout ? (
              <Text style={s.heroText}>Entregado {money(closeout.paid)} de {money(closeout.entitlement)}</Text>
            ) : data.savings.target > 0 ? (
              <>
                <Bar pct={data.savings.pct} height={6} />
                <Text style={s.heroText}>Meta del ciclo · {money(data.savings.target)}</Text>
              </>
            ) : null}
            {savedAt ? <Text style={s.heroText}>Copia del {new Date(savedAt).toLocaleString("es-EC")}</Text> : null}
          </>
        ) : <Text style={s.heroText}>{unavailable ? "Resumen no disponible · Abrir grupo" : "Consultando tu ahorro…"}</Text>}
      </Tap>
      {payment ? (
        <Tap accessibilityRole="button" accessibilityHint="Ver pagos" onPress={() => { onOpen(); router.push(`${path}/pagos`); }} style={styles.action}>
          <Ionicons name={payment.overdue ? "alert-circle" : payment.amount === null ? "checkmark-circle" : "calendar-outline"} size={24} color={payment.overdue ? "#B42318" : brand.forest} />
          <View style={{ flex: 1 }}>
            <Text style={[s.label, payment.overdue && styles.alert]}>{payment.label}</Text>
            {payment.amount !== null ? <Text style={[s.title, payment.overdue && styles.alert]}>{money(payment.amount)}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color={brand.muted} />
        </Tap>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, gap: 0, overflow: "hidden" },
  header: { backgroundColor: brand.forest, padding: 20, gap: 5 },
  cycle: { flex: 1, color: brand.goldSoft, fontWeight: "800", letterSpacing: 1.5, fontSize: 13 },
  action: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 15, gap: 12, minHeight: 52 },
  alert: { color: "#B42318" },
});
