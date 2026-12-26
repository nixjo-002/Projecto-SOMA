import { router, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Card, s } from "../member/ui";
import { useSession } from "../sessionContext";
import type { Item } from "./model";

export function BusinessEntry({ home = false }: { home?: boolean }) {
  const { session } = useSession();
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
