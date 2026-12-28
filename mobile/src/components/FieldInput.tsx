import { useState, type Ref } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { brand, control, radius, space } from "../brand";

export function FieldInput({
  style,
  onFocus,
  onBlur,
  invalid,
  currency,
  ...props
}: TextInputProps & { ref?: Ref<TextInput>; invalid?: boolean; currency?: boolean }) {
  const [focused, setFocused] = useState(false);
  const state = invalid ? field.invalid : focused ? field.active : undefined;
  const input = (
    <TextInput
      placeholderTextColor={brand.muted}
      {...props}
      selectionColor={brand.forest}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        currency ? field.currencyInput : field.frame,
        field.input,
        props.multiline && field.multiline,
        style,
        !currency && state,
      ]}
    />
  );
  if (!currency) return input;
  return (
    <View style={[field.frame, field.currency, state]}>
      <Text accessible={false} importantForAccessibility="no" style={field.symbol}>$</Text>
      {input}
    </View>
  );
}

export const field = StyleSheet.create({
  frame: {
    backgroundColor: brand.surface,
    borderWidth: 1,
    borderRadius: radius.field,
    minHeight: control.input,
    borderColor: brand.fieldLine,
  },
  currency: { flexDirection: "row", alignItems: "center", paddingLeft: space.medium },
  currencyInput: { flex: 1, alignSelf: "stretch" },
  symbol: { color: brand.muted, fontWeight: "700", fontSize: 17 },
  multiline: { minHeight: 80, textAlignVertical: "top", paddingTop: 12 },
  input: {
    fontSize: 17,
    color: brand.ink,
    paddingHorizontal: space.medium,
    fontVariant: ["tabular-nums"],
  },
  invalid: { borderColor: brand.danger, outlineColor: brand.danger, outlineWidth: 1 },
  active: { borderColor: brand.forest, outlineColor: brand.forest, outlineWidth: 1 },
});
