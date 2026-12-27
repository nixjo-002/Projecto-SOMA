import type { ComponentProps } from "react";
import { Text, View, StyleSheet } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { BusinessMark } from "../business/BusinessMark";
import { palette, type PanelIdentity } from "../business/panelIdentity";
import { brand } from "../brand";
import { Card, Hero, s } from "./ui";
import { shortcuts } from "../business/shortcuts";
import { deliveryHint, financeHint, homePriority } from "./homePriorities";
import type { ServiceCatalog, availableModules } from "./serviceNavigation";

type Icon = ComponentProps<typeof Ionicons>["name"];
type Action = { label: string; icon: Icon; press: () => void };
function Service({
  title,
  hint,
  icon,
  open,
  primary,
  identity,
  accent,
  actions,
}: {
  title: string;
  hint: string;
  icon: Icon;
  open: () => void;
  primary: boolean;
  accent?: string;
  identity?: PanelIdentity | null;
  actions: Action[];
}) {
  const color = accent ?? palette(identity?.theme).color;
  const Surface = primary ? Hero : Card;
  return (
    <Surface style={{ gap: 12, backgroundColor: primary ? color : brand.surface }}>
      <Tap accessibilityRole="button" onPress={open} style={[s.row, { minHeight: 50 }]}>
        {identity ? (
          <BusinessMark name={title} theme={identity.theme} logo={identity.logo} size={48} />
        ) : (
          <Ionicons name={icon} size={25} color={primary ? brand.goldSoft : color} />
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={primary ? s.heroTitle : s.title}>{title}</Text>
          <Text style={primary ? s.heroText : s.text}>{hint}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={primary ? "white" : color} />
      </Tap>
      {!!actions.length && (
        <View style={styles.actions}>
          {actions.map(({ label, icon, press }) => (
            <Tap
              key={label}
              accessibilityRole="button"
              onPress={press}
              style={[styles.action, primary && styles.light]}
            >
              <Ionicons name={icon} color={primary ? brand.goldSoft : color} size={19} />
              <Text style={[styles.label, { color: primary ? "white" : color }]}>{label}</Text>
            </Tap>
          ))}
        </View>
      )}
    </Surface>
  );
}
export function HomeServices({
  catalog,
  modules,
  offline,
  hasGroup,
}: {
  catalog?: ServiceCatalog;
  modules: ReturnType<typeof availableModules>;
  offline: boolean;
  hasGroup: boolean;
}) {
  const today = catalog?.today ?? "";
  const home = offline ? undefined : catalog?.home;
  const first = modules.finanzas && (!modules.negocio || homePriority(home, today) === "personal");
  const finance = (action: string) => router.navigate({ pathname: "/socio/finanzas", params: { action } });
  const personal = modules.finanzas && (
    <Service
      key="personal"
      accent={brand.finance}
      title="Mis finanzas"
      icon="wallet-outline"
      primary={!hasGroup && first}
      hint={financeHint(home?.reminders)}
      open={() => finance(home?.reminders ? "agenda" : "summary")}
      actions={[
        { label: "Gasto", icon: "arrow-up-circle-outline", press: () => finance("expense") },
        { label: "Ingreso", icon: "arrow-down-circle-outline", press: () => finance("income") },
      ]}
    />
  );
  const name = catalog?.identity?.name ?? catalog?.shopName;
  const business = modules.negocio && (
    <Service
      key="business"
      identity={catalog?.identity}
      title={name || "Mi negocio"}
      icon="storefront-outline"
      primary={!hasGroup && !first}
      hint={name ? deliveryHint(home?.deliveries, today) : "Configura tu negocio para empezar a vender"}
      open={() =>
        home?.deliveries?.open
          ? router.push({ pathname: "/socio/negocio", params: { section: "order" } })
          : router.push("/socio/negocio")
      }
      actions={
        name
          ? shortcuts.slice(0, hasGroup || modules.finanzas ? 2 : 4).map(([section, label, icon]) => ({
              label: section === "order" ? "Ventas" : section === "quote" ? "Cotizar" : label,
              icon,
              press: () => router.push({ pathname: "/socio/negocio", params: { section } }),
            }))
          : []
      }
    />
  );
  return (
    <>
      {first ? personal : business}
      {first ? business : personal}
    </>
  );
}
const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    flexBasis: "46%",
    flexGrow: 1,
    flexDirection: "row",
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 14,
    gap: 6,
    backgroundColor: brand.paper,
  },
  light: { backgroundColor: "#ffffff19" },
  label: { fontWeight: "700", fontSize: 15, flexShrink: 1, color: brand.forest },
});
