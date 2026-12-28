import { stockId } from "./inventory";
import { ReceivedProducts } from "./ReceivedProducts";
import type { PurchaseReceipt } from "./receivedStock";
import type { Edit } from "./Editor";
import { PurchaseRow } from "./PurchaseRow";
import { InvoiceSheet } from "./InvoiceSheet";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import type { Session } from "../api";
import { brand, space, typography } from "../brand";
import { GhostButton, PrimaryButton } from "../member/finance/kit";
import { weekdayLong } from "../member/format";
import { Card, Eyebrow, s } from "../member/ui";
import { Details } from "./Details";
import { Browse, Choice } from "./Browse";
import { shoppingDays } from "./shoppingDays";
import { todayEcuador } from "../member/finance/input";
import { SupplyForm } from "./SupplyOrdersPanel";
import { pending } from "./supplyOrders";
import { StockSheet } from "./InventoryPanel";
import { ItemIcon } from "./ItemIcon";
import { money, unitPrice, type Workshop } from "./model";
import { changeLabel } from "./offerHistory";
import { priceIndex, purchaseOptions, review } from "./planning";

type Line = ReturnType<typeof purchaseOptions> & { verify?: string; ordered: number };
type Props = {
  data: Workshop;
  session: Session;
  refresh: () => void;
  go: (key: string) => void;
  initial?: string;
  edit: (edit: Edit) => void;
  sell: (id: string) => void;
  updating: boolean;
};

function Supply({
  line,
  buy,
  order,
  waiting,
}: {
  order: () => void;
  waiting: number;
  line: Line;
  buy: (option?: Line["planned"]) => void;
}) {
  const [expanded, toggle] = useState(false);
  const { planned, choices, unit } = line;
  const saving = planned ? planned.total - choices[0].total : 0;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.medium }}>
        <ItemIcon kind="supply" name={line.name} icon={planned?.icon} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={typography.title}>{line.name}</Text>
          <Text style={s.text}>
            Faltan {line.shortage} {unit} de {line.gross} {unit}
          </Text>
        </View>
      </View>
      <View style={s.divider} />
      <View style={{ gap: 4 }}>
        <Text style={s.label}>
          {line.supplier} · {line.packs} × {line.size} {unit}
        </Text>
        {planned && (
          <Text style={s.text}>
            {money(planned.cents)} por paquete · {unitPrice(planned)}
          </Text>
        )}
        {!!planned?.previous && (
          <Text style={s.small}>
            {changeLabel(planned.cents, planned.previous.cents)} desde {money(planned.previous.cents)}
          </Text>
        )}
      </View>
      {!!waiting && (
        <>
          <Text style={s.small}>
            {line.verify
              ? "La entrega del " +
                weekdayLong(line.verify) +
                " está fuera de plazo. Confirma si llegará antes de comprar."
              : line.ordered
                ? "Ya descontamos " + line.ordered + " × " + line.size + " " + unit + " por recibir."
                : "Hay una orden para otra preparación. Revisa la cantidad antes de comprar."}
          </Text>
          <GhostButton label={"Revisar orden #" + waiting} onPress={order} />
        </>
      )}
      {planned ? (
        <PrimaryButton
          label={(waiting ? "Registrar faltante · " : "Registrar compra · ") + money(line.estimate)}
          onPress={() => buy()}
        />
      ) : (
        <Text style={s.text}>Sin precio vigente. Revisa las ofertas en Insumos.</Text>
      )}
      {!waiting && <GhostButton label="Anotar orden para recibir después" onPress={order} />}
      {saving > 0 && (
        <Text style={typography.label}>
          Con {choices[0].supplier} pagarías {money(saving)} menos por esta cantidad.
        </Text>
      )}
      {choices.length > 1 && (
        <>
          <GhostButton
            label={expanded ? "Ocultar comparación" : "Comparar " + choices.length + " opciones"}
            onPress={() => toggle(!expanded)}
          />
          {expanded && (
            <>
              <Text style={s.small}>
                Verifica la equivalencia antes de sustituir. El costo real se registra en el lote y se
                conserva la cotización.
              </Text>
              <Browse items={choices} hint="Buscar proveedor" label={(o) => o.supplier}>
                {(o) => (
                  <View
                    key={o.id}
                    style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 4 }}
                  >
                    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                      <Text style={[typography.label, { flexGrow: 1, flexShrink: 1 }]}>
                        {o.supplier}
                        {o === planned ? " · Pedido" : ""}
                      </Text>
                      <Text style={typography.label}>{money(o.total)}</Text>
                    </View>
                    <Text style={s.text}>
                      {o.packs} × {o.size} {unit} · {unitPrice(o)}
                    </Text>
                    <Text style={s.small}>
                      {o.surplus ? "Excedente de " + o.surplus + " " + unit : "Cantidad exacta"} ·{" "}
                      {o.created_at.slice(0, 10).split("-").reverse().join("/")}
                    </Text>
                    {!!o.previous && (
                      <Text style={s.small}>
                        {changeLabel(o.cents, o.previous.cents)} desde {money(o.previous.cents)} por paquete
                      </Text>
                    )}
                    {!waiting && o !== planned && (
                      <GhostButton label="Usar como sustituto" onPress={() => buy(o)} />
                    )}
                  </View>
                )}
              </Browse>
            </>
          )}
        </>
      )}
    </Card>
  );
}

