import { useState, type ReactNode } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { brand, control, radius, space, typography } from "../brand";

export function CatalogForm({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: brand.surface,
        borderRadius: radius.card,
        padding: space.page,
        gap: space.page,
      }}
    >
      {children}
    </View>
  );
}

export function CatalogField({
  label,
  hint,
  amount,
  invalid,
  ...input
}: TextInputProps & { label: string; hint?: string; amount?: boolean; invalid?: boolean }) {
  const [focused, focus] = useState(false);
  return (
    <View style={{ gap: space.tight }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.small }}>
        <Text style={[typography.label, { flex: 1, color: focused ? brand.forest : brand.ink }]}>
          {label}
        </Text>
        {input.multiline && input.maxLength && (
          <Text style={typography.small}>
            {input.value?.length ?? 0}/{input.maxLength}
          </Text>
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderBottomWidth: 2,
          borderColor: invalid ? brand.danger : focused ? brand.forest : brand.line,
        }}
      >
        {amount && <Text style={[typography.title, { marginRight: space.small }]}>$</Text>}
        <TextInput
          accessibilityLabel={label}
          {...input}
          placeholderTextColor={brand.muted}
          underlineColorAndroid="transparent"
          selectionColor={brand.forest}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          style={[
            {
              flex: 1,
              minWidth: 0,
              color: brand.ink,
              fontSize: 16,
              minHeight: control.target,
              paddingHorizontal: 0,
              paddingVertical: space.small,
              outlineWidth: 0,
              outlineStyle: "solid",
              outlineColor: "transparent",
            },
            amount && typography.heading,
            input.multiline && { minHeight: 76, textAlignVertical: "top", lineHeight: 22 },
          ]}
        />
      </View>
      {!!hint && <Text style={typography.small}>{hint}</Text>}
    </View>
  );
}
