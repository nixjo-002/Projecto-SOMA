import { useEffect, useRef, useState } from "react";
import { useTabPreferences } from "../../../components/TabPreferences";
import { ordered } from "../../../tabOrder";
import { IncomingReceipt } from "../../../member/MemberReceipts";
import { Tabs } from "expo-router/js-tabs";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MemberPanel, usePanel } from "../../../member/MemberPanel";
import { useSession } from "../../../sessionContext";
import { visibleTabs } from "../../../member/serviceNavigation";
import { ModuleBar } from "../../../components/ModuleBar";

function Navigation() {
  const { bottom } = useSafeAreaInsets();
  const { groups, accounts, error, services: { modules, ready } } = usePanel();
  const { orders } = useTabPreferences();
  const [preferred] = useState(orders.main);
  const path = usePathname();
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current) return;
    if (path !== "/socio" || !preferred?.length || preferred[0] === "index") {
      entered.current = true;
      return;
    }
    if (!ready || (!groups && !error) || (!modules.grupos && !accounts.ready)) return;
    entered.current = true;
    const [first] = ordered(visibleTabs(modules).map(([id]) => id), preferred);
    if (first === "negocio") router.push("/socio/negocio");
    else if (first !== "index") router.navigate(`/socio/${first}`);
  }, [path, preferred, groups, error, ready, modules, accounts.ready]);
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => {
        const active = state.routes[state.index].name;
        if (active === "finanzas") return null;
        return (
          <ModuleBar bar="main"
            bottom={bottom}
            items={visibleTabs(modules)}
            active={active}
            select={(id) => {
              entered.current = true;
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
