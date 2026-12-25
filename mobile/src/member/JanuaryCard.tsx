import { SomaMascot } from "../components/SomaMascot";
import { Text, View } from "react-native";
import { router } from "expo-router";
import Tap from "../components/Tap";
import { money } from "./format";
import type { MemberGroupView } from "./types";
import { BigMoney, Card, Eyebrow, Row, s } from "./ui";

export function JanuaryCard({ data, link }: { data: MemberGroupView; link?: boolean }) {
  const month = data.months.find((m) => m.period === data.january?.period);
  if (!month || !data.january) return null;
  const content = (
    <Card>
      <Eyebrow>Pendiente de enero</Eyebrow>
      <Row>
        <View style={{ flex: 1 }}><BigMoney value={month.pending} size={34} /></View>
        <SomaMascot pose="calendar" size={62} />
      </Row>
      {month.lines
        .filter((line) => line.pending > 0)
        .map((line) => (
          <Row key={line.id}>
            <Text style={[s.text, { flex: 1 }]}>{line.label}</Text>
            <Text style={s.label}>{money(line.pending)}</Text>
          </Row>
        ))}
      <Text style={s.small}>
        {link ? "Ver vencimientos en Pagos →" : "Estos valores ya están incluidos en los vencimientos de abajo."}
      </Text>
    </Card>
  );
  return link ? (
    <Tap accessibilityRole="button" onPress={() => router.navigate(`/socio/${data.group.slug}/pagos`)}>
      {content}
    </Tap>
  ) : (
    content
  );
}
