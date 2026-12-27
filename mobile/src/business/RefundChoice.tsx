import { Text } from "react-native";
import { Segmented } from "../member/finance/kit";
import { s } from "../member/ui";

export type RefundKind = "correction" | "commercial";

export function RefundChoice({ value, select }: { value: RefundKind; select: (v: RefundKind) => void }) {
  return (
    <>
      <Text style={s.label}>¿Qué quieres hacer?</Text>
      <Segmented
        adaptive
        value={value}
        onChange={select}
        options={[
          { value: "correction", label: "Corregir cobro" },
          { value: "commercial", label: "Reembolso definitivo" },
        ]}
      />
      <Text style={s.text}>
        {value === "commercial"
          ? "El total de la venta baja. El cliente no tendrá que pagar de nuevo ese importe. El resultado de este mes también bajará."
          : "Indica cuánto restar del cobro. Ese importe volverá a quedar pendiente."}
      </Text>
    </>
  );
}
