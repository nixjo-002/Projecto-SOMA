import { useState } from "react";
import { Text, View } from "react-native";
import { GhostButton, PrimaryButton, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import type { Invoice } from "./invoice";
import { allocateVat, applyVat, canDistribute, undoVat } from "./invoiceVat";
import { money } from "./model";

export function InvoiceVatReview({ doc, change }: { doc: Invoice; change: (d: Invoice) => void }) {
  const [open, show] = useState(false);
  const [chosen, choose] = useState<(number | undefined)[]>([]);
  const groups = doc.vat;
  if (!groups?.length) return null;
  const tax = groups.reduce((n, g) => n + g.tax, 0);
  if (doc.lines.some((l) => l.share))
    return (
      <>
        <Text style={s.label}>IVA incluido en los costos · {money(tax)}</Text>
        <GhostButton
          label="Deshacer reparto de IVA"
          onPress={() => {
            change(undoVat(doc));
            show(false);
            choose([]);
          }}
        />
      </>
    );
  if (!canDistribute(doc)) return null;
  const Toggle = open ? GhostButton : PrimaryButton;
  const mixed = groups.length > 1;
  const rates = doc.lines.map((_, i) => (mixed ? chosen[i] : groups[0].rate));
  const shares = allocateVat(doc, rates);
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>Falta sumar {money(tax)} de IVA</Text>
      <Text style={s.small}>
        El impuesto aparece separado en la factura. Puedes incluirlo en el costo de cada ingrediente.
      </Text>
      <Toggle label={open ? "Ocultar reparto" : "Ver cómo se reparte el IVA"} onPress={() => show(!open)} />
      {open && (
        <>
          {mixed && (
            <Text style={s.text}>
              Elige la tarifa de cada línea según el comprobante. Si tienes dudas, usa el XML.
            </Text>
          )}
          {groups.map((g) => (
            <Text style={s.label} key={g.rate}>
              {g.rate}% · Base {money(g.base)} · IVA {money(g.tax)}
            </Text>
          ))}
          {doc.lines.map((l, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Text style={s.text}>
                {l.description} · ${l.total}
              </Text>
              {mixed && (
                <Segmented
                  adaptive
                  value={rates[i]?.toString() ?? ""}
                  options={groups.map((g) => ({ value: String(g.rate), label: g.rate + "%" }))}
                  onChange={(v) => choose(rates.map((r, j) => (i === j ? Number(v) : r)))}
                />
              )}
              {shares && (
                <Text style={s.label}>
                  IVA {money(shares[i].tax)} · Costo {money(shares[i].net + shares[i].tax)}
                </Text>
              )}
            </View>
          ))}
          {shares ? (
            <>
              <Text style={s.small}>
                Al aplicar el reparto tendrás que confirmar los costos de las líneas. Puedes deshacerlo antes
                de guardar.
              </Text>
              <PrimaryButton
                label={"Incluir " + money(tax) + " de IVA"}
                onPress={() => change(applyVat(doc, rates))}
              />
            </>
          ) : (
            <Text style={s.label}>Las líneas de cada tarifa deben sumar la base indicada.</Text>
          )}
        </>
      )}
    </View>
  );
}
