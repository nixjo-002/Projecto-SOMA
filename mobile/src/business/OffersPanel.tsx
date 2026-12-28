import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Card, s } from "../member/ui";
import { GhostButton, PrimaryButton } from "../member/finance/kit";
import { Browse } from "./Browse";
import { ItemIcon } from "./ItemIcon";
import { money, unitPrice, type Offer } from "./model";
import { changeLabel, comparePrice, offerHistory, type PriceLine } from "./offerHistory";
import type { Edit } from "./Editor";

const date = (o: Offer) => new Date(o.created_at).toLocaleDateString("es-EC");
function PriceRow({ line, best, edit }: { line: PriceLine; best: boolean; edit: (v: Edit) => void }) {
  const { current: o } = line;
  const previous = o.recordedCents
    ? [{ ...o, cents: o.recordedCents, purchaseDay: null }, ...line.previous]
    : line.previous;
  const [open, toggle] = useState(false);
  const last = previous[0];
  return (
    <View style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 14, gap: 6 }}>
      {best && (
        <Text style={[s.label, { color: brand.forest }]}>
          Menor precio por {o.unit === "g" ? "kg" : o.unit === "ml" ? "litro" : "unidad"}
        </Text>
      )}
      <View style={s.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.label}>{o.supplier}</Text>
          <Text style={s.small}>
            {o.size} {o.unit} ·{" "}
            {o.purchaseDay ? "Compra del " + o.purchaseDay.split("-").reverse().join("/") : date(o)}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
          <Text style={s.amount}>{money(o.cents)}</Text>
          <Text style={s.small}>{unitPrice(o)}</Text>
        </View>
      </View>
      {last && (
        <Text style={[s.small, { color: o.cents > last.cents ? "#903D1E" : brand.forest }]}>
          {changeLabel(o.cents, last.cents)} · Antes {money(last.cents)}
        </Text>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap" }}>
        {last && (
          <Tap
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => toggle(!open)}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 }}
          >
            <Ionicons name={open ? "chevron-up" : "time-outline"} color={brand.forest} size={17} />
            <Text style={s.label}>{open ? "Ocultar" : "Historial"}</Text>
          </Tap>
        )}
        <Tap
          accessibilityRole="button"
          accessibilityLabel={"Actualizar precio de " + o.name + " de " + o.supplier}
          style={{ minHeight: 44, justifyContent: "center", marginLeft: "auto" }}
          onPress={() => edit({ kind: "offer", ingredient: o.name, unit: o.unit, icon: o.icon, prior: o })}
        >
          <Text style={[s.label, { color: brand.forest }]}>Actualizar precio</Text>
        </Tap>
      </View>
      {open && (
        <Browse items={previous} hint="Buscar fecha o precio" label={(p) => date(p) + " " + money(p.cents)}>
          {(p) => (
            <View key={p.id} style={s.row}>
              <Text style={[s.small, { flex: 1 }]}>{date(p)}</Text>
              <Text style={s.label}>{money(p.cents)}</Text>
            </View>
          )}
        </Browse>
      )}
    </View>
  );
}

export function OffersPanel({
  offers,
  edit,
  buy,
  opening,
}: {
  opening?: () => void;
  buy: () => void;
  offers: Offer[];
  edit: (v: Edit) => void;
}) {
  const groups = useMemo(() => offerHistory(offers), [offers]);
  return (
    <>
      <Text style={s.text}>
        Guardar un precio sirve para calcular recetas.{opening && " Para sumar existencias, elige si ya tenías los ingredientes o acabas de comprarlos."}
      </Text>
      <PrimaryButton label="Registrar precio" onPress={() => edit({ kind: "offer" })} />
      {opening && <GhostButton label="Ya los tenía al empezar" onPress={opening} />}
      <GhostButton label="Ya compré los ingredientes" onPress={buy} />
      <Browse
        alwaysSearch
        items={groups}
        hint="Buscar insumo o proveedor"
        label={(g) => g.newest.name + " " + g.lines.map((l) => l.current.supplier).join(" ")}
      >
        {({ key, newest: o, lines }) => (
          <Card key={key}>
            <View style={s.row}>
              <ItemIcon name={o.name} kind="supply" icon={o.icon} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.title}>{o.name}</Text>
                <Text style={s.small}>
                  {lines.length === 1 ? "1 oferta" : lines.length + " ofertas"} ·{" "}
                  {o.unit === "g" ? "Peso" : o.unit === "ml" ? "Volumen" : "Unidades"}
                </Text>
              </View>
            </View>
            <Browse
              items={lines}
              hint="Filtrar proveedor o presentación"
              label={(l) => l.current.supplier + " " + l.current.size}
            >
              {(line) => (
                <PriceRow
                  key={line.current.id}
                  line={line}
                  edit={edit}
                  best={lines.length > 1 && comparePrice(line.current, lines[0].current) === 0}
                />
              )}
            </Browse>
            <GhostButton
              label="Otra oferta"
              onPress={() => edit({ kind: "offer", ingredient: o.name, unit: o.unit, icon: o.icon })}
            />
          </Card>
        )}
      </Browse>
    </>
  );
}
