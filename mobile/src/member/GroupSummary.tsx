import { useTabPreferences } from "../components/TabPreferences";
import { memberEntry } from "../tabOrder";
import { FineSummary } from "./LoanFine";
import { useState, useEffect } from "react";
import { SomaMascot, useSetting } from "../components/SomaMascot";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import type { Group } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { homeSummary, summaryPose } from "./homeSummary";
import { money } from "./format";
import { Bar, BigMoney, Card, Row, s } from "./ui";
import type { PanelCard } from "./panelGroups";

type Props = {
  group: Group;
  data?: PanelCard;
  savedAt?: number | null;
  unavailable: boolean;
  onOpen: () => void;
};

export function GroupSummary({ group, data, savedAt, unavailable, onOpen }: Props) {
  const { orders } = useTabPreferences();
  const path = `/socio/${group.slug}` as const;
  const payment = data && homeSummary(data);
  const closeout = data?.closeout;
  const pose = data && summaryPose(data);
  const show = useSetting("show");
  const [tip, setTip] = useState<number | null>(null);
  useEffect(() => {
    if (tip === null) return;
    const timer = setTimeout(() => setTip(null), 3500);
    return () => clearTimeout(timer);
  }, [tip]);
  const tips = savedAt ? ["Estás viendo una copia guardada.", "Conéctate para actualizar los valores."]
    : pose === "success" ? ["¡Ciclo cerrado!", "El detalle del cierre está en Grupo."]
    : pose === "calendar" ? ["En Pagos puedes ver cada cuota.", "Toca el monto pendiente para ver los detalles."]
    : ["¡Estás al día!", "Cada aporte suma. ¡Buen trabajo!"];
  const open = () => { onOpen(); router.push(memberEntry(group.slug, orders.member)); };
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Tap accessibilityRole="button" accessibilityHint="Abrir resumen del grupo" onPress={open} style={{gap:5}}>
        <Row>
          <Text style={styles.cycle}>CICLO {group.cycleYear}</Text>
          <Ionicons name="arrow-forward" size={21} color="white" />
        </Row>
        <Text style={s.heroTitle}>{group.name}</Text>
        </Tap>
        {data ? (
          <>
            <Row>
              <Tap accessibilityRole="button" onPress={open} style={{flex:1}}>
                <Text style={s.heroText}>{closeout ? "Por recibir del cierre" : "Tu ahorro acumulado"}</Text>
                <BigMoney light value={closeout ? closeout.remaining : data.savings.saved} size={38} />
              </Tap>
              {show && pose && (
                <Tap accessibilityRole="button" accessibilityLabel="Tocar a SOMA"
                  onPress={() => setTip(last => last === null ? Math.floor(Math.random() * 2) : 1 - last)}>
                  <SomaMascot size={76} pose={tip === null ? pose : tip ? "hello" : "ok"} />
                </Tap>
              )}
            </Row>
            {show && pose && tip !== null && (
              <Text accessibilityLiveRegion="polite" style={styles.tip}>{tips[tip]}</Text>
            )}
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
      </View>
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
      {payment?.overdue && !!data?.due.overdueFines && <View style={{paddingHorizontal:18,paddingBottom:18}}>
        <FineSummary lines={data.due.fineLines??[]} total={data.due.overdueTotal} fines={data.due.overdueFines} today={data.today} offline={!!savedAt}/>
      </View>}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, gap: 0, overflow: "hidden" },
  header: { backgroundColor: brand.forest, padding: 20, gap: 5 },
  tip: { backgroundColor: "#F7EFDA", color: brand.forest, padding: 10, borderRadius: 14, fontWeight: "600" },
  cycle: { flex: 1, color: brand.goldSoft, fontWeight: "800", letterSpacing: 1.5, fontSize: 13 },
  action: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 15, gap: 12, minHeight: 52 },
  alert: { color: "#B42318" },
});
