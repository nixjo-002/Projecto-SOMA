import { InlineNotice } from "../components/InlineNotice";
import { SomaMascot } from "../components/SomaMascot";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { brand } from "../brand";
import { type MonthState } from "./types";
import { s as ui } from "./ui";
import Tap from "../components/Tap";

export const STATE_COLOR: Record<MonthState, string> = {
  paid: "#2E7D4F",
  partial: "#C9A24A",
  overdue: "#C2412D",
  upcoming: "#CFC9B8",
  none: "#ECE9DF",
};
export const STATE_LABEL: Record<MonthState, string> = {
  paid: "Al día",
  partial: "Abonado",
  overdue: "Atrasado",
  upcoming: "Por pagar",
  none: "Sin valores",
};

export function DataLoading({ label = "Consultando tus datos…" }: { label?: string }) {
  return (
    <View style={{ alignItems: "center", gap: 12, paddingVertical: 18 }}>
      <SomaMascot pose="notebook" size={104} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <ActivityIndicator color={brand.forest} />
        <Text style={ui.text}>{label}</Text>
      </View>
    </View>
  );
}

export function Loading({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <View style={st.center}>
      {error ? (
        <>
          <Text style={[ui.text, { textAlign: "center" }]}>{error}</Text>
          {onRetry ? (
            <Tap accessibilityRole="button" onPress={onRetry} style={st.retry}>
              <Text style={st.retryText}>Reintentar</Text>
            </Tap>
          ) : null}
        </>
      ) : (
        <DataLoading />
      )}
    </View>
  );
}

export function ErrorBanner({ text }: { text: string }) {
  return text ? <InlineNotice error>{text}</InlineNotice> : null;
}

export const savedLabel = (savedAt: number) =>
  new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(savedAt));

/** Sin internet: lo que se ve es la última copia guardada (docs/app-sin-internet.md). */
export function OfflineBanner({ savedAt, manual = false }: { savedAt: number | null; manual?: boolean }) {
  if (savedAt === null) return null;
  return (
    <View style={st.offline} accessibilityRole="alert">
      {!manual && <SomaMascot pose="offline" size={52} />}
      <View style={{flex:1,gap:2}}>
      <Text style={st.offlineTitle}>{manual ? "Copia local · Sin verificar" : "Sin internet"}</Text>
      <Text style={st.offlineText}>Última copia · {savedLabel(savedAt).replace(/\.$/, "")}</Text>
      <Text style={st.offlineText}>{manual ? "Actualiza con conexión para operar." : "Se actualiza al volver la conexión."}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  offline: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  offlineTitle: { color: "#7A5B14", fontSize: 15, fontWeight: "800" },
  offlineText: { color: brand.muted, fontSize: 14, lineHeight: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14, backgroundColor: brand.paper },
  retry: { backgroundColor: brand.forest, borderRadius: 16, paddingHorizontal: 22, minHeight: 48, justifyContent: "center" },
  retryText: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },
});
