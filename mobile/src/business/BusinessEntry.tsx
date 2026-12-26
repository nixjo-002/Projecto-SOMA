import { router, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "../api";
import { shortcuts } from "./shortcuts";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Card, Eyebrow, Hero, s } from "../member/ui";
import { useSession } from "../sessionContext";
import type { Item } from "./model";

export function BusinessEntry({ home = false, expanded = false }: { home?: boolean; expanded?: boolean }) {
  const { session } = useSession();
  const { width, fontScale } = useWindowDimensions();
  const [active, setActive] = useState<{ owner: string; shop: Item } | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!home || !session || session.offline) return;
      let live = true;
      api<{ shop: Item | null }>("business/summary", session)
        .then(({ shop }) => {
          if (live) setActive(shop ? { owner: session.user.id, shop } : null);
        })
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [home, session]),
  );
  if (!session || (home && (session.offline || active?.owner !== session.user.id))) return null;
  if (home && expanded && active) {
    return (
      <>
        <Tap accessibilityRole="button" onPress={() => router.push("/socio/negocio")}>
          <Hero>
            <Ionicons name="storefront-outline" size={28} color={brand.goldSoft} />
            <Eyebrow light>Mi negocio</Eyebrow>
            <Text style={[s.title, { color: "white" }]}>{active.shop.name}</Text>
            <View style={[s.row, { marginTop: 8 }]}>
              <Text style={[s.heroText, { flex: 1 }]}>Abrir panel</Text>
              <Ionicons name="arrow-forward-circle" size={28} color="white" />
            </View>
          </Hero>
        </Tap>
        <Eyebrow>Accesos directos</Eyebrow>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {shortcuts.map(([section, label, icon]) => (
            <Tap key={section} accessibilityRole="button"
              onPress={() => router.push({ pathname: "/socio/negocio", params: { section } })}
              style={{ flexGrow: 1, flexBasis: width / fontScale < 344 ? "100%" : "46%", padding: 16, gap: 10, backgroundColor: "white", borderRadius: 18 }}>
              <Ionicons name={icon} size={24} color={brand.forest} />
              <Text style={s.label}>{label}</Text>
            </Tap>
          ))}
        </View>
      </>
    );
  }
  return (
    <Card>
      <Tap
        accessibilityRole="button"
        onPress={() => router.push("/socio/negocio")}
        style={[s.row, { minHeight: 48 }]}
      >
        <Ionicons name="storefront-outline" size={25} color={brand.forest} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.label}>{home ? active?.shop.name : "Mi negocio"}</Text>
          <Text style={s.small}>
            {home ? "Mi negocio · Ventas, producción y caja" : "Clientes, pedidos, recetas y productos"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={brand.muted} />
      </Tap>
    </Card>
  );
}
