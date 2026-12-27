import { IncomingReceipt } from "../../../member/MemberReceipts";
import { Tabs } from "expo-router/js-tabs";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MemberPanel, usePanel } from "../../../member/MemberPanel";
import { useSession } from "../../../sessionContext";
import { visibleTabs } from "../../../member/serviceNavigation";
import { ModuleBar } from "../../../components/ModuleBar";

function Navigation() {
  const { bottom } = useSafeAreaInsets();
  const {
    services: { modules },
  } = usePanel();
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => {
        const active = state.routes[state.index].name;
        if (active === "finanzas") return null;
        return (
          <ModuleBar
            bottom={bottom}
            items={visibleTabs(modules)}
            active={active}
            select={(id) => {
              if (id === "negocio") return router.push("/socio/negocio");
              const target = state.routes.find((route) => route.name === id);
              if (!target) return;
              const event = navigation.emit({
                type: "tabPress",
                target: target.key,
                canPreventDefault: true,
              });
              if (!event.defaultPrevented && id !== active) navigation.navigate(target.name, target.params);
            }}
          />
        );
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="grupos" />
      <Tabs.Screen name="finanzas" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}

export default function PanelLayout() {
  const { session } = useSession();
  return (
    <MemberPanel key={session?.user.id}>
      <Navigation />
      <IncomingReceipt />
    </MemberPanel>
  );
}
