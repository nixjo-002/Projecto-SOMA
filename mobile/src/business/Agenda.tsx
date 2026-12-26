import { Amount } from "./MoneyRows";
import { balances } from "./navigation";
import { Browse } from "./Browse";
import { brand } from "../brand";
import { saleTotals, saleRows } from "./sales";
import { netPurchases } from "./inventory";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Card, s, Eyebrow } from "../member/ui";
import { GhostButton, PrimaryButton, Segmented } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { due, paid, labels, openOrder, when, type Order } from "./orders";
import type { Task } from "./OrderSheet";

type Props = { data: Workshop; open: (task: Task) => void };
function Stage({ order, title }: { order: Order; title: string }) {
  return (
    <View
      style={{
        alignSelf: "flex-start",
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor:
          order.status === "ready" ? "#E4F2E6" : openOrder(order) ? brand.goldWash : brand.paper,
      }}
    >
      <Text style={[s.label, { color: brand.forest, fontSize: 14 }]}>{title}</Text>
    </View>
  );
}
function Summary({ order: o, data, open }: Props & { order: Order }) {
  return (
    <Card>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Stage order={o} title={labels[o.status]} />
        </View>
        <Text style={s.label}>{money(o.sale)}</Text>
      </View>
      <Text style={s.title}>{data.customers.find((c) => c.id === o.customer)?.name}</Text>
      <Text style={s.label}>
        {o.quantity} × {o.product}
      </Text>
      {openOrder(o) && o.status !== "ready" && <Text style={s.text}>Inicio {when(o.starts)}</Text>}
      <Text style={s.text}>Entrega {when(o.delivery)}</Text>
      {o.status !== "cancelled" && (
        <Text style={s.label}>
          {due(o) ? "Recibido " + money(paid(o)) + " · Falta " + money(due(o)) : "Pagado"}
        </Text>
      )}
      <GhostButton label="Ver pedido" onPress={() => open({ kind: "detail", order: o })} />
    </Card>
  );
}
function SaleSummary({ order, data, open }: Props & { order: Order }) {
  const lines = data.orders.filter((l) => l.cart === order.cart);
  const totals = saleTotals(lines);
  const state = lines.every((l) => l.status === order.status) ? labels[order.status] : "En curso";
  return (
    <Card>
      <Stage order={order} title={"Venta · " + state} />
      <Text style={s.title}>{data.customers.find((c) => c.id === order.customer)?.name}</Text>
      <Text style={s.label}>
        {lines.length} productos · {money(totals.net)}
      </Text>
      <Text style={s.text}>Entrega {when(order.delivery)}</Text>
      {!totals.cancelled && (
        <Text style={s.label}>
          Recibido {money(totals.received)} · Falta {money(totals.due)}
        </Text>
      )}
      <GhostButton label="Ver venta completa" onPress={() => open({ kind: "sale", cart: order.cart! })} />
    </Card>
  );
}
function DayPurchase({ list }: { list: Workshop["purchases"][string] }) {
  const [show, toggle] = useState(false);
  return (
    <Card>
      <Text style={s.label}>Por comprar · {money(list.total)}</Text>
      <Text style={s.small}>
        Para {list.count} {list.count === 1 ? "pedido sin iniciar" : "pedidos sin iniciar"}, considerando
        existencias y compras previstas de días anteriores. Sin reutilizar preparaciones.
      </Text>
      {show &&
        list.items.map((item) => (
          <View key={item.id}>
            <Text style={s.label}>
              {item.name} · {money(item.cost)}
            </Text>
            <Text style={s.text}>
              {item.supplier} · {item.packs ? item.packs + " × " + item.size + " " + item.unit : "Cubierto"}
            </Text>
            <Text style={s.small}>
              Uso con merma · {item.gross} {item.unit}
            </Text>
          </View>
        ))}
      <GhostButton label={show ? "Ocultar lista" : "Ver lista de compras"} onPress={() => toggle(!show)} />
    </Card>
  );
}
export function Agenda({
  data,
  open,
  choose,
  initialFilter = "open",
}: { choose: () => void; initialFilter?: "open" | "due" } & Props) {
  const [filter, select] = useState<"open" | "work" | "due" | "history">(initialFilter);
  const [limit, more] = useState(8);
  const byStart = filter === "work";
  const purchases = byStart ? netPurchases(data) : {};
  const matching = data.orders.filter((o) =>
    byStart
      ? o.status === "confirmed" || o.status === "preparing"
      : filter === "open"
        ? openOrder(o)
        : filter === "due"
          ? due(o) > 0
          : !openOrder(o),
  );
  const orders = byStart ? matching : saleRows(matching);
  if (byStart) orders.sort((a, b) => a.starts.localeCompare(b.starts));
  if (filter === "open" || filter === "due") orders.sort((a, b) => a.delivery.localeCompare(b.delivery));
  if (filter === "history") orders.reverse();
  const time = (o: Order) => (byStart ? o.starts : o.delivery);
  const { due: pending, delivered } = balances(data.orders);
  return (
    <>
      <PrimaryButton label="Nuevo pedido" onPress={choose} />
      {filter === "due" ? (
        <View style={{ gap: 5 }}>
          <Text style={s.title}>{money(pending)} por cobrar</Text>
          <Amount label="Pedidos entregados" value={delivered} />
          <Amount label="Pedidos en curso" value={pending - delivered} />
        </View>
      ) : (
        <Text style={s.label}>
          {saleRows(data.orders.filter(openOrder)).length} en curso · {money(pending)} por cobrar
        </Text>
      )}
      <Segmented
        adaptive
        value={filter}
        options={[
          { label: "Entregas", value: "open" },
          { label: "Taller", value: "work" },
          { label: "Saldos", value: "due" },
          { label: "Historial", value: "history" },
        ]}
        onChange={(v) => {
          select(v);
          more(8);
        }}
      />
      {!orders.length && (
        <Text style={s.text}>
          {data.orders.length
            ? "No hay pedidos en esta sección."
            : "Para crear un pedido, elige una cotización guardada y reserva la hora de entrega."}
        </Text>
      )}
      {orders.slice(0, limit).map((o, i) => (
        <View key={o.quote} style={{ gap: 10 }}>
          {(!i || time(orders[i - 1]).slice(0, 10) !== time(o).slice(0, 10)) && (
            <>
              <Eyebrow>
                {byStart ? "Preparar" : "Entrega"} · {when(time(o)).slice(0, 10)}
              </Eyebrow>
              {byStart && purchases?.[o.starts.slice(0, 10)] && (
                <DayPurchase list={purchases[o.starts.slice(0, 10)]} />
              )}
            </>
          )}
          {o.cart && !byStart ? (
            <SaleSummary order={o} data={data} open={open} />
          ) : (
            <Summary order={o} data={data} open={open} />
          )}
        </View>
      ))}
      {orders.length > limit && (
        <GhostButton label={"Ver más · " + limit + " de " + orders.length} onPress={() => more(limit + 8)} />
      )}
    </>
  );
}
export function Customers({ data, open }: Props) {
  const [expanded, expand] = useState("");
  const byCustomer = useMemo(() => {
    const index = new Map<string, Order[]>();
    for (let i = data.orders.length - 1; i >= 0; i--) {
      const o = data.orders[i];
      const list = index.get(o.customer) ?? [];
      list.push(o);
      index.set(o.customer, list);
    }
    return index;
  }, [data.orders]);
  return (
    <>
      <PrimaryButton label="Nuevo cliente" onPress={() => open({ kind: "customer" })} />
      {!data.customers.length && (
        <Text style={s.text}>Registra un cliente para consultar aquí sus pedidos y su saldo.</Text>
      )}
      <Browse
        alwaysSearch
        items={data.customers}
        hint="Buscar por nombre o teléfono"
        label={(c) => c.name + " " + c.phone}
      >
        {(c) => {
          const matching = byCustomer.get(c.id) ?? [];
          const orders = saleRows(matching);
          return (
            <View key={c.id} style={{ gap: 8 }}>
              <Card>
                <Text style={s.title}>{c.name}</Text>
                {!!c.phone && <Text style={s.text}>{c.phone}</Text>}
                <Text style={s.label}>
                  {orders.length} {orders.length === 1 ? "pedido" : "pedidos"} ·{" "}
                  {money(matching.reduce((sum, o) => sum + due(o), 0))} por cobrar
                </Text>
                {!!orders.length && (
                  <GhostButton
                    label={expanded === c.id ? "Ocultar pedidos" : "Ver pedidos"}
                    onPress={() => expand(expanded === c.id ? "" : c.id)}
                  />
                )}
              </Card>
              {expanded === c.id &&
                orders.map((o) =>
                  o.cart ? (
                    <SaleSummary key={o.quote} order={o} data={data} open={open} />
                  ) : (
                    <Summary key={o.quote} order={o} data={data} open={open} />
                  ),
                )}
            </View>
          );
        }}
      </Browse>
    </>
  );
}
