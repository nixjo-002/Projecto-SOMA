import { Text } from "react-native";
import { Segmented } from "../member/finance/kit";
import { s } from "../member/ui";

export type RefundKind = "correction" | "commercial" | "return";

export function RefundChoice({
  value,
  select,
  delivered,
}: {
  delivered: boolean;
  value: RefundKind;
  select: (v: RefundKind) => void;
}) {
  return (
    <>
      <Text style={s.label}>¿Qué quieres hacer?</Text>
      <Segmented
        adaptive
        value={value}
        onChange={select}
        options={[
          { value: "correction", label: "Corregir cobro" },
          delivered
            ? { value: "commercial" as const, label: "Reembolso definitivo" }
            : { value: "return" as const, label: "Devolver dinero" },
        ]}
      />
      <Text style={s.text}>
        {value === "commercial"
          ? "El total de la venta baja. El cliente no tendrá que pagar de nuevo ese importe. El resultado de este mes también bajará."
          : value === "return"
            ? "Devuelves dinero al cliente. Ese importe vuelve a quedar pendiente hasta cobrar o cancelar el pedido."
            : "Corrige un registro equivocado. El importe vuelve a quedar pendiente sin devolver dinero al cliente."}
      </Text>
    </>
  );
}
