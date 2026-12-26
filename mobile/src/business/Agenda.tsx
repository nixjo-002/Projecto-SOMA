import { productionDays } from "./workshopSchedule";
import { Amount } from "./MoneyRows";
import { balances } from "./navigation";
import { Browse } from "./Browse";
import { brand } from "../brand";
import { saleTotals, saleRows } from "./sales";
import { WorkshopTimeline } from "./WorkshopTimeline";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Card, s, Eyebrow } from "../member/ui";
import { GhostButton, PrimaryButton, Segmented } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { todayEcuador } from "../member/finance/input";
import { paymentLabel, collectionDay, due, paid, labels, openOrder, when, type Order } from "./orders";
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
      {due(o) > 0 && o.paymentDue && (
        <Text style={s.label}>{paymentLabel(o.paymentDue, data.cash?.today ?? todayEcuador())}</Text>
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
      {totals.due > 0 && order.paymentDue && (
        <Text style={s.label}>{paymentLabel(order.paymentDue, data.cash?.today ?? todayEcuador())}</Text>
      )}
      <GhostButton label="Ver venta completa" onPress={() => open({ kind: "sale", cart: order.cart! })} />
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
  const orders =
    filter === "work"
      ? []
      : saleRows(
          data.orders.filter((o) =>
            filter === "open" ? openOrder(o) : filter === "due" ? due(o) > 0 : !openOrder(o),
          ),
        );
  const today = data.cash?.today ?? todayEcuador();
  const groupDay = (o: Order) => (filter === "due" ? collectionDay(o, today) : o.delivery.slice(0, 10));
  if (filter === "due") orders.sort((a, b) => groupDay(a).localeCompare(groupDay(b)));
  if (filter === "open") orders.sort((a, b) => a.delivery.localeCompare(b.delivery));
  if (filter === "history") orders.reverse();
  const { due: pending, delivered } = balances(data.orders);
  const days = useMemo(() => (filter === "work" ? productionDays(data.orders) : []), [filter, data.orders]);
  const jobs = useMemo(() => days.flatMap((day) => day.lines), [days]);
  const started = jobs.filter((o) => o.status === "preparing").length;
  return (
    <>
      <PrimaryButton label="Nuevo pedido" onPress={choose} />
      {filter === "work" ? (
        <Text style={s.label}>
          {jobs.length - started} por iniciar · {started} en preparación
        </Text>
      ) : filter === "due" ? (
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
      {filter === "work" ? (
        <WorkshopTimeline data={data} days={days} lines={jobs} open={open} />
      ) : (
        !orders.length && (
          <Text style={s.text}>
            {data.orders.length
              ? "No hay pedidos en esta sección."
              : "Para crear un pedido, elige una cotización guardada y reserva la hora de entrega."}
          </Text>
        )
      )}
      {orders.slice(0, limit).map((o, i) => (
        <View key={o.quote} style={{ gap: 10 }}>
          {(!i || groupDay(orders[i - 1]) !== groupDay(o)) && (
            <Eyebrow>
              {filter === "due" ? "Cobro previsto" : "Entrega"} · {groupDay(o).split("-").reverse().join("/")}
            </Eyebrow>
          )}
          {o.cart ? (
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
