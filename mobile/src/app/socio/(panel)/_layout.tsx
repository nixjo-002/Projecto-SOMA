import { IncomingReceipt } from "../../../member/MemberReceipts";
import { Tabs } from "expo-router/js-tabs";
import Ionicons from "@expo/vector-icons/Ionicons";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { brand } from "../../../brand";
import { MemberPanel } from "../../../member/MemberPanel";

const tabs = [
  ["index", "Inicio", "home-outline", "home"],
  ["grupos", "Grupos", "people-outline", "people"],
  ["finanzas", "Finanzas", "wallet-outline", "wallet"],
  ["perfil", "Perfil", "person-outline", "person"],
] as const;

function Navigation() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs backBehavior="history" screenOptions={{
      headerShown: false,
      tabBarHideOnKeyboard: true,
      tabBarActiveTintColor: brand.forest,
      tabBarInactiveTintColor: brand.muted,
      tabBarLabelPosition: "below-icon",
      tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
      tabBarStyle: { height: 68 + bottom, paddingTop: 5, paddingBottom: bottom + 7, borderTopColor: brand.line },
    }}>
      {tabs.map(([name, title, icon, active]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color, focused }) => (
            <View style={{ width: 48, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: focused ? brand.goldWash : "transparent" }}>
              <Ionicons name={focused ? active : icon} size={22} color={color} />
            </View>
          ),
        }} />
      ))}
    </Tabs>
  );
}

export default function PanelLayout() {
  return <MemberPanel><Navigation /><IncomingReceipt /></MemberPanel>;
}
