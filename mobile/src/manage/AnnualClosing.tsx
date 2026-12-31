import { memo, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Text, Image } from "react-native";
import { Hero, Card, Eyebrow, s, BigMoney, Divider } from "../member/ui";
import { money, longDay } from "../member/format";
import { Note, Field, Chips, TextBox, PrimaryButton, GhostButton } from "../member/finance/kit";
import { Option } from "./DirectoryKit";
import { toggle } from "./roster";
import { Amount, type Flow } from "./ClosingKit";
import { closingSearch, methodLabel, concepts, decimal, type Annual, type Ledger, type Payout } from "./closing";
import { StatementSheet } from "./StatementSheet.native";
import { Delivery, type Preview } from "./ClosingDelivery";

const modes: Record<string, string> = { none: "No devolver", all: "A todos", selected: "Elegir socios" };
const rules: Record<string, string> = {
  equal: "Partes iguales",
  proportional: "Proporcional",
  manual_percent: "Porcentaje",
  manual_amount: "Importe",
};
const items = (o: Record<string, string>) => Object.entries(o).map(([key, label]) => ({ key, label }));
type Props = { data: Annual; flow: Flow };
const batchSize = 16;

const Recipient = memo(function Recipient({ id, name, sub, checked, pick, edit, label, value }: {
  id: string; name: string; sub: string; checked: boolean; label?: string; value: string;
  pick: Dispatch<SetStateAction<string[]>>;
  edit: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  return (
    <Card>
      <Option title={name} sub={sub} checked={checked} onPress={() => pick(prev => toggle(prev, id))} />
      {checked && label && (
        <Field label={label}>
          <TextBox value={value} placeholder="0,00" keyboardType="decimal-pad"
            onChangeText={v => edit(prev => ({ ...prev, [id]: v }))} />
        </Field>
      )}
    </Card>
  );
});

function Settings({ data: d, flow: f }: Props) {
  const { page, confirm } = f;
  const c = d.capital;
  const rewards = page === "rewards",
    coverage = page === "coverage";
  const winners = c?.rewards.winners ?? [];
  const [mode, choose] = useState(rewards ? c?.rewards.mode || "equal" : d.mode);
  const [users, pick] = useState(() => rewards ? winners.map((w) => w.userId) : d.selected);
  const [amounts, edit] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      coverage
        ? (c?.ventures ?? []).map((v) => [v.key, String(v.covered)])
        : winners.map((w) => [w.userId, String(w.percent ?? w.amount ?? "")]),
    ),
  );
  const values = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, decimal(v)]));
  const selected = useMemo(() => new Set(users), [users]);
  const recipients = useMemo(() => rewards
    ? c?.ranking.map(r => ({
        id: r.userId, name: r.fullName,
        sub: ["Interés pagado " + money(r.interestPaid), r.warning].filter(Boolean).join(" · "),
      }))
    : d.members.map(m => ({ id: m.id, name: m.name, sub: money(m.eligible) })),
    [rewards, c, d.members]);
  const input = (key: string) => (
    <TextBox
      value={amounts[key] ?? ""}
      placeholder="0,00"
      keyboardType="decimal-pad"
      onChangeText={(v) => edit({ ...amounts, [key]: v })}
    />
  );
  if (coverage && c)
    return (
      <>
        <Card>
          <Eyebrow>Fondo SOMA</Eyebrow>
          <Amount label="Antes de cubrir pérdidas" value={c.fund.before} />
          <Amount label="Disponible hoy" value={c.fund.after} />
        </Card>
        {c.ventures.map((v) => (
          <Field
            key={v.key}
            label={v.title}
            hint={"Pendiente " + money(v.pending) + " · Máximo " + money(v.coverable)}
          >
            {input(v.key)}
          </Field>
        ))}
        <PrimaryButton
          label="Guardar cobertura"
          disabled={
            c.ventures.some((v) => !Number.isFinite(values[v.key]) || values[v.key] > v.coverable) ||
            Object.values(values).reduce((n, v) => n + Math.round(v * 100), 0) > Math.round(c.fund.before * 100)
          }
          onPress={() =>
            confirm(
              "¿Actualizar cobertura?",
              "Se volverán a calcular los saldos del borrador.",
              "coverage",
              { values },
              "Guardar",
            )
          }
        />
      </>
    );
  const title = rewards ? "Premios" : "Devolución de agasajo";
  const options = rewards ? rules : modes;
  const manual = rewards && mode.startsWith("manual");
  return (
    <>
      <Eyebrow>{title}</Eyebrow>
      {rewards && c && <Amount label="Fondo de premios" value={c.pool} />}
      <Chips
        items={items(options)}
        selected={mode}
        onPick={(v) => {
          if (v !== mode && rewards) edit({});
          choose(v);
        }}
      />
      {(rewards || mode === "selected") &&
        recipients?.map(r => (
          <Recipient key={r.id} {...r} checked={selected.has(r.id)} pick={pick} edit={edit}
            label={manual ? mode === "manual_percent" ? "Porcentaje" : "Importe" : undefined}
            value={amounts[r.id] ?? ""} />
        ))}
      <PrimaryButton
        label="Guardar en borrador"
        disabled={(mode === "selected" && !users.length) || (manual && users.some((u) => !(values[u] > 0)))}
        onPress={() =>
          confirm(
            title,
            options[mode] +
              (rewards || mode === "selected" ? " · " + users.length + " seleccionados" : "") +
              ". Se recalcularán los saldos.",
            page,
            { users, mode, values },
            "Guardar",
          )
        }
      />
    </>
  );
}
function RecordDetail({ p, flow: f }: { p: Payout; flow: Flow }) {
  const [reason, set] = useState("");
  const [proof, view] = useState<{ mime: string; content: string }>();
  const fund = p.method === "fund";
  return (
    <>
      <Card>
        <Eyebrow>{p.name}</Eyebrow>
        <Amount label={methodLabel[p.method]} value={p.amount} />
        <Text style={s.small}>
          {longDay(p.date.slice(0, 10))} · {p.reference}
        </Text>
        {!!p.beneficiary && <Text style={s.label}>{p.beneficiary}</Text>}
        {p.items?.map((i, j) => (
          <Amount key={j} label={(concepts[i.type] || i.type) + " · " + i.period} value={i.amount} />
        ))}
        {p.reversed && <Text style={s.text}>Anulado · {p.reason}</Text>}
      </Card>
      {p.proof && !proof && (
        <Option title="Ver comprobante" onPress={() => f.call("proof", { payoutId: p.id }, view)} />
      )}
      {proof &&
        (proof.mime === "application/pdf" ? (
          <StatementSheet proof pdf={proof.content} close={() => view(undefined)} />
        ) : (
          <Image
            source={{ uri: "data:" + proof.mime + ";base64," + proof.content }}
            style={{ width: "100%", height: 400 }}
            resizeMode="contain"
          />
        ))}
      {!p.reversed && (
        <>
          {f.admin && (fund || p.notification === "failed") && (
            <GhostButton
              label={fund ? "Avisar del descuento" : "Reintentar aviso"}
              onPress={() =>
                f.confirm(
                  "¿Enviar aviso?",
                  p.name + " · " + money(p.amount) + " por WhatsApp.",
                  fund ? "notify" : "retry",
                  { payoutId: p.id },
                  "Enviar",
                )
              }
            />
          )}
          <Field label="Si necesitas anular este registro">
            <TextBox placeholder="Motivo de la anulación" value={reason} onChangeText={set} />
          </Field>
          {!!reason.trim() && (
            <PrimaryButton
              tone="danger"
              label="Revisar anulación"
              onPress={() =>
                f.confirm(
                  "¿Anular " + money(p.amount) + "?",
                  p.name +
                    " · " +
                    (fund
                      ? "Los cargos volverán a quedar pendientes y se devolverá el descuento al fondo."
                      : "Confirma solo si el dinero ya volvió a caja. Puede enviarse un aviso de corrección."),
                  "reverse",
                  { payoutId: p.id, reason, restored: true },
                  "Anular registro",
                )
              }
            />
          )}
        </>
      )}
    </>
  );
}
export function AnnualClosing({ data: d, flow: f }: Props) {
  const { page, go, confirm } = f;
  const [q, search] = useState("");
  const [filter, select] = useState("all");
  const [limit, more] = useState(batchSize);
  const [historyLimit, moreHistory] = useState(batchSize);
  const find = useMemo(() => closingSearch(d.members), [d.members]);
  const visible = useMemo(() => find(q, filter), [find, q, filter]);
  const [member, open] = useState<Ledger>();
  const [record, see] = useState<Payout>();
  const draft = d.status === "draft";
  const c = d.capital;
  const m = member;
  const [example, setExample] = useState<Preview>();
  const history = (rows: Payout[]) =>
    rows.map((p) => (
      <Option
        key={p.id}
        title={p.name + " · " + money(p.amount)}
        sub={[
          longDay(p.date.slice(0, 10)),
          methodLabel[p.method],
          p.reversed ? "Anulado" : p.notification === "failed" ? "Aviso fallido" : "",
          p.beneficiary,
        ]
          .filter(Boolean)
          .join(" · ")}
        onPress={() => {
          see(p);
          go("record");
        }}
      />
    ));
  if (page === "record" && record) return <RecordDetail p={record} flow={f} />;
  if (page === "history")
    return (
      <>
        <Eyebrow>Entregas y descuentos</Eyebrow>
        {history(d.payouts.slice(0, historyLimit))}
        {historyLimit < d.payouts.length &&
          <GhostButton label={"Ver más · " + historyLimit + " de " + d.payouts.length}
            onPress={() => moreHistory(n => n + batchSize)} />}
      </>
    );
  if (["agasajo", "rewards", "coverage"].includes(page)) return <Settings data={d} flow={f} />;
  if (page === "interest" && m)
    return (
      <>
        <Eyebrow>{m.name}</Eyebrow>
        <Amount label={draft ? "Interés actual" : "Interés aprobado"} value={m.interest} />
        {!draft && !!m.drift && (
          <Note>El cálculo actual difiere del aprobado. El saldo conserva el importe del cierre.</Note>
        )}
        {m.story?.map((step, i) => (
          <Card key={i}>
            {step.amount != null ? (
              <Amount label={step.title} value={step.amount} />
            ) : (
              <Text style={s.label}>{step.title}</Text>
            )}
            <Text style={s.text}>{step.text}</Text>
          </Card>
        ))}
        {draft && m.future != null && <Amount label="Proyección de interés al cierre" value={m.future} />}
      </>
    );
  if (page === "member" && m)
    return (
      <>
        <Hero>
          <Eyebrow light>
            {m.name} · {draft ? "Estimado" : "Por entregar"}
          </Eyebrow>
          <BigMoney light value={m.remaining} />
        </Hero>
        <Card>
          <Amount label="Cuotas" value={m.fee} />
          {!!m.used && <Text style={s.small}>{money(m.used)} de ahorro usado ya se descontaron.</Text>}
          {m.story?.length ? (
            <Option
              title={"Intereses · " + money(m.interest)}
              sub="Ver cálculo paso a paso"
              onPress={() => go("interest")}
            />
          ) : (
            <Amount label="Intereses" value={m.interest} />
          )}
          {(["agasajo", "extra", "reward", "recovery"] as const).map((k) =>
            m[k] ? <Amount key={k} label={concepts[k]} value={m[k]} /> : null,
          )}
          <Divider />
          <Amount label="Le corresponde" value={m.total} />
          {!!m.paid && <Amount label="Entregado en dinero" value={m.paid - (m.debited || 0)} />}
          {!!m.debited && <Amount label="Descontado del fondo" value={m.debited} />}
          {!!m.overpaid && <Amount label="Entregado de más" value={m.overpaid} />}
        </Card>
        {m.debt > 0 && <Note>Debe {money(m.debt)}. La deuda no se descuenta automáticamente.</Note>}
        {m.remaining > 0 &&
          (draft ? (
            <GhostButton
              label="Ver aviso sin enviarlo"
              onPress={() =>
                f.call<Preview>("example", { id: m.id, key: d.key, at: new Date().toISOString() }, (r) => {
                  setExample(r);
                  go("message");
                })
              }
            />
          ) : (
            <>
              <PrimaryButton label="Registrar entrega" onPress={() => go("payout")} />
              <Option
                title="Pagar cargos con este fondo"
                sub="Del socio o de otra persona del grupo"
                onPress={() => go("fund")}
              />
            </>
          ))}
        {history(d.payouts.filter((p) => p.userId === m.id))}
      </>
    );
  if (page === "review")
    return (
      <>
        <Card>
          <Eyebrow>Reparto de intereses</Eyebrow>
          <Amount label="Interés actual" value={d.interest.current} />
          <Amount label="Para cuotas" value={d.interest.fee} />
          <Amount label="Para agasajo" value={d.interest.agasajo} />
          {draft && <Amount label="Proyección al cierre" value={d.interest.future} />}
        </Card>
        {draft && (
          <>
            <Option title="Devolución de agasajo" sub={modes[d.mode]} onPress={() => go("agasajo")} />
            {c && c.pool > 0 && (
              <Option
                title={"Premios · " + money(c.pool)}
                sub={c.rewards.error || "Revisar distribución"}
                onPress={() => go("rewards")}
              />
            )}
            {!!c?.ventures.length && (
              <Option
                title="Cobertura de pérdidas"
                sub={"Fondo SOMA · " + money(c.fund.covered)}
                onPress={() => go("coverage")}
              />
            )}
            <Note>{d.next.detail}</Note>
            {d.allowed && (
              <PrimaryButton
                label="Aprobar cierre"
                onPress={() =>
                  confirm(
                    "¿Aprobar el cierre de " + d.year + "?",
                    money(d.totals.entitlement) +
                      " para " +
                      d.members.length +
                      " socios. Los importes quedarán fijados y no podrás editar el reparto. Las entregas se registran después.",
                    "freeze",
                    {},
                    "Aprobar cierre",
                  )
                }
              />
            )}
          </>
        )}
      </>
    );
  if (page !== "main" && m) return <Delivery example={draft ? example : undefined} data={d} m={m} flow={f} />;
  return (
    <>
      <Hero>
        <Eyebrow light>{draft ? "Total estimado" : "Falta entregar"}</Eyebrow>
        <BigMoney light value={draft ? d.totals.entitlement : d.totals.remaining} />
      </Hero>
      <Card>
        {!draft && <Amount label="Entregado o descontado" value={d.totals.paid} />}
        <Amount label="Caja disponible" value={d.cash} />
        {d.cash < d.totals.remaining && <Amount label="Falta en caja" value={d.totals.remaining - d.cash} />}
        <Option
          title={draft ? d.next.title : "Reparto de intereses"}
          icon="pie-chart-outline"
          sub={draft ? "Revisar reparto y aprobación" : d.next.title}
          onPress={() => go("review")}
        />
        {!!d.payouts.length && (
          <Option title="Entregas y descuentos" icon="time-outline" onPress={() => go("history")} />
        )}
      </Card>
      <TextBox placeholder="Buscar socio" value={q} onChangeText={v => { search(v); more(batchSize); }} />
      <Chips
        items={items(
          draft
            ? { all: "Todos", debt: "Con deuda" }
            : { all: "Todos", pending: "Por entregar", debt: "Con deuda" },
        )}
        selected={filter}
        onPick={v => { select(v); more(batchSize); }}
      />
      {!visible.length ? (
        <Note>Sin socios para esta selección.</Note>
      ) : (
        <Card>
          {visible.slice(0, limit).map((r) => (
            <Option
              key={r.id}
              title={r.name}
              sub={[
                money(r.remaining),
                draft ? "Estimado" : r.remaining ? "Por entregar" : r.paid ? "Completado" : "Sin saldo",
                r.debt ? "Debe " + money(r.debt) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              onPress={() => {
                open(r);
                go("member");
              }}
            />
          ))}
          {limit < visible.length &&
            <GhostButton label={"Ver más · " + limit + " de " + visible.length}
              onPress={() => more(n => n + batchSize)} />}
        </Card>
      )}
    </>
  );
}
