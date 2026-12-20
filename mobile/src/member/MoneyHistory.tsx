import { timeline, type MemberHistory } from "./moneyTimeline";
import { useState } from "react";
import { Text, View } from "react-native";
import { Card, Eyebrow, s } from "./ui";
import { Chips, GhostButton } from "./finance/kit";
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
  const rows = timeline(
    data.events.filter((e) =>
      operation
        ? e.operation === operation
        : !filter || (filter === "operations" ? !!e.operation : !e.operation),
    ),
  );
  return (
    <>
      {operation ? (
        <GhostButton label="Volver al historial" onPress={() => focus("")} />
      ) : (
        <Chips
          selected={filter}
          items={[
            { key: "", label: "Todo" },
            { key: "savings", label: "Ahorro" },
            { key: "operations", label: "Operaciones" },
          ]}
          onPick={(key) => {
            select(key);
            show(10);
          }}
        />
      )}
      {!!data.incomplete && (
        <Text style={s.text}>Historial parcial. Hay movimientos que no se pudieron conciliar por fecha.</Text>
      )}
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
            {e.operation && !operation && rows.findIndex((r) => r.operation === e.operation) === i && (
              <GhostButton
                label="Seguir esta operación"
                onPress={() => {
                  focus(e.operation!);
                  show(10);
                }}
              />
            )}
          </Card>
        </View>
      ))}
      {rows.length > limit && <GhostButton label="Ver más" onPress={() => show(limit + 10)} />}
    </>
  );
}
