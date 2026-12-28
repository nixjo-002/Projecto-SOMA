import { useMemo } from "react";
import type { Quote, Workshop } from "./model";
import { Text } from "react-native";

import { Card, Eyebrow, s } from "../member/ui";

import { supplyCheck } from "./requestPlan";

export function RequestSupplies({ result }: { result: ReturnType<typeof supplyCheck> }) {
  return (
    <Card>
      <Eyebrow>Ingredientes para este pedido</Eyebrow>
      {result === null ? (
        <Text style={s.small}>
          Esta cotización no incluye una lista de ingredientes. Revisa las existencias antes de confirmar.
        </Text>
      ) : result.length ? (
        <>
          <Text style={s.label}>Falta cubrir</Text>
          {result.map((item, i) => (
            <Text key={i} style={s.text}>
              {item.shortage} {item.unit} de {item.name}
              {item.supplier ? " · " + item.supplier : ""}
            </Text>
          ))}
        </>
      ) : (
        <Text style={s.label}>Las existencias cubren este pedido.</Text>
      )}
      {result && (
        <Text style={s.small}>
          Estimación según lotes, vencimientos y pedidos programados. No se descuenta inventario al cotizar.
        </Text>
      )}
    </Card>
  );
}

export function useRequestSupplies(data: Workshop, start?: string, source?: Quote | Workshop["quotes"]) {
  return useMemo(
    () =>
      start && source
        ? supplyCheck(data, Array.isArray(source) ? source.map((line) => line.snapshot) : [source], start)
        : null,
    [data, start, source],
  );
}
