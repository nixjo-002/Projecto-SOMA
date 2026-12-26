import { useState } from "react";
import { StyleSheet, TextInput, type TextInputProps } from "react-native";
import { brand } from "../brand";

export function FieldInput({ style, onFocus, onBlur, ...props }: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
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
      style={[field.frame, field.input, props.multiline && field.multiline, style, focused && field.active]}
    />
  );
}

export const field = StyleSheet.create({
  frame: {
    backgroundColor: "white",
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    borderColor: brand.line,
  },
  multiline: { minHeight: 80, textAlignVertical: "top", paddingTop: 12 },
  input: {
    fontSize: 17,
    color: brand.ink,
    paddingHorizontal: 12,
    fontVariant: ["tabular-nums"],
  },
  active: { borderColor: brand.forest },
});
