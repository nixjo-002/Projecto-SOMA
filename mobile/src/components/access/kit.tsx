import React from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ActionButton } from "../ActionButton";
import { InlineNotice } from "../InlineNotice";
import { brand, display, radius, space, typography } from "../../brand";
import DotTexture from "../DotTexture";
import Tap from "../Tap";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/**
 * Marco de las pantallas de acceso (docs/vincular-cuenta.md): encabezado verde de la marca y
 * una tarjeta blanca que lo monta, igual que el ingreso. Con `icon` el encabezado lleva un
 * símbolo y un título; sin él, el logo y «SOMA».
 */
export function AccessShell({ mascot, icon, avatar, title, subtitle, onBack, backLabel = "Volver", footer, children }: {
  mascot?: React.ReactNode;
  icon?: IconName;
  avatar?: string;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <KeyboardAvoidingView style={k.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={k.scroll} keyboardShouldPersistTaps="handled">
        <View style={k.hero}>
          <DotTexture corners={onBack ? "right" : "both"} />
          {onBack ? (
            <Tap accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={k.back} hitSlop={8}>
              <Ionicons name="chevron-back" size={22} color={brand.paper} />
              <Text style={k.backText}>{backLabel}</Text>
            </Tap>
          ) : null}
          {mascot ?? (avatar ? (
            <View style={k.avatarBig}><Text style={k.avatarBigText}>{avatar}</Text></View>
          ) : icon ? (
            <View style={k.heroIcon}><Ionicons name={icon} size={30} color={brand.gold} /></View>
          ) : (
            <Image source={require("../../../assets/soma-wordmark.png")} style={k.logo} accessibilityLabel="SOMA" accessibilityIgnoresInvertColors />
          ))}
          {title ? <Text style={k.heroTitle} accessibilityRole="header">{title}</Text> : <Text style={k.tagline}>Tus finanzas y las de tu grupo.</Text>}
          {subtitle ? <Text style={k.heroText}>{subtitle}</Text> : null}
        </View>
        <View style={k.card}>{children}</View>
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function PrimaryButton({ label, onPress, disabled, busy, icon = "arrow-forward" }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: IconName | null;
}) {
  return <ActionButton label={label} onPress={onPress} disabled={disabled} busy={busy} icon={icon} trailing />;
}

export function LinkButton({ label, onPress, icon, tone = "forest" }: { label: string; onPress: () => void; icon?: IconName; tone?: "forest" | "muted" | "danger" }) {
  return <ActionButton variant="text" label={label} onPress={onPress} icon={icon} tone={tone} />;
}

export function ErrorText({ text }: { text: string }) {
  return text ? <InlineNotice error>{text}</InlineNotice> : null;
}

export function Notice({ text }: { text: string }) {
  return text ? <InlineNotice announce>{text}</InlineNotice> : null;
}

/** Una opción grande con ícono (elegir huella o PIN, elegir cuenta). */
export function OptionRow({ icon, avatar, title, text, onPress, badge, style }: {
  icon?: IconName;
  avatar?: string;
  title: string;
  text?: string;
  onPress: () => void;
  badge?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={[title, text].filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [k.option, pressed && { backgroundColor: brand.goldWash }, style]}
    >
      {avatar ? (
        <View style={k.avatar}><Text numberOfLines={1} adjustsFontSizeToFit style={k.avatarText}>{avatar}</Text></View>
      ) : (
        <View style={k.optionIcon}><Ionicons name={icon || "ellipse"} size={24} color={brand.forest} /></View>
      )}
      <View style={k.fill}>
        <Text style={k.optionTitle}>{title}</Text>
        {text ? <Text style={k.optionText}>{text}</Text> : null}
        {badge ? <Text style={k.badge}>{badge}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={brand.muted} />
    </Tap>
  );
}

export const footerStyle = StyleSheet.create({
  footer: { alignItems: "center", paddingVertical: 16, minHeight: 44 },
  footerText: { color: brand.muted, fontSize: 13 },
});

export const k = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, backgroundColor: brand.paper, paddingBottom: 18 },
  hero: {
    backgroundColor: brand.forest,
    alignItems: "center",
    paddingTop: 36,
    paddingBottom: 64,
    paddingHorizontal: 28,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: "hidden",
  },
  back: { position: "absolute", top: 14, left: 12, flexDirection: "row", alignItems: "center", gap: 2, minHeight: 44, paddingRight: 8, zIndex: 2 },
  backText: { color: brand.paper, fontSize: 16, fontWeight: "700" },
  logo: { width: 220, height: 70 },
  tagline: { color: brand.goldSoft, fontSize: 16, marginTop: 4, textAlign: "center" },
  heroIcon: {
    width: 64, height: 64, borderRadius: 22, marginTop: 18, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(201,162,74,0.16)", borderWidth: 1.5, borderColor: "rgba(201,162,74,0.55)",
  },
  avatarBig: {
    width: 76, height: 76, borderRadius: 38, marginTop: 18, alignItems: "center", justifyContent: "center",
    backgroundColor: brand.forestDeep, borderWidth: 2, borderColor: brand.gold,
  },
  avatarBigText: { fontFamily: display, color: brand.gold, fontSize: 28 },
  heroTitle: { fontFamily: display, color: brand.paper, fontSize: 30, marginTop: 14, textAlign: "center" },
  heroText: { color: brand.goldSoft, fontSize: 16, lineHeight: 23, marginTop: 6, textAlign: "center" },
  card: {
    backgroundColor: "#fff",
    borderRadius: radius.hero,
    marginTop: -38,
    padding: space.sheet,
    gap: 10,
    maxWidth: 480,
    width: "92%",
    alignSelf: "center",
    shadowColor: brand.ink,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 1,
  },
  title: { fontFamily: display, color: brand.ink, fontSize: 26 },
  muted: typography.body,
  option: {
    flexDirection: "row", alignItems: "center", gap: 14, minHeight: 72, borderRadius: 18,
    borderWidth: 1, borderColor: brand.line, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: "#fff",
  },
  accountRow: {
    borderWidth: 0, borderRadius: 0, borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 0, gap: 12,
  },
  optionIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: brand.goldWash, alignItems: "center", justifyContent: "center" },
  optionTitle: { color: brand.ink, fontSize: 16, fontWeight: "800" },
  optionText: { color: brand.muted, fontSize: 14, lineHeight: 19, marginTop: 2 },
  badge: { color: brand.forest, fontSize: 13, fontWeight: "700", marginTop: 4 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: brand.forest, alignItems: "center", justifyContent: "center" },
  avatarText: { width: "100%", textAlign: "center", fontWeight: "800", color: brand.gold, fontSize: 17 },
});
