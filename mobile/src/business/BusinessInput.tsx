import { useState } from "react";
import { StyleSheet, type TextInputProps } from "react-native";
import { brand } from "../brand";
import { TextBox } from "../member/finance/kit";

export function BusinessInput({ style, onFocus, onBlur, ...props }: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextBox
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
      style={[styles.input, focused && styles.active, style]}
    />
  );
}
const styles = StyleSheet.create({
  input: {
    borderRadius: 10,
    minHeight: 48,
    borderColor: brand.line,
    paddingHorizontal: 12,
    fontVariant: ["tabular-nums"],
  },
  active: { borderColor: brand.forest, borderWidth: 2, paddingHorizontal: 11 },
});
