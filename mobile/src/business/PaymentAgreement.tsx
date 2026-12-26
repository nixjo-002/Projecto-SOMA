import { DateField, Field } from "../member/finance/kit";
import { Text } from "react-native";
import { s } from "../member/ui";
import { money } from "./model";
import { paymentLabel, type Order } from "./orders";

type Props = {
  order: Order;
  balance: number;
  today: string;
  confirm: (title: string, message: string, path: string, body: object) => void;
};

export function PaymentAgreement({ order, balance, today, confirm }: Props) {
  const previous = order.paymentDue ?? "";
  const fallback =
    order.status === "delivered" || order.delivery.slice(0, 10) <= today ? "hoy" : "el día de la entrega";
  function choose(day: string) {
    if (day === previous) return;
    const date = day ? "el " + day.split("-").reverse().join("/") : fallback;
    confirm(
      day ? "Guardar fecha" : "Quitar fecha",
      "SOMA proyectará el cobro de " +
        money(balance) +
        " " +
        date +
        ". La caja solo cambia cuando registras el cobro.",
      "payment-due",
      { id: order.cart ?? order.quote, grouped: !!order.cart, previous, day, balance },
    );
  }
  return (
    <Field label="Fecha de pago acordada">
      <DateField value={previous} min={today} today={today} optional onChange={choose} />
      <Text style={s.small}>
        {previous
          ? (previous <= today ? paymentLabel(previous, today) + ". " : "") +
            "Los abonos reducen el saldo y mantienen esta fecha."
          : "Si el cliente pagará después, elige la fecha para cobrar el saldo."}
      </Text>
    </Field>
  );
}
