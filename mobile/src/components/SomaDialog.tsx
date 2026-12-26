import React from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { brand, display } from "../brand";
import Tap from "./Tap";

// Diálogo con el formato de SOMA, en lugar del aviso gris del sistema (Alert.alert): hoja que
// sube desde abajo, título en Bricolage, botones grandes. El último botón «cancel» cierra.

export type SomaDialogAction = {
  label: string;
  tone?: "primary" | "danger" | "cancel";
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  onPress?: () => void;
};

export type SomaDialogSpec = {
  title: string;
  message?: string;
  details?: { label: string; value: string; highlight?: boolean }[];
  note?: string;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  tone?: "forest" | "danger";
  actions: SomaDialogAction[];
};

export default function SomaDialog({ spec, onClose }: { spec: SomaDialogSpec | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const danger = spec?.tone === "danger";
  if (!spec) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={st.overlay}>
        <Tap style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar" onPress={onClose} />
        <View style={[st.sheet, { maxHeight: "92%" }]} accessibilityViewIsModal>
          <ScrollView
            contentContainerStyle={[st.content, { paddingBottom: 20 + insets.bottom }]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={st.handle} />
            {spec.icon ? (
              <View style={[st.icon, danger && { backgroundColor: "#FBE7E3" }]}>
                <Ionicons name={spec.icon} size={26} color={danger ? "#B4321F" : brand.forest} />
              </View>
            ) : null}
            <Text style={st.title} accessibilityRole="header">
              {spec.title}
            </Text>
            {spec.message ? <Text style={st.message}>{spec.message}</Text> : null}
            {spec.details?.length ? (
              <View style={st.details}>
                {spec.details.map(({ label, value, highlight }) => (
                  <View key={label} style={st.row} accessible accessibilityLabel={label + ", " + value}>
                    <Text style={st.key}>{label}</Text>
                    <Text style={[st.value, highlight && st.amount]}>{value}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {spec.note && <Text style={st.note}>{spec.note}</Text>}
            <View style={st.actions}>
              {spec.actions.map((action) => {
                const tone = action.tone ?? "primary";
                return (
                  <Tap
                    key={action.label}
                    accessibilityRole="button"
                    onPress={() => {
                      onClose();
                      action.onPress?.();
                    }}
                    style={({ pressed }) => [
                      st.button,
                      tone === "primary" && st.primary,
                      tone === "danger" && st.danger,
                      tone === "cancel" && st.cancel,
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    {action.icon ? (
                      <Ionicons
                        name={action.icon}
                        size={20}
                        color={tone === "cancel" ? brand.forest : tone === "danger" ? "#FFFFFF" : brand.gold}
                      />
                    ) : null}
                    <Text style={[st.buttonText, tone === "cancel" && { color: brand.forest }]}>
                      {action.label}
                    </Text>
                  </Tap>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(19,37,26,0.45)" },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
  },
  content: { paddingHorizontal: 22, paddingTop: 10, gap: 10 },
  handle: {
    alignSelf: "center",
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#DDD8CB",
    marginBottom: 8,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: brand.goldWash,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: display, fontSize: 24, color: brand.ink },
  message: { fontSize: 16, lineHeight: 23, color: brand.muted },
  details: { borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 10 },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 12,
    rowGap: 3,
  },
  key: { color: brand.muted, fontSize: 15, lineHeight: 21 },
  value: { color: brand.ink, fontWeight: "700", fontSize: 16, fontVariant: ["tabular-nums"] },
  amount: { color: brand.forest, fontFamily: display, fontSize: 22, fontWeight: "normal" },
  note: { color: brand.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  actions: { gap: 6, marginTop: 6 },
  button: {
    minHeight: 54,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  primary: { backgroundColor: brand.forest },
  danger: { backgroundColor: "#B4321F" },
  cancel: { backgroundColor: "transparent" },
  buttonText: {
    flexShrink: 1,
    textAlign: "center",
    paddingVertical: 8,
    fontFamily: display,
    fontSize: 18,
    color: "#FFFFFF",
  },
});
