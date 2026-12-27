import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { StatusBar } from "expo-status-bar";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { brand } from "../../../brand";
import { Sheet } from "../../../member/finance/kit";
import type { AccountChoice } from "../../../member/types";
import { GroupAccount, MemberGroupSlug } from "../../../member/useMemberGroup";
import Tap from "../../../components/Tap";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const tabs: { name: string; title: string; icon: IconName; active: IconName }[] = [
  { name: "index", title: "Inicio", icon: "home-outline", active: "home" },
  { name: "pagos", title: "Pagos", icon: "wallet-outline", active: "wallet" },
  { name: "prestamo", title: "Préstamo", icon: "business-outline", active: "business" },
  { name: "grupo", title: "Grupo", icon: "people-outline", active: "people" },
];

// Un grupo del socio: barra superior verde con «Mis grupos» y cuatro pestañas nativas, una
// pregunta cada una (como el panel web): Inicio, Pagos, Préstamo y Grupo.
export default function GroupLayout() {
  const { slug = "", cuenta, nombre } = useLocalSearchParams<{ slug: string; cuenta?: string; nombre?: string }>();
  return <GroupTabs key={slug} slug={slug} initial={cuenta ? {id: cuenta, label: nombre || "A mi cargo", managed: true} : null} />;
}

function GroupTabs({ slug, initial }: { slug: string; initial: AccountChoice | null }) {
  const insets = useSafeAreaInsets();
  const [accounts, options] = React.useState<AccountChoice[]>([]);
  const [selected, choose] = React.useState<AccountChoice | null>(initial);
  const [open, show] = React.useState(false);
  const context = React.useMemo(() => ({ selected, options, choose }), [selected]);
  return (
    <GroupAccount.Provider value={context}>
    <MemberGroupSlug.Provider value={slug}>
    <View style={{ flex: 1, backgroundColor: brand.paper }}>
      <StatusBar style="light" />
      <View style={[st.top, { paddingTop: insets.top + 6 }]}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Volver al panel"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/socio"))}
          style={st.back}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          <Text style={st.backText}>Volver</Text>
        </Tap>
        {!accounts.length && !selected && (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexShrink: 1, paddingRight: 8 }}>
            <Ionicons name="people-outline" size={20} color={brand.goldSoft} />
            <Text style={[st.backText, { flexShrink: 1 }]}>Mi grupo</Text>
          </View>
        )}
        {accounts.length === 1 && accounts[0].label.length <= 12 && (!selected || selected.id === accounts[0].id) ? (
          <View style={{ flexDirection: "row", flexShrink: 1, backgroundColor: brand.forestDeep, borderRadius: 24, padding: 3 }}>
            {[null, accounts[0]].map(item => {
              const active = item?.id === selected?.id;
              return (
                <Tap key={item?.id ?? "own"} accessibilityRole="tab" accessibilityState={{ selected: active }}
                  onPress={() => choose(item)} style={{ flexShrink: 1, justifyContent: "center", paddingHorizontal: 14, minHeight: 40,
                    backgroundColor: active ? brand.goldWash : "transparent", borderRadius: 21 }}>
                  <Text numberOfLines={1} style={{ fontWeight: "700", color: active ? brand.forestDeep : "white" }}>
                    {item?.label ?? "Mi cuenta"}
                  </Text>
                </Tap>
              );
            })}
          </View>
        ) : (accounts.length > 0 || selected) && (
          <Tap accessibilityRole="button" accessibilityLabel="Cambiar de cuenta" onPress={() => show(true)}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, paddingHorizontal: 12, minHeight: 44, borderRadius: 22, backgroundColor: "#FFFFFF20" }}>
            <Ionicons name="person-circle-outline" size={20} color="white" />
            <Text numberOfLines={1} style={{ color: "white", fontWeight: "700", flexShrink: 1 }}>{selected?.label ?? "Mi cuenta"}</Text>
            <Ionicons name="chevron-down" size={18} color="white" />
          </Tap>
        )}
      </View>
      {open && <Sheet visible title="Cambiar de cuenta" subtitle="La selección se aplica a este grupo." onClose={() => show(false)}>
        {[null, ...accounts].map(item => {
          const active = item?.id === selected?.id;
          return (
            <Tap key={item?.id ?? "own"} accessibilityRole="button" accessibilityState={{ selected: active }}
              onPress={() => { choose(item); show(false); }}
              style={{ flexDirection: "row", alignItems: "center", padding: 16, gap: 12, borderRadius: 16, backgroundColor: active ? "#E9F4ED" : "white" }}>
              <Ionicons name={active ? "checkmark-circle" : "ellipse-outline"} color={brand.forest} size={22} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: "700", color: brand.forest }}>{item?.label ?? "Mi cuenta"}</Text>
                {item && <Text style={{ color: brand.muted }}>{item.managed ? "A mi cargo" : "Cuenta adicional"} · Solo consulta</Text>}
              </View>
            </Tap>
          );
        })}
      </Sheet>}
      <Tabs
        backBehavior="none"
        screenOptions={({ route }) => {
          const tab = tabs.find((item) => item.name === route.name) ?? tabs[0];
          return {
            headerShown: false,
            title: tab.title,
            tabBarActiveTintColor: brand.forest,
            tabBarInactiveTintColor: "#6B776F",
            tabBarLabelStyle: { fontSize: 13, fontWeight: "700", lineHeight: 17 },
            tabBarStyle: { backgroundColor: "#FFFFFF", borderTopColor: brand.line, height: 72 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 8 },
            tabBarIcon: ({ focused, color }) => (
              <View style={[st.pill, focused && { backgroundColor: brand.goldWash }]}>
                <Ionicons name={focused ? tab.active : tab.icon} size={22} color={color} />
              </View>
            ),
            sceneStyle: { backgroundColor: brand.paper },
          };
        }}
      >
        {tabs.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} />
        ))}
      </Tabs>
    </View>
    </MemberGroupSlug.Provider>
    </GroupAccount.Provider>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: brand.forest, paddingHorizontal: 10, paddingBottom: 8 },
  back: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 44, alignSelf: "flex-start", paddingRight: 8 },
  backText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
