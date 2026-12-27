import { StyleSheet, Text, View } from "react-native";
import { brand, space, typography } from "../brand";
import { orderInstructions } from "./cake";

export function OrderInstructions({ notes }: { notes: string }) {
  const fields = orderInstructions(notes);
  if (!fields.length) return null;
  return (
    <View style={styles.instructions}>
      {fields.map(({ label, value }) => (
        <View key={label} style={{ gap: space.tight }}>
          <Text style={typography.caption}>{label}</Text>
          <Text selectable style={label === "Mensaje en la torta" ? typography.title : typography.label}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  instructions: {
    borderLeftWidth: 3,
    borderLeftColor: brand.gold,
    paddingLeft: space.medium,
    gap: space.small,
  },
});
