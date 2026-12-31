import type { createListMemory } from "../components/listMemory";
import { BusinessInput } from "./BusinessInput";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { s } from "../member/ui";
import Ionicons from "@expo/vector-icons/Ionicons";
import { GhostButton } from "../member/finance/kit";
import { indexedSearch } from "./navigation";

export function Browse<T>({
  items,
  footer,
  alwaysSearch,
  memory,
  grid,
  label,
  hint,
  children,
}: {
  items: T[];
  footer?: ReactNode;
  alwaysSearch?: boolean;
  memory?: { store: ReturnType<typeof createListMemory>; key: string };
  grid?: boolean;
  label: (x: T) => string;
  hint: string;
  children: (x: T) => ReactNode;
}) {
  const [term, setTerm] = useState(() => memory?.store.fields.get(memory.key) ?? "");
  const [limit, setLimit] = useState(() => Number(memory?.store.fields.get(memory.key + "-limit") ?? 8));
  function change(value: string) {
    memory?.store.fields.set(memory.key, value);
    setTerm(value);
  }
  function more(value: number) {
    memory?.store.fields.set(memory.key + "-limit", String(value));
    setLimit(value);
  }
  const search = useMemo(() => indexedSearch(items, label), [items, label]);
  const rows = search(term);
  return (
    <>
      {((alwaysSearch && items.length > 0) || items.length > 4 || term.length > 0) && (
        <View style={{ gap: 6 }}>
          <BusinessInput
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
              label={"Limpiar búsqueda · " + rows.length + (rows.length === 1 ? " resultado" : " resultados")}
              onPress={() => {
                change("");
                more(8);
              }}
            />
          )}
        </View>
      )}
      {grid ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {rows.slice(0, limit).map(children)}
        </View>
      ) : (
        rows.slice(0, limit).map(children)
      )}
      {!rows.length && !!term && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          Sin coincidencias. Prueba con otro nombre.
        </Text>
      )}
      {rows.length <= limit && footer}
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
  renderOption,
  initiallyOpen = false,
  onPick,
  hint = "Buscar opción",
  collapsedLabel,
}: {
  items: { key: string; label: string }[];
  collapsedLabel?: string;
  initiallyOpen?: boolean;
  renderOption?: (key: string) => React.ReactNode;
  displayLabel?: (key: string) => string;
  selected: string;
  onPick: (key: string) => void;
  hint?: string;
}) {
  const [expanded, show] = useState(initiallyOpen && items.length > 3);
  const current = items.find((i) => i.key === selected);
  if (!items.length) return <Text style={s.small}>Sin opciones disponibles.</Text>;
  const title = (i: { key: string; label: string }) => displayLabel?.(i.key) ?? i.label;
  if (items.length === 1 && current)
    return renderOption ? (
      <View>{renderOption(current.key)}</View>
    ) : (
      <Text style={s.text}>{title(current)}</Text>
    );
  const list = items.length > 3 || !!current || !!collapsedLabel;
  return (
    <View>
      {list && (
        <Tap
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => show(!expanded)}
          style={[
            s.row,
            { minHeight: 50, paddingVertical: 10, borderBottomWidth: 1, borderColor: brand.line },
          ]}
        >
          {current && renderOption ? (
            renderOption(current.key)
          ) : (
            <Text style={[s.label, { flex: 1 }]}>
              {current ? title(current) : collapsedLabel ?? ("Elegir entre " + items.length + " opciones")}
            </Text>
          )}
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={19} color={brand.forest} />
        </Tap>
      )}
      {(!list || expanded) && (
        <Browse items={items} label={(i) => i.label} hint={hint}>
          {(i) => (
            <Tap
              key={i.key}
              accessibilityRole="radio"
              accessibilityState={{ checked: i.key === selected }}
              onPress={() => {
                onPick(i.key);
                show(false);
              }}
              style={[
                s.row,
                { minHeight: 48, paddingVertical: 10, borderBottomWidth: 1, borderColor: brand.line },
              ]}
            >
              <Ionicons
                name={i.key === selected ? "radio-button-on" : "radio-button-off"}
                size={20}
                color={brand.forest}
              />
              {renderOption ? (
                renderOption(i.key)
              ) : (
                <Text style={[s.text, { flex: 1, color: brand.ink }]}>{title(i)}</Text>
              )}
            </Tap>
          )}
        </Browse>
      )}
    </View>
  );
}
