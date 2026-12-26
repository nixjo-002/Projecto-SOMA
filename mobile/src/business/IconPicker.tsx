import { useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Chips, Sheet, TextBox } from "../member/finance/kit";
import { s } from "../member/ui";
import { ItemIcon } from "./ItemIcon";
import { categories, findIcons, iconFor, labels, type IconKey } from "./itemMatching";

const filters = ["Todos", ...Object.keys(categories)].map((label) => ({ key: label, label }));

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
  const matches = findIcons(query, category);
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
          <Text style={s.label}>Automática · {labels[iconFor(name, kind)]}</Text>
          <Text style={s.small}>Cambia según el nombre</Text>
        </View>
        {!selected && <Ionicons name="checkmark-circle" size={24} color={brand.forest} />}
      </Tap>
      <TextBox
        accessibilityLabel="Buscar ilustración"
        placeholder="Buscar por nombre, ej. cacao"
        value={query}
        onChangeText={search}
        autoCorrect={false}
        returnKeyType="search"
      />
      <Chips items={filters} selected={category} onPick={filter} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" }}>
        {matches.map((key) => (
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
      {!matches.length && <Text style={s.text}>Sin coincidencias. Prueba otro nombre o categoría.</Text>}
    </Sheet>
  );
}
