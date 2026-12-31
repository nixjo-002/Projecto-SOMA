import { FirstAction, FirstProductAction } from "./FirstAction";
import type { Session } from "../api";
import { dueThroughToday } from "./dailyBrief";
import { orderEntry } from "./guidance";
import { customerAccount } from "./customerAccount";
import { productionDays } from "./workshopSchedule";
import { Amount } from "./MoneyRows";
import { BusinessInput } from "./BusinessInput";
import { balances, historySearch, orderIndex } from "./navigation";
import { Browse } from "./Browse";
import { OrderPreview } from "./OrderPreview";
import { PanelSummary, QuickAction } from "./PanelSummary";
import { brand, space } from "../brand";
import { saleRows } from "./sales";
import { WorkshopTimeline } from "./WorkshopTimeline";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Card, Empty, s, Eyebrow } from "../member/ui";
import { GhostButton, PrimaryButton, Segmented } from "../member/finance/kit";
import { money, type Workshop } from "./model";
import { todayEcuador } from "../member/finance/input";
import { collectionDay, due, openOrder, type Order } from "./orders";
import type { Task } from "./OrderSheet";

type Props = { data: Workshop; open: (task: Task) => void };
export function Agenda({
  session,
  go,
  data,
  open,
  choose,
  sell,
  prepare,
  initialFilter = "open",
  todayOnly = false,
}: {
  session: Session;
  go: (page: string) => void;
  prepare: (kind: "recipe" | "link" | "product") => void;
  choose: () => void;
  sell: () => void;
  todayOnly?: boolean;
  initialFilter?: "open" | "due" | "history" | "work";
} & Props) {
  const [filter, select] = useState<"open" | "work" | "due" | "history">(initialFilter);
  const [limit, more] = useState(8);
  const [term, search] = useState("");
  const [untilToday, limitDates] = useState(todayOnly);
  const today = untilToday ? todayEcuador() : (data.cash?.today ?? todayEcuador());
  const scoped = filter === "due" && untilToday;
  const deliveriesOnly = filter === "open" && untilToday;
  const index = useMemo(() => orderIndex(data), [data]);
  const visible = useMemo(() => scoped
    ? data.orders.filter((o) => dueThroughToday(o, today))
    : deliveriesOnly
      ? data.orders.filter((o) => o.delivery.startsWith(today))
      : data.orders, [data.orders, scoped, deliveriesOnly, today]);
  const history = useMemo(
    () => filter === "history" ? historySearch(data.orders, data.customers) : null,
    [filter, data.orders, data.customers],
  );
  const groupDay = (o: Order) => (filter === "due" ? collectionDay(o, today) : o.delivery.slice(0, 10));
  const orders = useMemo(() => {
    if (history) return history(term);
    if (filter === "work") return [];
    const rows = saleRows(visible.filter(o => filter === "open" ? openOrder(o) : due(o) > 0));
    return filter === "due"
      ? rows.sort((a, b) => collectionDay(a, today).localeCompare(collectionDay(b, today)))
      : rows.sort((a, b) => a.delivery.localeCompare(b.delivery));
  }, [history, term, filter, visible, today]);
  const { due: pending, delivered } = useMemo(() => balances(visible), [visible]);
  const openCount = useMemo(() => saleRows(data.orders.filter(openOrder)).length, [data.orders]);
  const days = useMemo(() => (filter === "work" ? productionDays(data.orders) : []), [filter, data.orders]);
  const jobs = useMemo(() => days.flatMap((day) => day.lines), [days]);
  const laterBalances = filter === "due" && data.orders.some((o) => due(o) > 0 && !dueThroughToday(o, today));
  const entryAction = useMemo(() => orderEntry(data), [data]);
  const actions =
    data.orders.length && data.products.length && entryAction.kind === "order" ? (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.small }}>
        <QuickAction
          label="Vender ahora"
          icon="cash-outline"
          theme={data.identity?.theme}
          hint="Para entregar y cobrar todo ahora"
          press={sell}
        />
        <QuickAction
          label="Tomar pedido"
          icon="calendar-outline"
          theme={data.identity?.theme}
          hint="Para acordar la entrega o recibir un anticipo"
          press={choose}
        />
      </View>
    ) : (
      <>
        {data.products.length > 0 && (
          <>
            <PrimaryButton label="Vender ahora" onPress={sell} />
            <Text style={s.small}>Ya está listo y te pagan todo al entregar.</Text>
          </>
        )}
        {entryAction.kind === "recipe" ? (
          data.products.length ? (
            <GhostButton label="Registrar otro producto" onPress={() => prepare("product")} />
          ) : (
            <FirstProductAction data={data} prepare={prepare} />
          )
        ) : (
          <>
            {data.activity === "preparations" && entryAction.kind !== "order" && !!data.recipes.length && (
              <PrimaryButton label="Tomar pedido" onPress={choose} />
            )}
            <GhostButton
              label={entryAction.kind === "order" ? "Tomar pedido" : entryAction.label}
              onPress={() => (entryAction.kind === "order" ? choose() : prepare(entryAction.kind))}
            />
            <Text style={s.small}>
              {entryAction.kind === "order"
                ? "Para preparar después, acordar la entrega o recibir un anticipo."
                : entryAction.help}
            </Text>
          </>
        )}
      </>
    );
  if (!data.orders.length)
    return (
      <>
        {entryAction.kind === "order" || data.products.length > 0 ? (
          <>
            <Text style={s.title}>¿Qué necesitas hacer?</Text>
            {actions}
          </>
        ) : (
          <FirstProductAction data={data} prepare={prepare} />
        )}
      </>
    );
  const started = jobs.filter((o) => o.status === "preparing").length;
  return (
    <>
      {filter === "open" && !deliveriesOnly && actions}

      {deliveriesOnly ? (
        <View style={{ gap: 6 }}>
          <Text style={s.title}>
            {!orders.length
              ? "Sin entregas pendientes hoy"
              : orders.length === 1
                ? "1 entrega pendiente hoy"
                : orders.length + " entregas pendientes hoy"}
          </Text>
          <GhostButton label="Ver todos los pedidos" onPress={() => limitDates(false)} />
        </View>
      ) : filter === "work" ? (
        <Text style={s.label}>
          {jobs.length - started} por iniciar · {started} en preparación
        </Text>
      ) : filter === "due" ? (
        <View style={{ gap: 5 }}>
          <PanelSummary
            theme={data.identity?.theme}
            label={scoped ? "Por cobrar hasta hoy" : "Por cobrar"}
            total={pending}
            parts={[
              { label: "Entregados", value: delivered },
              { label: "En curso", value: pending - delivered },
            ]}
          />
          {laterBalances && (
            <GhostButton
              label={scoped ? "Ver todos los saldos" : "Solo vencidos y de hoy"}
              onPress={() => {
                limitDates(!untilToday);
                more(8);
              }}
            />
          )}
        </View>
      ) : (
        <Text style={s.label}>
          {openCount} en curso · {money(pending)} por cobrar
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
          limitDates(false);
          search("");
          select(v);
          more(8);
        }}
      />
      {filter === "history" && (term || orders.length > 4) ? (
        <View style={{ gap: space.small }}>
          <BusinessInput
            placeholder="Cliente, teléfono, producto o fecha"
            accessibilityLabel="Buscar en el historial de pedidos"
            value={term}
            returnKeyType="search"
            autoCorrect={false}
            onChangeText={(text) => { search(text); more(8); }}
          />
          {!!term && <GhostButton label={"Limpiar búsqueda · " + orders.length + " resultados"}
            onPress={() => { search(""); more(8); }} />}
        </View>
      ) : null}
      {filter === "work" ? (
        <WorkshopTimeline session={session} go={go} data={data} days={days} lines={jobs} open={open} />
      ) : (
        !orders.length && !deliveriesOnly && (
          term ? (
            <Empty title="Sin coincidencias" text="Prueba con una parte del nombre, el teléfono o el día de entrega." />
          ) : filter === "history" ? (
            <Empty title="Todavía no hay ventas cerradas" text="Aquí aparecerán las ventas directas y los pedidos entregados o cancelados." />
          ) : filter === "due" ? (
            <Empty
              title={laterBalances ? "Estás al día" : "Todo cobrado"}
              text={laterBalances ? "Tienes cobros para más adelante. Puedes consultarlos en todos los saldos." : "Aquí aparecerán los pedidos con saldo pendiente."}
            />
          ) : (
            <Empty title="Sin entregas pendientes" text="Cuando tomes un pedido, aquí verás a quién entregarlo y a qué hora." />
          )
        )
      )}
      {orders.slice(0, limit).map((o, i) => (
        <View key={o.quote} style={{ gap: 10 }}>
          {(!i || groupDay(orders[i - 1]) !== groupDay(o)) && (
            <Eyebrow>
              {filter === "due"
                ? "Cobro previsto"
                : groupDay(o) === today
                  ? "Hoy"
                  : filter === "open" && groupDay(o) < today
                    ? "Entrega atrasada"
                    : "Entrega"}{" "}
              · {groupDay(o).split("-").reverse().join("/")}
            </Eyebrow>
          )}
          <OrderPreview index={index} order={o} data={data} open={open} groupedByDelivery={filter !== "due"} />
        </View>
      ))}
      {orders.length > limit && (
        <GhostButton label={"Ver más · " + limit + " de " + orders.length} onPress={() => more(limit + 8)} />
      )}
    </>
  );
}
export function Customers({ data, open }: Props) {
  const index = useMemo(() => orderIndex(data), [data]);
  const customers = useMemo(() => data.customers.filter(c => c.id !== data.shop.id), [data.customers, data.shop.id]);
  const [expanded, expand] = useState("");
  const [pendingOnly, filter] = useState(false);
  const [limit, more] = useState(5);
  const today = data.cash?.today ?? todayEcuador();
  const byCustomer = useMemo(() => {
    const index = new Map<string, Order[]>();
    for (let i = data.orders.length - 1; i >= 0; i--) {
      const o = data.orders[i];
      const list = index.get(o.customer) ?? [];
      list.push(o);
      index.set(o.customer, list);
    }
    return new Map(Array.from(index, ([id, lines]) => [id, customerAccount(lines, today)]));
  }, [data.orders, today]);
  return (
    <>
      {customers.length ? (
        <PrimaryButton label="Nuevo cliente" onPress={() => open({ kind: "customer" })} />
      ) : (
        <FirstAction
          theme={data.identity?.theme}
          icon="people-outline"
          title="Tus clientes y sus pedidos"
          hint="Puedes añadir un cliente aquí o al tomar su primer pedido. Después podrás consultar sus compras y cuánto te debe."
          label="Añadir mi primer cliente"
          press={() => open({ kind: "customer" })}
        />
      )}
      <Browse
        alwaysSearch
        items={customers}
        hint="Buscar por nombre o teléfono"
        label={(c) => c.name + " " + c.phone}
      >
        {(c) => {
          const account = byCustomer.get(c.id) ?? customerAccount([], today);
          const orders = account.history;
          const shown = pendingOnly ? account.pending : orders;
          const active = expanded === c.id;
          return (
            <View key={c.id} style={{ gap: 8 }}>
              <Card>
                <Text style={s.title}>{c.name}</Text>
                {!!c.phone && <Text style={s.text}>{c.phone}</Text>}
                <Text style={s.label}>
                  {orders.length} {orders.length === 1 ? "pedido" : "pedidos"} · {money(account.outstanding)}{" "}
                  por cobrar
                </Text>
                {account.overdue > 0 && (
                  <Text style={[s.label, { color: brand.danger }]}>{money(account.overdue)} vencidos</Text>
                )}
                {account.todayDue > 0 && <Amount label="Vence hoy" value={account.todayDue} />}
                {active && (
                  <>
                    <View style={s.divider} />
                    <Amount label="Compras entregadas" value={account.purchased} />
                    <Amount label="Cobros y anticipos netos" value={account.received} />
                    {account.next && (
                      <Amount
                        label={"Próximo pago · " + account.next.day.split("-").reverse().join("/")}
                        value={account.next.amount}
                      />
                    )}
                    {account.outstanding > 0 && !account.next && !account.todayDue && !account.overdue && (
                      <Text style={s.small}>Sin fecha de pago acordada. Abre el pedido para elegir una.</Text>
                    )}
                  </>
                )}
                {!!orders.length && (
                  <GhostButton
                    label={active ? "Cerrar ficha" : "Ver ficha del cliente"}
                    onPress={() => {
                      expand(active ? "" : c.id);
                      filter(account.pending.length > 0);
                      more(5);
                    }}
                  />
                )}
              </Card>
              {active && account.pending.length > 0 && (
                <Segmented
                  value={pendingOnly ? "due" : "all"}
                  options={[
                    { value: "due", label: "Por cobrar" },
                    { value: "all", label: "Historial" },
                  ]}
                  onChange={(v) => {
                    filter(v === "due");
                    more(5);
                  }}
                />
              )}
              {active && (!pendingOnly || !account.pending.length) && <Eyebrow>Historial de pedidos</Eyebrow>}
              {active &&
                shown
                  .slice(0, limit)
                  .map((o) => <OrderPreview index={index} key={o.quote} order={o} data={data} open={open} />)}
              {active && shown.length > limit && (
                <GhostButton label="Ver más pedidos" onPress={() => more(limit + 5)} />
              )}
            </View>
          );
        }}
      </Browse>
    </>
  );
}
