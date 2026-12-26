import { BusinessInput } from "./BusinessInput";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Chips, GhostButton, Sheet } from "../member/finance/kit";
import { s } from "../member/ui";
import { ItemIcon } from "./ItemIcon";
import { categoryOrder, findIcons, iconFor, labels, type IconKey } from "./itemMatching";

export function IconPicker({
  name,
  kind,
  selected,
  pick,
  close,
}: {
  name: string;
  kind: "product" | "supply";
  selected?: IconKey;
  pick: (key?: IconKey) => void;
  close: () => void;
}) {
  const [query, search] = useState("");
  const [category, filter] = useState("Todos");
  const [limit, setLimit] = useState(15);
  const automatic = iconFor(name, kind);
  const preferred = selected ?? automatic;
  const filters = ["Todos", ...categoryOrder(preferred)].map((label) => ({ key: label, label }));
  const matches = findIcons(query, category, preferred);
  return (
    <Sheet visible fullHeight title="Elige una ilustración" subtitle={name.trim()} onClose={close}>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ selected: !selected }}
        onPress={() => pick()}
        style={[s.row, { backgroundColor: brand.goldWash, padding: 12, borderRadius: 18 }]}
      >
        <ItemIcon name={name} kind={kind} size={56} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.label}>Automática · {labels[automatic]}</Text>
          <Text style={s.small}>Cambia según el nombre</Text>
        </View>
        {!selected && <Ionicons name="checkmark-circle" size={24} color={brand.forest} />}
      </Tap>
      <BusinessInput
        accessibilityLabel="Buscar ilustración"
        placeholder="Buscar por nombre"
        value={query}
        onChangeText={(v) => {
          search(v);
          setLimit(15);
        }}
        autoCorrect={false}
        returnKeyType="search"
      />
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Chips
          items={filters}
          selected={category}
          onPick={(v) => {
            filter(v);
            setLimit(15);
          }}
        />
      </ScrollView>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-start" }}>
        {matches.slice(0, limit).map((key) => (
          <Tap
            key={key}
            accessibilityRole="button"
            accessibilityLabel={labels[key]}
            accessibilityState={{ selected: selected === key }}
            onPress={() => pick(key)}
            style={{
              width: "31%",
              alignItems: "center",
              paddingVertical: 9,
              borderRadius: 16,
              gap: 4,
              backgroundColor: selected === key ? brand.goldWash : brand.paper,
              borderColor: selected === key ? brand.forest : brand.paper,
              borderWidth: 2,
            }}
          >
            <ItemIcon name="" icon={key} size={58} />
            <Text style={[s.small, { textAlign: "center" }]}>{labels[key]}</Text>
          </Tap>
        ))}
      </View>
      {matches.length > limit && (
        <GhostButton
          label={"Ver más · " + limit + " de " + matches.length}
          onPress={() => setLimit(limit + 15)}
        />
      )}
      {!matches.length && <Text style={s.text}>Sin coincidencias. Prueba otro nombre o categoría.</Text>}
    </Sheet>
  );
}
