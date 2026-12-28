import { useState } from "react";
import { DateField, Field, GhostButton } from "../member/finance/kit";
import { Text } from "react-native";
import { s } from "../member/ui";
import { money } from "./model";
import { paymentLabel, type Order } from "./orders";

type Props = {
  order: Order;
  balance: number;
  today: string;
  busy: boolean;
  save: (body: object) => void;
};

export function PaymentAgreement({ order, balance, today, busy, save }: Props) {
  const previous = order.paymentDue ?? "";
  const [selected, choose] = useState<string>();
  const day = selected ?? previous;
  const fallback =
    order.status === "delivered" || order.delivery.slice(0, 10) <= today ? "hoy" : "el día de la entrega";
  return (
    <Field label="Fecha de pago acordada">
      <DateField
        value={day}
        min={today}
        today={today}
        optional
        onChange={(value) => {
          if (!busy) choose(value);
        }}
      />
      {day === previous ? (
        <Text style={s.small}>
          {previous
            ? (previous <= today ? paymentLabel(previous, today) + ". " : "") +
              "Los abonos reducen el saldo y mantienen esta fecha."
            : "Si el cliente pagará después, elige la fecha para cobrar el saldo."}
        </Text>
      ) : (
        <>
          <Text style={s.small}>
            Cobro previsto de {money(balance)} {day ? "el " + day.split("-").reverse().join("/") : fallback}.
            La caja no cambia.
          </Text>
          <GhostButton
            disabled={busy}
            label={day ? "Guardar fecha" : "Quitar fecha"}
            onPress={() =>
              save({ id: order.cart ?? order.quote, grouped: !!order.cart, previous, day, balance })
            }
          />
        </>
      )}
    </Field>
  );
}
