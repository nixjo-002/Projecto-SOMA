import { ItemIcon } from "./ItemIcon";
import { useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { Card, Eyebrow, s } from "../member/ui";
import { Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { useMovementDraft } from "../updateAccess";
import { Browse, Choice } from "./Browse";
import { BusinessInput } from "./BusinessInput";
import { rawAmount } from "./inventory";
import { offerLabel, type Workshop, type Offer } from "./model";
import { SupplyForm } from "./SupplyOrdersPanel";
import type { replenishment } from "./replenishment";
type Props = { data: Workshop; session: Session; refresh: () => void };
type Row = ReturnType<typeof replenishment>[number];
function Minimum({ data, session, refresh, initial, close }: Props & { initial?: Offer; close: () => void }) {
  useMovementDraft(true);
  const [item, pick] = useState(initial ?? data.offers[0]);
  const [amount, change] = useState(String((item.minimum ?? 0) / 100));
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function save() {
    try {
      const minimum = /^0([.,]0{1,2})?$/.test(amount.trim()) ? 0 : rawAmount(amount, item.unit, "Mínimo");
      wait(true);
      await api("business/minimum", session, { offer: item.id, previous: item.minimum ?? 0, minimum });
      close();
      refresh();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Sheet visible busy={busy} title="Reserva mínima" onClose={close}>
      {initial ? (
        <Text style={s.label}>
          {item.name} · {offerLabel(item)}
        </Text>
      ) : (
        <Choice
          items={data.offers.filter((o) => !data.stock.versions?.[o.id]).map((o) => ({
            key: o.id,
            label: o.name + " · " + offerLabel(o) + " · " + o.created_at.slice(0, 10),
          }))}
          selected={item.id}
          onPick={(id) => {
            const o = data.offers.find((x) => x.id === id)!;
            pick(o);
            change(String((o.minimum ?? 0) / 100));
            fail("");
          }}
        />
      )}
      <Field
        label={"Mínimo · " + item.unit}
        hint="Se aplica solo a esta oferta. Usa 0 para quitar la reserva."
      >
        <BusinessInput
          accessibilityLabel="Mínimo"
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={change}
        />
      </Field>
      <FormError text={error} />
      <PrimaryButton label="Guardar mínimo" busy={busy} onPress={save} />
    </Sheet>
  );
}
export function ReplenishmentPanel({
  rows,
  today,
  orders,
  ...props
}: Props & { rows: Row[]; today: string; orders: () => void }) {
  const [minimum, edit] = useState<Offer | "new">();
  const [buy, order] = useState<Row>();
  return (
    <>
      <View style={{ gap: 8, paddingHorizontal: 12 }}>
        <Eyebrow>Próximos 7 días</Eyebrow>
        <Text style={s.text}>
          Para mantener tu reserva, cubrimos los pedidos o el consumo semanal de los últimos 28 días, lo que
          sea mayor.
        </Text>
        {!!props.data.offers.length && <GhostButton label="Definir mínimo" onPress={() => edit("new")} />}
        {!rows.length && <Text style={s.label}>Sin reposiciones previstas.</Text>}
      </View>
      <Browse
        items={rows}
        hint="Buscar insumo o proveedor"
        label={(r) => r.offer.name + " " + r.offer.supplier}
      >
        {(r) => {
          const o = r.offer;
          return (
            <Card key={o.id}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <ItemIcon kind="supply" icon={o.icon} name={o.name} size={52} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Eyebrow>
                    {o.supplier} · {o.size} {o.unit}
                  </Eyebrow>
                  <Text style={s.title}>{o.name}</Text>
                </View>
              </View>
              <Text style={[s.label, r.low && { color: brand.danger }]}>
                {r.available} {o.unit} disponibles · Mínimo {r.minimum} {o.unit}
              </Text>
              <Text style={s.text}>
                Pedidos · {r.booked} {o.unit}
                {"\n"}Promedio semanal · {r.weekly} {o.unit}
              </Text>
              {!!r.order && (
                <Text style={s.small}>
                  {r.orderCount > 1 ? r.orderCount + " órdenes" : "Orden #" + r.order.number} ·{" "}
                  {r.arriving ? r.arriving + " paquetes previstos" : "Fuera del plazo de esta semana"}
                </Text>
              )}
              {!!r.beforeDelivery && (
                <Text style={[s.label, { color: brand.danger }]}>
                  Faltarán existencias el {r.beforeDelivery.split("-").reverse().join("/")}, antes de la
                  entrega.
                </Text>
              )}
              {r.packs > 0 && (
                <Text style={s.label}>
                  Compra sugerida · {r.packs} × {o.size} {o.unit}
                </Text>
              )}
              {r.order ? (
                <GhostButton label="Revisar orden abierta" onPress={orders} />
              ) : r.packs > 0 ? (
                <PrimaryButton label="Preparar orden" onPress={() => order(r)} />
              ) : null}
              <GhostButton label="Ajustar mínimo" onPress={() => edit(o)} />
            </Card>
          );
        }}
      </Browse>
      {minimum && (
        <Minimum {...props} initial={minimum === "new" ? undefined : minimum} close={() => edit(undefined)} />
      )}
      {buy && (
        <SupplyForm
          {...props}
          initial={{ offer: buy.offer.id, packs: buy.packs, expected: today }}
          close={() => order(undefined)}
        />
      )}
    </>
  );
}
