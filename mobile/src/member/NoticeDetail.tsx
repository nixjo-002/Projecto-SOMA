import { useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import { useSession } from "../sessionContext";
import { peekCopy } from "../offline/store";
import { eventSummary } from "./activity";
import type { PanelGroup } from "./panelGroups";
import { Card, Eyebrow, s } from "./ui";

// The URL carries only an ID. Resolve the details from this member's own panel.
export function NoticeDetail({ group, area }: { group: string; area: "pagos" | "prestamo" }) {
  const { payment, request } = useLocalSearchParams<{ payment?: string; request?: string }>();
  const { session } = useSession();
  const id = area === "pagos" ? payment : request;
  if (!id || !session) return null;
  const panel = peekCopy<PanelGroup[]>(session.user.id, "groups")?.data;
  const event = panel
    ?.find((g) => g.id === group && !g.account)
    ?.activity?.find(
      (e) => e.id === id && (area === "pagos" ? e.kind === "payment_registered" : e.kind.startsWith("loan_")),
    );
  if (!event || !Number.isFinite(Date.parse(event.at))) return null;
  const summary = eventSummary(event);
  return (
    <Card>
      <Eyebrow>{summary.at ?? "Aviso"}</Eyebrow>
      <Text style={s.label}>{summary.title}</Text>
      <Text style={s.text}>{summary.detail}</Text>
    </Card>
  );
}
