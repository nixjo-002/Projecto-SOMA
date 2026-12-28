import { useState } from "react";
import { Text } from "react-native";
import { Field, GhostButton, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import { BusinessInput } from "./BusinessInput";
import type { Order } from "./orders";
import { money } from "./model";

export function CancelPreparation({
  orders,
  busy,
  cancel,
}: {
  orders: Order[];
  busy: boolean;
  cancel: (percent?: number) => void;
}) {
  const [open, show] = useState(false);
  const [mode, choose] = useState("");
  const [amount, set] = useState("");
  const runs = orders.filter((o) => o.status === "preparing" && o.production);
  const percent = mode === "part" ? Number(amount) : Number(mode);
  const valid = !!mode && (mode !== "part" || /^[1-9]\d?$/.test(amount));
  const label = orders.length > 1 ? "Cancelar venta" : "Cancelar pedido";
  if (!open || !runs.length)
    return (
      <GhostButton label={label} disabled={busy} onPress={() => (runs.length ? show(true) : cancel())} />
    );
  return (
    <>
      <Text style={s.label}>¿Cuánto llegaste a usar?</Text>
      <Text style={s.small}>
        {runs.map((o) => o.product).join(" · ")}. Solo se ajustan las preparaciones en curso. Lo terminado
        conserva su costo.
      </Text>
      <Segmented
        adaptive
        value={mode}
        onChange={choose}
        options={[
          { value: "0", label: "Nada" },
          { value: "part", label: "Una parte" },
          { value: "100", label: "Todo" },
        ]}
      />
      {mode === "part" && (
        <Field label="Porcentaje usado de cada ingrediente">
          <BusinessInput
            value={amount}
            onChangeText={set}
            keyboardType="number-pad"
            placeholder="Ej. 50"
            maxLength={2}
          />
        </Field>
      )}
      {valid && (
        <>
          <Text style={s.small}>
            {percent === 0
              ? "No habrá costo por las preparaciones en curso."
              : "Se contará el costo de los materiales usados."}
            {percent < 100 &&
              runs.some((o) => !o.production?.withoutStock) &&
              " Vuelven a sus existencias los ingredientes y porciones sin usar. Se conservan los vencimientos. Solo vuelven unidades enteras de artículos por unidad."}
          </Text>
          <GhostButton label="Revisar cancelación" disabled={busy} onPress={() => cancel(percent)} />
        </>
      )}
      <GhostButton label="Mantener pedido" disabled={busy} onPress={() => show(false)} />
    </>
  );
}

export function CancellationDetail({ order }: { order: Order }) {
  const info = order.production?.cancellation;
  if (!info) return null;
  return (
    <Text style={s.small}>
      {order.product} · Uso indicado {info.usedPercent} % · Costo {money(info.cost)}
      {info.returned > 0 ? " · Devuelto a existencias " + money(info.returned) : ""}
    </Text>
  );
}
