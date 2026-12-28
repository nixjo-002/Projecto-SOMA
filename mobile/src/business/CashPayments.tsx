import { useMemo } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, space } from "../brand";
import Tap from "../components/Tap";
import { Card, s } from "../member/ui";
import { Browse } from "./Browse";
import { Amount } from "./MoneyRows";
import { money } from "./model";
import { when, type Order } from "./orders";
import { cashPayments, paymentLabel, type PaymentData } from "./paymentHistory";

export type PaymentProps = { data: PaymentData; openOrder: (order: Order) => void };

export function CashPayments({
  data,
  openOrder,
  start,
  end,
  total,
  gross,
  showGross,
}: PaymentProps & { gross: number; showGross: boolean; start: string; end: string; total: number }) {
  const refunds = total < 0;
  const { rows, cash, transfer } = useMemo(
    () => cashPayments(data, start, end, refunds),
    [data, start, end, refunds],
  );
  const corrections = rows.reduce((sum, r) => sum + (r.entry.correction ? r.entry.cents : 0), 0);
  const method = (value: string) => (value === "cash" ? "Efectivo" : "Transferencia");
  return (
    <Card>
      <Amount
        strong
        label={refunds ? "Ajustes y devoluciones" : showGross ? "Cobros brutos" : "Cobros a clientes"}
        value={total}
      />
      {cash + transfer !== total ? (
        <Text style={s.small}>
          El detalle está incompleto. Actualiza Caja para comprobar los movimientos.
        </Text>
      ) : (
        <>
          <Text style={s.small}>
            Efectivo {money(cash)} · Transferencias {money(transfer)}
          </Text>
          {refunds && (
            <>
              {!!corrections && <Amount label="Correcciones de registro" value={corrections} />}
              <Amount strong label="Cobro neto del período" value={gross + total} />
              <Text style={s.small}>
                El neto descuenta ajustes y devoluciones del período. Una corrección no implica entregar
                dinero al cliente.
              </Text>
            </>
          )}
          <Browse
            items={rows}
            hint="Buscar cliente, producto o método de pago"
            label={({ customer, products, entry }) =>
              [
                customer,
                products,
                paymentLabel(entry),
                method(entry.method),
                when(entry.created),
                money(entry.cents),
              ].join(" ")
            }
          >
            {({ order, entry, customer, products }) => (
              <Tap
                key={order.quote + ":" + entry.sequence}
                accessibilityRole="button"
                accessibilityHint="Abrir el detalle de la venta"
                onPress={() => openOrder(order)}
                style={[s.row, { borderTopWidth: 1, borderTopColor: brand.paper, paddingTop: space.medium }]}
              >
                <View style={{ flex: 1, gap: space.tight }}>
                  <Amount label={customer} value={entry.cents} />
                  <Text style={s.small}>{products}</Text>
                  <Text style={s.small}>
                    {refunds && paymentLabel(entry) + " · "}
                    {method(entry.method)} · {when(entry.created)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={brand.muted} />
              </Tap>
            )}
          </Browse>
        </>
      )}
    </Card>
  );
}
