import { Text, View } from "react-native";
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
  purchased,
  total,
}: {
  payment: PurchasePayment;
  change: (payment: PurchasePayment) => void;
  today: string;
  purchased?: string;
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
        <Field label="Abono al comprar (USD)">
          <BusinessInput
            currency
            selectTextOnFocus
            accessibilityLabel="Abono al comprar"
            keyboardType="decimal-pad"
            value={payment.amount}
            onChangeText={(amount) => change({ ...payment, amount })}
          />
        </Field>
      )}
      {payment.mode !== "full" && (
        <Field label="¿Cuándo debes pagar el saldo?">
          <DateField
            min={purchased}
            today={today}
            value={payment.due}
            onChange={(due) => change({ ...payment, due })}
          />
        </Field>
      )}
      {summary && (
        <View accessibilityLiveRegion="polite">
          <View style={s.row}>
            <Text style={[s.text, { flex: 1 }]}>Salida de caja</Text>
            <Text style={s.label}>{money(summary.paid)}</Text>
          </View>
          <View style={s.row}>
            <Text style={[s.text, { flex: 1 }]}>Por pagar al proveedor</Text>
            <Text style={s.label}>{money(summary.remaining)}</Text>
          </View>
        </View>
      )}
    </>
  );
}