export function Purchases({ data, session, refresh, go, initial, edit, sell, updating }: Props) {
  const today = todayEcuador();
  const inventory = data.stock.inventoryMode !== "off";
  const days = useMemo(() => shoppingDays(data, today), [data, today]);
  const dates = useMemo(
    () =>
      Object.values(days)
        .filter((d) => d.buy.length || d.waiting.length)
        .map((d) => d.date),
    [days],
  );
  const [selected, pick] = useState(initial);
  const date = selected && dates.includes(selected) ? selected : dates[0];
  const day = days[date];
  const index = useMemo(() => priceIndex(data.offers), [data.offers]);
  const lines = useMemo(
    () =>
      (day?.buy ?? []).map((item) => ({
        ...purchaseOptions(index, { ...item, date: day.date }),
        ordered: item.ordered,
        verify: item.verify,
        order: item.order,
      })),
    [day, index],
  );
  const [ordering, setOrdering] = useState<Line>();
  const active = useMemo(
    () => new Map(data.stock.supplies?.filter(pending).map((o) => [stockId(data.stock, o.offer), o.number])),
    [data],
  );
  const [invoice, importInvoice] = useState(false);
  const [direct, openDirect] = useState(initial === "new");
  const [received, record] = useState<PurchaseReceipt>();
  const [buy, setBuy] = useState<{ id: string; packs: number; cents: number; replace?: string } | undefined>(
    () => {
      const source = data.offers.find((o) => o.id === initial && o.unit === "u");
      return source ? { id: source.id, packs: 1, cents: source.cents } : undefined;
    },
  );
  const risks = useMemo(() => review(data, 0).lines.filter((l) => l.cost > l.original), [data]);
  const total = lines.reduce((n, l) => n + l.estimate, 0);
  const fromAgenda = !!initial && dates.includes(initial) && !received && !!date;
  const registration = (
    <Card>
      <Text style={s.title}>{received ? "Compra registrada" : "¿Cómo quieres registrar la compra?"}</Text>
      {received ? (
        <>
          <Text style={s.text}>Se registró la compra y su forma de pago.</Text>
          {inventory && <PrimaryButton label="Ver existencias" onPress={() => go("stock")} />}
          {!updating &&
            data.orders.some((o) => o.status === "confirmed") &&
            data.activity === "preparations" && (
              <GhostButton label="Volver a producción" onPress={() => go("order/work")} />
            )}
          {updating ? (
            <Text style={s.small}>Actualizando compras…</Text>
          ) : data.activity === "preparations" ? (
            <GhostButton
              label={data.recipes.length ? "Ver mis recetas" : "Crear mi primera receta"}
              onPress={() => (data.recipes.length ? go("recipe") : edit({ kind: "recipe" }))}
            />
          ) : (
            <ReceivedProducts
              key={received.version}
              receipt={received}
              data={data}
              edit={edit}
              go={go}
              sell={sell}
            />
          )}
        </>
      ) : (
        <Text style={s.text}>Registra lo que ya recibiste, aunque lo pagues después.</Text>
      )}
      {!!active.size && (
        <>
          <PurchaseRow
            icon="time-outline"
            title={"Recibir una orden pendiente (" + active.size + ")"}
            hint="Usa la orden que ya anotaste para evitar duplicados."
            onPress={() => go("suppliers/orders")}
          />
          <View style={s.divider} />
        </>
      )}
      <PurchaseRow
        icon="receipt-outline"
        title="Importar factura"
        hint="Toma una foto o elige un PDF o XML. Revisa los artículos antes de guardar."
        onPress={() => importInvoice(true)}
      />
      <View style={s.divider} />
      <PurchaseRow
        icon="create-outline"
        title="Anotar una compra"
        hint="Elige el artículo, la cantidad y el total de la compra."
        onPress={() => openDirect(true)}
      />
      {inventory && !received && <GhostButton label="Ver existencias" onPress={() => go("stock")} />}
    </Card>
  );
  return (
    <>
      {!fromAgenda && registration}
      {!inventory ? null : date ? (
        <>
          <View style={{ paddingHorizontal: space.page, gap: space.small }}>
            <Text style={s.title}>Lo que falta para tus pedidos</Text>
            {dates.length > 1 ? (
              <Choice
                selected={date}
                onPick={pick}
                items={dates.map((key) => ({ key, label: weekdayLong(key) + " · " + key.slice(0, 4) }))}
                hint="Buscar fecha"
              />
            ) : (
              <Eyebrow>{weekdayLong(date)}</Eyebrow>
            )}
            {!!lines.length && (
              <>
                <Text style={s.text}>
                  Por comprar · {lines.length === 1 ? "1 insumo" : lines.length + " insumos"}
                </Text>
                <Text style={[typography.heading, { color: brand.forest }]}>{money(total)} estimados</Text>
              </>
            )}
            {!!day.waiting.length && (
              <PurchaseRow
                icon="time-outline"
                title={lines.length ? "Ya pedido al proveedor" : "Solo falta recibir"}
                hint={
                  day.waiting
                    .map((i) => i.name + " · " + i.ordered + " × " + i.size + " " + i.unit)
                    .join("\n") + "\nConfirma la recepción para sumar al inventario."
                }
                onPress={() => go("suppliers/orders")}
              />
            )}
            {fromAgenda && !!lines.length && (
              <GhostButton label="Ya compré · Importar factura" onPress={() => importInvoice(true)} />
            )}
            {dates[0] !== date && (
              <Text style={s.small}>Esta cantidad supone que ya hiciste las compras de días anteriores.</Text>
            )}
          </View>
          {!!lines.length && (
            <Browse
              key={date}
              items={lines}
              hint="Buscar insumo o proveedor"
              label={(l) => l.name + " " + l.supplier}
            >
              {(line) => (
                <Supply
                  key={line.id}
                  line={line}
                  waiting={line.order ?? active.get(line.id) ?? 0}
                  order={() => (active.has(line.id) ? go("suppliers/orders") : setOrdering(line))}
                  buy={(option) =>
                    setBuy(
                      option
                        ? { id: option.id, packs: option.packs, cents: option.cents, replace: line.id }
                        : { id: line.id, packs: line.packs, cents: line.estimate / line.packs },
                    )
                  }
                />
              )}
            </Browse>
          )}
        </>
      ) : (
        <Text style={s.text}>
          Por ahora no faltan ingredientes para pedidos confirmados. Puedes comprar para tener reserva.
        </Text>
      )}
      {fromAgenda && registration}
      {!!risks.length && (
        <Text style={s.label}>
          Revisa los precios de {risks.length === 1 ? "1 producto" : risks.length + " productos"} con menor
          ganancia estimada.
        </Text>
      )}
      <Details label="Proveedores, órdenes y precios">
        <GhostButton label="Pedir al proveedor o recibir entregas" onPress={() => go("suppliers/orders")} />
        {!!risks.length && (
          <Card>
            <Eyebrow>Margen en riesgo · Catálogo</Eyebrow>
            <Text style={s.text}>
              Con los últimos precios de reposición ganarías menos al mantener el precio de venta.
            </Text>
            <Browse items={risks} label={(l) => l.product.name} hint="Buscar producto">
              {(l) => (
                <View key={l.id}>
                  <Text style={s.label}>
                    {l.product.name} · {money(l.cost - l.original)} menos
                  </Text>
                  <Text style={s.small}>
                    Resultado por {l.quantity} {l.quantity === 1 ? "unidad" : "unidades"} · {money(l.profit)}
                  </Text>
                  <GhostButton label="Revisar precio de venta" onPress={() => edit({ kind: "product", product: l.product })} />
                </View>
              )}
            </Browse>
          </Card>
        )}
        <GhostButton label="Actualizar precios de insumos" onPress={() => go("offer")} />
        <GhostButton label="Proveedores y solicitudes" onPress={() => go("suppliers")} />
      </Details>
      {invoice && (
        <InvoiceSheet
          data={data}
          session={session}
          close={() => importInvoice(false)}
          saved={(receipt) => {
            record(receipt);
            refresh();
          }}
        />
      )}
      {direct && (
        <StockSheet
          manual
          data={data}
          session={session}
          lot={null}
          close={() => openDirect(false)}
          refresh={refresh}
          onReceived={record}
        />
      )}
      {!!ordering && (
        <SupplyForm
          initial={{ offer: ordering.id, packs: ordering.packs, expected: date < today ? today : date }}
          data={data}
          session={session}
          refresh={refresh}
          close={() => setOrdering(undefined)}
        />
      )}
      {!!buy && (
        <StockSheet
          lot={null}
          onReceived={record}
          plan={buy}
          data={data}
          session={session}
          refresh={refresh}
          close={() => setBuy(undefined)}
        />
      )}
    </>
  );
}
