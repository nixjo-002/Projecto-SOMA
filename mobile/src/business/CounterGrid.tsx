import { Text, View, useWindowDimensions } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { s } from "../member/ui";
import { Browse } from "./Browse";
import { ItemIcon } from "./ItemIcon";
import { Photo } from "./Photo";
import { money } from "./model";
import { capacity, type Line, type Choice } from "./counterSale";

export function CounterGrid({
  items,
  cart,
  session,
  color,
  add,
}: {
  items: Choice[];
  cart: Line[];
  session: Session;
  color: string;
  add: (choice: Choice) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <Browse grid items={items} hint="Buscar producto" label={(o) => o.product.name}>
      {(choice) => {
        const p = choice.product;
        const count = cart.find((l) => l.choice.product.id === p.id);
        const left = capacity(choice, cart) - (count?.quantity ?? 0);
        const icon = <ItemIcon name={p.name} icon={p.icon} size={68} />;
        return (
          <Tap
            key={p.id}
            accessibilityRole="button"
            accessibilityHint={choice.available ? "Añadir una unidad" : "Indicar el costo"}
            disabled={!left && !!choice.available}
            onPress={() => add(choice)}
            style={{
              width: width / fontScale >= 320 ? "48%" : "100%",
              padding: 12,
              gap: 6,
              borderRadius: 20,
              backgroundColor: brand.surface,
              borderWidth: 1,
              borderColor: count ? color : brand.line,
            }}
          >
            <View style={{ alignItems: "center", justifyContent: "center", height: 78 }}>
              {p.pictured ? <Photo session={session} id={p.id} size={76} fallback={icon} /> : icon}
              {!!count && (
                <Text
                  style={[
                    s.label,
                    {
                      position: "absolute",
                      right: -5,
                      top: -5,
                      backgroundColor: color,
                      color: brand.surface,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 14,
                    },
                  ]}
                >
                  ×{count.quantity}
                </Text>
              )}
            </View>
            <Text style={[s.label, { flexGrow: 1 }]}>{p.name}</Text>
            <Text style={s.small}>
              {!choice.available ? (p.recipe ? "Con receta" : "Indica el costo") : left ? left + " disponibles" : "Sin más unidades"}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={[s.label, { color, flex: 1, fontSize: 17 }]}>
                {money(count?.price ?? p.price)}
              </Text>
              <Ionicons
                name={!choice.available ? "pencil" : left ? "add-circle" : "checkmark-circle-outline"}
                size={26}
                color={color}
              />
            </View>
          </Tap>
        );
      }}
    </Browse>
  );
}

export function CartRow({
  line,
  cart,
  edit,
  change,
  color,
}: {
  line: Line;
  cart: Line[];
  edit: () => void;
  change: (quantity: number) => void;
  color: string;
}) {
  const { choice, quantity, price } = line;
  const p = choice.product;
  const max = capacity(choice, cart);
  return (
    <View style={{ borderBottomWidth: 1, borderColor: brand.line, paddingBottom: 8 }}>
      <Tap accessibilityRole="button" onPress={edit} style={s.row}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.label}>{p.name}</Text>
          <Text style={s.small}>{money(price)} c/u · Editar</Text>
        </View>
        <Text style={s.label}>{money(price * quantity)}</Text>
      </Tap>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {([-1, 1] as const).map((delta) => {
          const disabled = delta === 1 && quantity >= max;
          return (
            <View key={delta} style={{ flexDirection: "row", alignItems: "center" }}>
              {delta === 1 && <Text style={s.label}>{quantity}</Text>}
              <Tap
                accessibilityRole="button"
                accessibilityLabel={
                  (delta === 1 ? "Sumar " : quantity === 1 ? "Quitar " : "Restar ") + p.name
                }
                disabled={disabled}
                onPress={() => change(quantity + delta)}
                style={{ padding: 12 }}
              >
                <Ionicons
                  size={22}
                  color={disabled ? brand.line : color}
                  name={
                    delta === 1
                      ? "add-circle-outline"
                      : quantity === 1
                        ? "trash-outline"
                        : "remove-circle-outline"
                  }
                />
              </Tap>
            </View>
          );
        })}
        <Text style={[s.small, { flex: 1, textAlign: "right" }]}>
          {choice.available ? (quantity >= max ? "Máximo disponible" : "Hasta " + max) : line.fromRecipe ? "Costo de receta" : "Costo indicado"}
        </Text>
      </View>
    </View>
  );
}
