import { saleTotals, saleRows } from "./sales";
import { netPurchases } from "./inventory";
import { useState } from "react";
import { Text, View } from "react-native";
import { Card, s, Eyebrow } from "../member/ui";
import { GhostButton, PrimaryButton, Segmented, TextBox } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { due, paid, labels, openOrder, when, type Order } from "./orders";
import type { Task } from "./OrderSheet";

type Props = { data: Workshop; open: (task: Task) => void };
function Summary({ order: o, data, open }: Props & { order: Order }) {
  return (
    <Card>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Eyebrow>{labels[o.status]}</Eyebrow>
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
      <Eyebrow>Venta · {state}</Eyebrow>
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
export function Agenda({ data, open, choose }: { choose: () => void } & Props) {
  const [filter, select] = useState<"open" | "work" | "due" | "history">("open");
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
  if (filter === "history") orders.reverse();
  const time = (o: Order) => (byStart ? o.starts : o.delivery);
  const pending = data.orders.reduce((sum, o) => sum + due(o), 0);
  return (
    <>
      <PrimaryButton label="Nuevo pedido desde cotización" onPress={choose} />
      <Text style={s.label}>
        {saleRows(data.orders.filter(openOrder)).length} en curso · {money(pending)} por cobrar
      </Text>
      <Segmented
        value={filter}
        options={[
          { label: "Entregas", value: "open" },
          { label: "Taller", value: "work" },
          { label: "Saldos", value: "due" },
          { label: "Historial", value: "history" },
        ]}
        onChange={select}
      />
      {!orders.length && (
        <Text style={s.text}>
          {data.orders.length
            ? "No hay pedidos en esta sección."
            : "Abre una cotización guardada para elegir el cliente y reservar el horario de preparación."}
        </Text>
      )}
      {orders.map((o, i) => (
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
    </>
  );
}
export function Customers({ data, open }: Props) {
  const [filter, setFilter] = useState("");
  const [expanded, expand] = useState("");
  const rows = data.customers.filter((c) =>
    (c.name + " " + c.phone).toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <PrimaryButton label="Nuevo cliente" onPress={() => open({ kind: "customer" })} />
      {!!data.customers.length && (
        <TextBox
          placeholder="Buscar por nombre o teléfono"
          accessibilityLabel="Buscar clientes"
          value={filter}
          onChangeText={setFilter}
        />
      )}
      {!rows.length && <Text style={s.text}>No hay clientes para mostrar.</Text>}
      {rows.map((c) => {
        const matching = data.orders.filter((o) => o.customer === c.id).reverse();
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
      })}
    </>
  );
}
