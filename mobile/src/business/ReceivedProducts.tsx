import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { space } from "../brand";
import { Eyebrow, s } from "../member/ui";
import { GhostButton, PrimaryButton } from "../member/finance/kit";
import { Browse, Choice } from "./Browse";
import { money, type Workshop } from "./model";
import { ItemIcon } from "./ItemIcon";
import { receivedProducts, type PurchaseReceipt } from "./receivedStock";
import type { Edit } from "./Editor";

export function ReceivedProducts({
  receipt,
  updating,
  data,
  edit,
  go,
  sell,
}: {
  receipt: PurchaseReceipt;
  updating: boolean;
  data: Workshop;
  edit: (e: Edit) => void;
  go: (key: string) => void;
  sell: (id: string) => void;
}) {
  const { rows, manual } = useMemo(
    () => receivedProducts(receipt.received ?? [], data.offers, data.products),
    [receipt, data.offers, data.products],
  );
  const [link, setLink] = useState("");
  if (!rows.length || data.stock.version < receipt.version) return null;
  return (
    <>
      <View style={s.divider} />
      <Eyebrow>Artículos recibidos</Eyebrow>
      <Browse
        items={rows}
        hint="Buscar artículo recibido"
        label={(r) => r.source.name + " " + r.source.supplier}
      >
        {({ line, source, products }) => (
          <View key={source.id} style={{ gap: space.small, paddingVertical: space.small }}>
            <View style={s.row}>
              <ItemIcon name={source.name} icon={source.icon} size={46} />
              <View style={{ flex: 1, gap: space.tight }}>
                <Text style={s.label}>{source.name}</Text>
                <Text style={s.small}>
                  {source.supplier} · {line.units} {line.units === 1 ? "unidad" : "unidades"}
                </Text>
                <Text style={s.text}>
                  {money(line.cents)} en total · {money(Math.round(line.cents / line.units))} por unidad
                </Text>
              </View>
            </View>
            {products.length ? (
              <>
                <Text style={s.label}>Inventario vinculado a {products.map((p) => p.name).join(", ")}</Text>
                {products.length === 1 ? (
                  <PrimaryButton disabled={updating}
                    label={"Vender · " + money(products[0].price)}
                    onPress={() => sell(products[0].id)}
                  />
                ) : (
                  <GhostButton label="Ver productos" onPress={() => go("product")} />
                )}
              </>
            ) : link === source.id ? (
              <>
                <Text style={s.text}>
                  Elige un producto de venta directa sin vínculo. Confirma los datos antes de guardar.
                </Text>
                <Choice
                  key={source.id}
                  items={manual.map((p) => ({ key: p.id, label: p.name + " · " + money(p.price) }))}
                  selected=""
                  initiallyOpen
                  hint="Buscar producto"
                  onPick={(id) => {
                    const product = manual.find((p) => p.id === id);
                    if (product && !updating) edit({ kind: "product", direct: true, product, received: line });
                  }}
                />
                <GhostButton label="Volver" onPress={() => setLink("")} />
              </>
            ) : (
              <>
                <PrimaryButton disabled={updating}
                  label="Crear producto para vender"
                  onPress={() =>
                    edit({
                      kind: "product",
                      direct: true,
                      ingredient: source.name,
                      icon: source.icon,
                      received: line,
                    })
                  }
                />
                {!!manual.length && (
                  <GhostButton disabled={updating} label="Vincular a un producto existente" onPress={() => setLink(source.id)} />
                )}
              </>
            )}
          </View>
        )}
      </Browse>
    </>
  );
}
