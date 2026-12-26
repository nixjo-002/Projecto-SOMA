import Tap from "../components/Tap";
import { brand } from "../brand";
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { s } from "../member/ui";
import { Chips, GhostButton, TextBox } from "../member/finance/kit";
import { searchRows } from "./navigation";

export function Browse<T>({
  items,
  alwaysSearch,
  label,
  hint,
  children,
}: {
  items: T[];
  alwaysSearch?: boolean;
  label: (x: T) => string;
  hint: string;
  children: (x: T) => ReactNode;
}) {
  const [term, change] = useState("");
  const [limit, more] = useState(8);
  const rows = searchRows(items, term, label);
  return (
    <>
      {((alwaysSearch && items.length > 0) || items.length > 4 || term.length > 0) && (
        <View style={{ gap: 6 }}>
          <TextBox
            placeholder={hint}
            accessibilityLabel={hint}
            value={term}
            autoCorrect={false}
            returnKeyType="search"
            onChangeText={(v) => {
              change(v);
              more(8);
            }}
          />
          {!!term && (
            <GhostButton
              label={"Limpiar búsqueda · " + rows.length + " resultados"}
              onPress={() => {
                change("");
                more(8);
              }}
            />
          )}
        </View>
      )}
      {rows.slice(0, limit).map(children)}
      {!rows.length && !!term && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          Sin coincidencias. Prueba con otro nombre.
        </Text>
      )}
      {rows.length > limit && (
        <GhostButton label={"Ver más · " + limit + " de " + rows.length} onPress={() => more(limit + 8)} />
      )}
    </>
  );
}

// Una lista de ofertas por ingrediente puede multiplicar cientos de controles.
export function Choice({
  items,
  selected,
  displayLabel,
  onPick,
  hint = "Buscar opción",
}: {
  items: { key: string; label: string }[];
  displayLabel?: (key: string) => string;
  selected: string;
  onPick: (key: string) => void;
  hint?: string;
}) {
  const [expanded, show] = useState(false);
  const current = items.find((i) => i.key === selected);
  if (!items.length) return <Text style={s.small}>Sin opciones disponibles.</Text>;
  const title = (i: { key: string; label: string }) => displayLabel?.(i.key) ?? i.label;
  if (items.length <= 4)
    return (
      <Chips
        items={displayLabel ? items.map((i) => ({ ...i, label: title(i) })) : items}
        selected={selected}
        onPick={onPick}
      />
    );
  return (
    <View style={{ gap: 8 }}>
      {current && <Text style={s.label}>{title(current)}</Text>}
      <GhostButton
        label={
          expanded
            ? "Cerrar lista"
            : current
              ? "Cambiar selección"
              : "Elegir entre " + items.length + " opciones"
        }
        onPress={() => show(!expanded)}
      />
      {expanded && (
        <Browse items={items} label={(i) => i.label} hint={hint}>
          {(i) => (
            <Tap
              key={i.key}
              accessibilityRole="button"
              accessibilityState={{ selected: i.key === selected }}
              style={{
                padding: 14,
                minHeight: 48,
                borderRadius: 14,
                backgroundColor: i.key === selected ? brand.goldWash : brand.paper,
              }}
              onPress={() => {
                onPick(i.key);
                show(false);
              }}
            >
              <Text style={s.text}>{title(i)}</Text>
            </Tap>
          )}
        </Browse>
      )}
    </View>
  );
}
