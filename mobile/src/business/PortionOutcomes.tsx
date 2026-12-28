import { Text, View } from "react-native";
import { brand, space } from "../brand";
import { s } from "../member/ui";
import { money, portions, type Quote } from "./model";
import { quoteCosts } from "./quoteCosts";

export function PortionOutcomes({ q }: { q: Quote }) {
  const { profit } = quoteCosts(q);
  return (
    <View style={{ gap: space.small, width: "100%" }}>
      <Text style={s.label}>{q.spare === 1 ? "Queda una porción" : "Quedan " + portions(q.spare)}</Text>
      {[
        { name: "Si se pierde lo que sobra", value: q.sale - q.cost },
        {
          name: "Si aprovechas el resto",
          value: profit,
        },
      ].map(({ name, value }) => (
        <View key={name} style={[s.row, { justifyContent: "space-between" }]}>
          <Text style={[s.text, { maxWidth: "55%" }]}>{name}</Text>
          <Text
            style={[
              s.label,
              { maxWidth: "41%", textAlign: "right", color: value < 0 ? brand.danger : brand.forest },
            ]}
          >
            {value === 0 ? "Sin ganancia" : (value < 0 ? "Pierdes " : "Ganas ") + money(Math.abs(value))}
          </Text>
        </View>
      ))}
      <Text style={s.small}>Preparar toda la tanda y entregar este pedido cuesta {money(q.cost)}.</Text>
    </View>
  );
}
