import { Text } from "react-native";
import { money } from "../member/format";
import { s } from "../member/ui";
import { breakdown } from "./paymentSummary";

export function PaymentBreakdown({ entries }: { entries: Parameters<typeof breakdown>[0] }) {
  return <Text style={s.small}>{breakdown(entries).map(([label, cents]) =>
    label + " " + money(cents / 100)).join(" · ")}</Text>;
}
