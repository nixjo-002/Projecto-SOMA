import { Text, View } from "react-native";
import { s } from "../member/ui";
import { cakeDetails } from "./cake";
import { portions, type Quote } from "./model";

export function CakeSummary({ quote }: { quote?: Quote }) {
  const lines = cakeDetails(quote);
  if (!lines.length || !quote) return null;
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.label}>Por torta · {portions(quote.recipe.portions)}</Text>
      {lines.map((line, i) => (
        <Text key={i} style={s.text}>
          {line}
        </Text>
      ))}
    </View>
  );
}
