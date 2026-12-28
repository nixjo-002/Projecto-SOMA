import React from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "./ActionButton";
import { InlineNotice } from "./InlineNotice";
import { brand, display, radius, space, typography } from "../brand";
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
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={st.overlay}>
        <Tap style={StyleSheet.absoluteFill} accessible={false} importantForAccessibility="no" onPress={onClose} />
        <View style={[st.sheet, { maxHeight: "92%" }]} accessibilityViewIsModal>
          <ScrollView
            contentContainerStyle={[st.content, { paddingBottom: 20 + insets.bottom }]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={st.handle} />
            {spec.icon ? (
              <View style={[st.icon, danger && { backgroundColor: "#FBE7E3" }]}>
                <Ionicons name={spec.icon} size={26} color={danger ? brand.danger : brand.forest} />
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
            {spec.note && <InlineNotice>{spec.note}</InlineNotice>}
            <View style={st.actions}>
              {spec.actions.map((action) => {
                const tone = action.tone ?? "primary";
                return (
                  <ActionButton
                    key={action.label}
                    label={action.label}
                    icon={action.icon}
                    variant={tone === "cancel" ? "text" : "filled"}
                    tone={tone === "danger" ? "danger" : "forest"}
                    onPress={() => {
                      onClose();
                      action.onPress?.();
                    }}
                  />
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
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: brand.scrim },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: "hidden",
  },
  content: { paddingHorizontal: space.sheet, paddingTop: 10, gap: 10 },
  handle: {
    alignSelf: "center",
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: brand.line,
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
  title: typography.heading,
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
  actions: { gap: 6, marginTop: 6 },
});
