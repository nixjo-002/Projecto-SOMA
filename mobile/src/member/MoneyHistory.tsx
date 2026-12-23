import { timeline, type MemberHistory } from "./moneyTimeline";
import { useState } from "react";
import { Text, View } from "react-native";
import { Card, Eyebrow, s } from "./ui";
import { Chips, GhostButton, Sheet } from "./finance/kit";
import { longDay, money, periodName } from "./format";

const actions = {
  deposit: "Aporte",
  withdrawal: "Retiro",
  transferIn: "Traspaso recibido",
  transferOut: "Traspaso enviado",
  funding: "Capital utilizado",
  return: "Capital recuperado",
};
const buckets = { fee: "Cuotas", extra: "Ahorro extra", agasajo: "Agasajo", soma: "Fondo SOMA" };
export function MoneyHistory({ data }: { data: MemberHistory }) {
  const [filter, select] = useState("");
  const [limit, show] = useState(10);
  const [operation, focus] = useState("");
  const rows = timeline(data.events.filter(e => !filter || (filter === "operations" ? !!e.operation : !e.operation)));
  const months = [...new Set(rows.map(row => row.day.slice(0, 7)))];
  const [period, choose] = useState("");
  const selected = months.includes(period) ? period : "";
  const visible = selected ? rows.filter(row => row.day.slice(0, 7) === selected) : rows;
  return (
    <>
      <Chips
        selected={filter}
        items={[
          { key: "", label: "Todo" },
          { key: "savings", label: "Ahorro" },
          { key: "operations", label: "Operaciones" },
        ]}
        onPick={(key) => {
          select(key);
          choose("");
          show(10);
        }}
      />
      {months.length > 1 && <Chips selected={selected}
        items={[{ key: "", label: "Todo el ciclo" }, ...months.map(key => ({ key, label: periodName(key) }))]}
        onPick={key => { choose(key); show(10); }} />}
      {!!data.incomplete && (
        <Text style={s.text}>Historial parcial. Hay movimientos que no se pudieron conciliar por fecha.</Text>
      )}
      <HistoryRows rows={visible} limit={limit} onFollow={focus} />
      {visible.length > limit && <GhostButton label="Ver más" onPress={() => show(limit + 10)} />}
      {!!operation && (
        <Sheet visible title={operation} subtitle="Mis movimientos de la operación · Ciclo completo" onClose={() => focus("")}>
          <HistoryRows rows={timeline(data.events.filter(e => e.operation === operation))} />
          <GhostButton label="Volver al historial" onPress={() => focus("")} />
        </Sheet>
      )}
    </>
  );
}

function HistoryRows({ rows, limit, onFollow }: {
  rows: ReturnType<typeof timeline>; limit?: number; onFollow?: (operation: string) => void;
}) {
  return (
    <>
      {!rows.length && <Text style={s.text}>Sin movimientos registrados en esta vista.</Text>}
      {rows.slice(0, limit).map((e, i) => (
        <View key={i} style={{ gap: 8 }}>
          {rows[i - 1]?.day !== e.day && (
            <Eyebrow>
              {longDay(e.day)} de {e.day.slice(0, 4)}
            </Eyebrow>
          )}
          <Card>
            {e.operation && <Text style={s.label}>{e.operation}</Text>}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.text}>{actions[e.kind]}</Text>
                {e.items.length === 1 && (
                  <Text style={s.small}>
                    {buckets[e.bucket]}
                    {e.period ? " · " + periodName(e.period) : ""}
                  </Text>
                )}
              </View>
              <Text style={s.label}>{money(e.amount)}</Text>
            </View>
            {!!e.earned && (
              <View style={{ flexDirection: "row" }}>
                <Text style={[s.text, { flex: 1 }]}>Ganancia atribuida</Text>
                <Text style={s.label}>{money(e.earned)}</Text>
              </View>
            )}
            {e.items.length > 1 &&
              e.items.map((item) => (
                <Text key={item.bucket} style={s.small}>
                  {buckets[item.bucket]} · {money(item.amount)}
                  {item.earned ? " + " + money(item.earned) + " de ganancia" : ""}
                </Text>
              ))}
            {e.operation && onFollow && rows.findIndex((r) => r.operation === e.operation) === i && (
              <GhostButton
                label="Seguir esta operación"
                onPress={() => onFollow(e.operation!)}
              />
            )}
          </Card>
        </View>
      ))}
    </>
  );
}
