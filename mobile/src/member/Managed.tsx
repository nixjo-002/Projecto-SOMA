import { useTabPreferences } from "../components/TabPreferences";
import { memberEntry } from "../tabOrder";
import { useCallback, useState } from "react";
import { Image, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "../api";
import { useSession } from "../sessionContext";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { Avatar } from "./Avatar";
import { accountQuery } from "./activity";
import { homeSummary } from "./homeSummary";
import { money } from "./format";
import { Card, Eyebrow, Row, s } from "./ui";
import type { PanelGroup } from "./panelGroups";
import type { AccountChoice } from "./types";
import { replaceReminders } from "./reminders";

export function useManaged(offline: boolean, groups?: PanelGroup[] | null, enabled = true) {
  const { session } = useSession();
  const [ready, markReady] = useState(false);
  const [managed, update] = useState<PanelGroup[]>([]);
  const [failed, fail] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (session && !offline && enabled) {
        void api<PanelGroup[]>("member/responsibilities", session)
          .then((rows) => {
            if (active) {
              update(rows);
              fail(false);
              if (groups) void replaceReminders(session.user.id, [...groups, ...rows]).catch(() => {});
            }
          })
          .catch(() => {
            if (active) {
              update([]);
              fail(true);
            }
          }).finally(() => { if (active) markReady(true); });
      }
      return () => {
        active = false;
        update([]);
      };
    }, [session, offline, groups, enabled]),
  );
  return { ready: ready || offline || !enabled, managed, failed: failed && !offline && enabled };
}

export function AccountIcon({ label, avatar }: { label: string; avatar?: string | null }) {
  return label === "SOMA" ? (
    <Image source={require("../../assets/soma.png")} style={{ width: 44, height: 44, borderRadius: 15 }} />
  ) : (
    <Avatar
      avatar={avatar}
      size={44}
      initials={label
        .split(" - ")
        .map((part) => part[0])
        .join("")
        .toUpperCase()}
    />
  );
}

export function Managed({
  managed,
  failed,
  choose,
  roster,
}: Pick<ReturnType<typeof useManaged>, "managed" | "failed"> & {
  choose?: (item: AccountChoice) => void;
  roster?: { id: string; avatar?: string | null }[];
}) {
  const { orders } = useTabPreferences();
  if (failed) return <Text style={s.fine}>No se pudieron consultar las cuentas a tu cargo.</Text>;
  if (!managed.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <Eyebrow>A mi cargo{managed.length > 1 ? " · " + managed.length : ""}</Eyebrow>
      {managed.map((g) => {
        const { account, card } = g;
        if (!account || !card) return null;
        const payment = homeSummary(card);
        return (
          <Tap
            key={g.id + account.id}
            accessibilityRole="button"
            onPress={() =>
              choose ? choose({ ...account, managed: true }) : router.push(memberEntry(g.slug, orders.member) + accountQuery(g))
            }
          >
            <Card style={{ padding: 0, overflow: "hidden", gap: 0 }}>
              <Row style={{ padding: 16 }}>
                <AccountIcon label={account.label} avatar={roster?.find((r) => r.id === account.id)?.avatar} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontFamily: display, fontSize: 19, color: brand.forestDeep }}>
                    {account.label}
                  </Text>
                  <Text style={s.small}>{choose ? "Solo consulta" : g.name}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={brand.forest} />
              </Row>
              <View style={{ flexDirection: "row", backgroundColor: "#EAF2E9", padding: 16, gap: 14 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.small}>{card.closeout ? "Por recibir" : "Ahorro acumulado"}</Text>
                  <Text style={{ fontFamily: display, fontSize: 23, color: brand.forest }}>
                    {money(card.closeout?.remaining ?? card.savings.saved)}
                  </Text>
                </View>
                <View style={{ width: 1, backgroundColor: "#C9D9C9" }} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.small}>
                    {card.closeout
                      ? "Entregado"
                      : payment.overdue
                        ? "Pago atrasado"
                        : payment.label.split(" · ")[0]}
                  </Text>
                  <Text
                    style={{
                      fontFamily: display,
                      fontSize: 23,
                      color: payment.overdue ? "#AB361D" : brand.forestDeep,
                    }}
                  >
                    {card.closeout
                      ? money(card.closeout.paid)
                      : payment.amount === null
                        ? "Al día"
                        : money(payment.amount)}
                  </Text>
                  {payment.overdue && !!card.due.overdueFines && <Text style={s.small}>Incluye {money(card.due.overdueFines)} en multas</Text>}
                </View>
              </View>
            </Card>
          </Tap>
        );
      })}
    </View>
  );
}
