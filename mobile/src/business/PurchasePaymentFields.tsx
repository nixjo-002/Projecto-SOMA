import { Text } from "react-native";
import { Field, DateField, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import { BusinessInput } from "./BusinessInput";
import { money } from "./model";
import { splitPurchase, type PurchasePayment } from "./supplyOrders";

export const initialPayment: PurchasePayment = { mode: "full", amount: "", due: "" };

export function PurchasePaymentFields({
  payment,
  change,
  today,
  total,
}: {
  payment: PurchasePayment;
  change: (payment: PurchasePayment) => void;
  today: string;
  total?: number;
}) {
  let summary;
  if (total) {
    try {
      summary = splitPurchase(total, { ...payment, due: payment.due || today });
    } catch {
      // Al revisar la compra se explica cómo corregir un importe incompleto.
    }
  }
  return (
    <>
      <Field label="¿Cómo pagaste?">
        <Segmented
          adaptive
          value={payment.mode}
          options={[
            { value: "full", label: "Contado" },
            { value: "partial", label: "Abono" },
            { value: "credit", label: "A crédito" },
          ]}
          onChange={(mode) => change({ ...payment, mode })}
        />
      </Field>
      {payment.mode === "partial" && (
        <Field label="Abono de hoy (USD)">
          <BusinessInput
            currency
            selectTextOnFocus
            accessibilityLabel="Abono de hoy"
            keyboardType="decimal-pad"
            value={payment.amount}
            onChangeText={(amount) => change({ ...payment, amount })}
          />
        </Field>
      )}
      {payment.mode !== "full" && (
        <Field label="¿Cuándo debes pagar el saldo?">
          <DateField today={today} value={payment.due} onChange={(due) => change({ ...payment, due })} />
        </Field>
      )}
      {summary && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {summary.paid ? "Salida de caja · " + money(summary.paid) : "Sin pago hoy"}
          {summary.remaining ? "\nPor pagar al proveedor · " + money(summary.remaining) : " · Sin deuda"}
        </Text>
      )}
    </>
  );
}
