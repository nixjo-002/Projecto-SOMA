import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { brand, display } from "../brand";
import { SomaMascot, useSetting } from "../components/SomaMascot";
import DotTexture from "../components/DotTexture";
import { money, plural } from "../member/format";
import { cashStatus } from "./cashStatus";
import type { CashView } from "./types";
import type { ReceiptsView } from "./receipts";

export function AdminPanel({ children }: React.PropsWithChildren) {
  const motion = useSetting("motion");
  const [offset] = useState(() => new Animated.Value(motion ? 5 : 0));
  useEffect(() => {
    if (!motion) return;
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active) return;
        if (reduced) {
          offset.setValue(0);
          return;
        }
        Animated.timing(offset, { toValue: 0, duration: 180, useNativeDriver: true }).start();
      })
      .catch(() => offset.setValue(0));
    return () => {
      active = false;
      offset.stopAnimation();
      offset.setValue(0);
    };
  }, [motion, offset]);
  return <Animated.View style={{ flex: 1, transform: [{ translateY: offset }] }}>{children}</Animated.View>;
}

export function AdminLoading({ receipts = false }: { receipts?: boolean }) {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaiting(true), 450);
    return () => clearTimeout(id);
  }, []);
  return (
    <>
      {waiting && <SomaMascot pose={receipts ? "review" : "notebook"} size={92} />}
      <ActivityIndicator color={brand.forest} />
      <Text style={{ color: brand.muted }}>
        {receipts ? "Consultando comprobantes…" : "Consultando saldos…"}
      </Text>
    </>
  );
}

type Props = {
  label: string;
  value: string;
  detail: string;
  pose?: React.ComponentProps<typeof SomaMascot>["pose"];
  children?: React.ReactNode;
};

function Summary({ label, value, detail, pose, children }: Props) {
  const { fontScale, width } = useWindowDimensions();
  const compact = fontScale > 1.25 || width < 345 || (value.startsWith("$") && value.length > 12);
  return (
    <View style={s.card}>
      <DotTexture />
      <View style={s.row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.label}>{label}</Text>
          <Text style={s.value} adjustsFontSizeToFit minimumFontScale={0.72} numberOfLines={compact ? 2 : 1}>
            {value}
          </Text>
        </View>
        {pose && !compact && <SomaMascot pose={pose} size={74} />}
      </View>
      <Text style={s.detail}>{detail}</Text>
      {children}
    </View>
  );
}

export function CashSummary({ totals: t, verified }: { totals: CashView["totals"]; verified: boolean }) {
  const status = cashStatus(t);
  const detail = {
    empty: "Aún no hay socios en este grupo.",
    clear: "Todos los socios saldaron sus cuotas.",
    current: "Sin atrasos. Quedan cuotas por vencer.",
    overdue:
      plural(t.overdueMembers, "socio con atraso", "socios con atraso") +
      (t.overdueFines > 0 ? " · " + money(t.overdueFines) + " en multas" : ""),
  }[status];
  return (
    <Summary
      label="SALDO VENCIDO"
      value={money(t.overdueTotal)}
      detail={detail}
      pose={!verified ? undefined : status === "clear" ? "ok" : status === "current" ? "calendar" : "notebook"}
    >
      <View style={[s.row, s.stats]}>
        <View style={{ flex: 1 }}>
          <Text style={s.small}>Pendiente del ciclo</Text>
          <Text style={s.number} adjustsFontSizeToFit numberOfLines={1}>{money(t.openTotal)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.small}>Sin saldo pendiente</Text>
          <Text style={s.number}>
            {t.clearMembers} de {t.members}
          </Text>
        </View>
      </View>
    </Summary>
  );
}

export function ReceiptSummary({ counts, verified }: { counts: ReceiptsView["counts"]; verified: boolean }) {
  const detail = [
    counts.unidentified ? counts.unidentified + " sin identificar" : "",
    counts.failures ? counts.failures + " con fallo técnico" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Summary
      label="COMPROBANTES"
      value={counts.open ? counts.open + " por revisar" : "Al día"}
      detail={
        counts.open
          ? detail || "Abre un envío para revisar el monto y el socio."
          : "No hay envíos pendientes de revisión."
      }
      pose={!verified ? undefined : counts.open ? "review" : "coffee"}
    />
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: brand.forest, borderRadius: 26, padding: 18, gap: 6, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontSize: 12, letterSpacing: 1.4, color: brand.goldSoft, fontWeight: "800" },
  value: { fontSize: 33, fontFamily: display, color: "white" },
  detail: { fontSize: 15, lineHeight: 21, color: "#F0F7F1" },
  stats: {
    borderTopWidth: 1,
    borderTopColor: "#FFFFFF35",
    paddingTop: 12,
    marginTop: 6,
    alignItems: "flex-start",
  },
  small: { fontSize: 13, color: "#DAEADE" },
  number: { fontSize: 18, fontFamily: display, color: "white", marginTop: 3 },
});
