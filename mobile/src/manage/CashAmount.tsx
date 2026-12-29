import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { brand, display, radius, space } from "../brand";
import { field } from "../components/FieldInput";

type Props = {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (text: string) => void;
  onDone?: () => void;
};

export function CashAmount({ label, value, invalid, onChange, onDone }: Props) {
  const [focused, setFocused] = useState(false);
  const compact = !!onDone;
  const accent = invalid ? brand.danger : focused || value ? brand.forest : brand.muted;
  return (
    <View style={[field.frame, styles.frame, focused && field.active, invalid && field.invalid]}>
      <Text accessible={false} importantForAccessibility="no" style={[styles.sign, { color: accent }]}>$</Text>
      <TextInput
        accessibilityLabel={label + " en dólares"}
        keyboardType="decimal-pad"
        returnKeyType="done"
        placeholder="0,00"
        placeholderTextColor={brand.fieldLine}
        selectionColor={brand.forest}
        underlineColorAndroid="transparent"
        autoFocus={compact}
        selectTextOnFocus={compact}
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onDone}
        style={[styles.amount, compact && styles.compact, invalid && { color: brand.danger }]}
      />
      <Text style={[styles.unit, { color: accent }]}>USD</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.medium, gap: space.small },
  sign: { fontFamily: display, fontSize: 22 },
  amount: { flex: 1, color: brand.ink, fontFamily: display, fontSize: 29, paddingVertical: space.medium, fontVariant: ["tabular-nums"] },
  compact: { fontSize: 21, paddingVertical: space.small, minHeight: 48 },
  unit: { fontSize: 12, fontWeight: "800", letterSpacing: 0.6, backgroundColor: brand.paper, borderRadius: radius.field / 2, paddingHorizontal: space.small, paddingVertical: space.tight },
});
