import { useState } from "react";
import { Text } from "react-native";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import { Card, Eyebrow, s } from "../member/ui";
import { money } from "../member/format";
import { Note, Field, Chips, TextBox, PrimaryButton, GhostButton } from "../member/finance/kit";
import { Option } from "./DirectoryKit";
import { match, toggle } from "./roster";
import { Amount, type Flow } from "./ClosingKit";
import { methodLabel, concepts, decimal, type Annual, type Ledger } from "./closing";
import { messageParts } from "./messagePreview";

type Proof = { fileName: string; mimeType: string; contentBase64: string };
export type Preview = {
  revision: string;
  remainingAfter: number;
  message: string;
  breakdown: Record<string, number>;
};
type Charge = { id: string; total: number; type: string; period: string; fine: number };
type Plan = {
  revision: string;
  total: number;
  remainingAfter: number;
  items: { id: string; amount: number; fine: number }[];
};
export function Delivery({
  data: d,
  m,
  flow: f,
  example,
}: {
  data: Annual;
  m: Ledger;
  flow: Flow;
  example?: Preview;
}) {
  const [amount, enter] = useState(m.remaining.toFixed(2));
  const [reference, type] = useState("");
  const [method, choose] = useState("cash");
  const [reviewed, check] = useState(false);
  const [file, attach] = useState<Proof>();
  const [preview, show] = useState<Preview | undefined>(example);
  const [at, stamp] = useState("");
  const [to, pick] = useState(m);
  const [charges, list] = useState<Charge[]>([]);
  const [ids, mark] = useState<string[]>([]);
  const [plan, set] = useState<Plan>();
  const [query, search] = useState("");
  const { page, call, go, confirm } = f;
  const base = { id: m.id, key: d.key };
  const body = { ...base, at, amount: decimal(amount), method, reference, reviewed };
  const fund = { ...base, to: to.id, charges: ids };
  async function upload() {
    try {
      const result = await Picker.getDocumentAsync({
        type: ["image/jpeg", "image/png", "application/pdf"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const source = new File(asset.uri);
      if (source.size > 5242880) return f.fail("Elige un comprobante de hasta 5 MB.");
      attach({ fileName: asset.name, mimeType: asset.mimeType || "", contentBase64: await source.base64() });
      f.fail("");
    } catch {
      f.fail("No se pudo leer el archivo. Elige otro comprobante.");
    }
  }
  const label = (id: string) => {
    const c = charges.find((r) => r.id === id);
    return c ? (concepts[c.type] || c.type) + " · " + c.period : "Cargo";
  };
  if (page === "fund")
    return (
      <>
        <Amount label={"Fondo de " + m.name} value={m.remaining} />
        <Eyebrow>¿A quién se le pagan cargos?</Eyebrow>
        <TextBox placeholder="Buscar socio" value={query} onChangeText={search} />
        {[m, ...d.members.filter((r) => r.id !== m.id)]
          .filter((r) => match(r.name, query))
          .map((r) => (
            <Option
              key={r.id}
              title={r.name}
              sub={r === m ? "Titular del fondo" : "Usar el fondo de otra persona"}
              onPress={() =>
                call<{ charges: Charge[] }>("fund-charges", { id: r.id }, (res) => {
                  pick(r);
                  list(res.charges);
                  mark([]);
                  go("choose");
                })
              }
            />
          ))}
      </>
    );
  if (page === "choose")
    return (
      <>
        <Eyebrow>Cargos de {to.name}</Eyebrow>
        {charges.length ? (
          <>
            <Card>
              {charges.map((c) => (
                <Option
                  key={c.id}
                  checked={ids.includes(c.id)}
                  title={label(c.id)}
                  sub={money(c.total) + (c.fine ? " · Incluye multa de " + money(c.fine) : "")}
                  onPress={() => mark(toggle(ids, c.id))}
                />
              ))}
            </Card>
            <PrimaryButton
              label="Revisar descuento"
              disabled={!ids.length}
              onPress={() =>
                call<Plan>("fund-preview", fund, (r) => {
                  set(r);
                  go("debit");
                })
              }
            />
          </>
        ) : (
          <Note>Sin cargos para descontar.</Note>
        )}
      </>
    );
  if (page === "debit" && plan)
    return (
      <>
        <Card>
          <Eyebrow>{to.name}</Eyebrow>
          {plan.items.map((i) => (
            <Amount
              key={i.id}
              label={label(i.id) + (i.fine ? " · Multa " + money(i.fine) : "")}
              value={i.amount}
            />
          ))}
          <Amount label={"Quedará en el fondo de " + m.name} value={plan.remainingAfter} />
        </Card>
        <PrimaryButton
          disabled={!(plan.total > 0)}
          label={"Descontar " + money(plan.total)}
          onPress={() =>
            confirm(
              "¿Descontar del fondo de " + m.name + "?",
              money(plan.total) + " para pagar cargos de " + to.name + ". No se entrega efectivo.",
              "fund",
              { ...fund, revision: plan.revision },
              "Descontar",
            )
          }
        />
      </>
    );
  const sample = d.status === "draft";
  if (page === "message" && preview)
    return (
      <>
        <Eyebrow>{sample ? "Ejemplo sin envío" : "Entrega a " + m.name}</Eyebrow>
        <Card>
          {Object.entries(preview.breakdown)
            .filter(([k, v]) => concepts[k] && v)
            .map(([k, v]) => (
              <Amount key={k} label={concepts[k]} value={v} />
            ))}
          <Amount label="Quedaría por entregar" value={preview.remainingAfter} />
        </Card>
        <Card>
          <Text style={s.text}>
            {messageParts(preview.message).map((p, i) => (
              <Text key={i} style={p.bold ? s.label : undefined}>
                {p.text}
              </Text>
            ))}
          </Text>
        </Card>
        {!sample && (
          <PrimaryButton
            label="Registrar entrega"
            onPress={() =>
              confirm(
                "¿Ya entregaste " + money(body.amount) + "?",
                m.name +
                  " · " +
                  methodLabel[method] +
                  ". Se registrará la salida y se solicitará el aviso por WhatsApp. SOMA no transfiere dinero.",
                "payout",
                { ...body, revision: preview.revision, file: method === "transfer" ? file : undefined },
                "Sí, registrar",
              )
            }
          />
        )}
      </>
    );
  const review = () => {
    const now = new Date().toISOString();
    stamp(now);
    call<Preview>("payout-preview", { ...body, at: now }, (r) => {
      show(r);
      go("message");
    });
  };
  const limit = Math.min(m.remaining, d.cash);
  return (
    <>
      <Amount label={m.name} value={m.remaining} />
      <Note>Registra dinero que ya entregaste. SOMA no realiza transferencias.</Note>
      <Field label="Importe entregado hoy" hint={"Máximo disponible · " + money(limit)}>
        <TextBox value={amount} onChangeText={enter} keyboardType="decimal-pad" />
      </Field>
      <Chips
        selected={method}
        onPick={choose}
        items={["cash", "transfer", "other"].map((key) => ({ key, label: methodLabel[key] }))}
      />
      <Field label={method === "transfer" ? "Referencia opcional" : "Referencia de la entrega"}>
        <TextBox value={reference} onChangeText={type} placeholder="Ej. Recibo 001" />
      </Field>
      {method === "transfer" && (
        <GhostButton label={file?.fileName || "Adjuntar foto o PDF · Hasta 5 MB"} onPress={upload} />
      )}
      {m.debt > 0 && (
        <Option
          title={"Revisé la deuda de " + money(m.debt)}
          sub="Seguirá pendiente después de la entrega"
          checked={reviewed}
          onPress={() => check(!reviewed)}
        />
      )}
      <PrimaryButton
        label="Revisar entrega y aviso"
        disabled={
          !(body.amount > 0 && body.amount <= limit) ||
          (m.debt > 0 && !reviewed) ||
          (method === "transfer" ? !file : !reference.trim())
        }
        onPress={review}
      />
    </>
  );
}
