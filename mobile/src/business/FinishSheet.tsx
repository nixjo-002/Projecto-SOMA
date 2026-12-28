import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { Card, s } from "../member/ui";
import { Chips, DateField, Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { Details } from "./Details";
import { OrderInstructions } from "./OrderInstructions";
import { finishPreparation } from "./finishPreparation";
import type { Outcome, Run } from "./inventory";
import { money, portions, type Quote } from "./model";
import type { Order } from "./orders";

import { unlinkedExpenses } from "./cash";
import { ExpensePicker } from "./ExpensePicker";
import type { Book } from "./cash";

type Props = {
  book?: Book;
  run: Run;
  order: Order;
  plan?: Quote;
  session: Session;
  customer?: string;
  version: number;
  today: string;
  back?: () => void;
  close: () => void;
  saved: () => void;
};

export function FinishSheet({
  book,
  run,
  order,
  plan,
  session,
  customer,
  version,
  today,
  close,
  back,
  saved,
}: Props) {
  const [expense, setExpense] = useState<Book["entries"][number] | null>();
  const earlierExpenses = useMemo(
    () => (book && run.extraCost !== undefined ? unlinkedExpenses(book) : []),
    [book, run.extraCost],
  );
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const draft = useMemo(() => finishPreparation(run, fields), [run, fields]);
  const body = useMemo(
    () => draft.body && { ...draft.body, version, quote: order.quote },
    [draft, version, order.quote],
  );
  const [preview, setPreview] = useState<{ body: typeof body; result: Outcome }>();
  const result = preview?.body === body ? preview?.result : undefined;
  useEffect(() => {
    if (!body) return;
    let current = true;
    const timer = setTimeout(() => {
      api<Outcome>("business/finish", session, { ...body, confirm: false })
        .then((result) => {
          if (current) setPreview({ body, result });
        })
        .catch((e: Error) => {
          if (current) setError(e.message);
        });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [body, session, attempt]);

  function edit(key: string, text: string) {
    if (busy) return;
    setError("");
    setFields((previous) => {
      const next = { ...previous, [key]: text };
      if (key.endsWith("made")) {
        const id = key.slice(0, -4);
        delete next[id + "choice"];
        delete next[id + "keep"];
      }
      return next;
    });
  }
  async function finish() {
    if (!body || !result || busy) return;
    if (
      expense === undefined &&
      result.extraCost &&
      earlierExpenses.some((e) => e.cents === result.extraCost)
    ) {
      setError(
        "Hay un gasto por ese importe. Elige el gasto anterior o indica que no corresponde a este pedido.",
      );
      return;
    }
    if (expense && expense.cents > (result.extraCost ?? 0))
      return setError("Revisa el gasto elegido. Supera el costo del adicional.");
    setBusy(true);
    setError("");
    try {
      await api("business/finish", session, { ...body, confirm: true, expenseSequence: expense?.sequence });
      saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function field(key: string, label: string, n: number | string) {
    return (
      <Field label={label}>
        <BusinessInput
          accessibilityLabel={label}
          keyboardType="decimal-pad"
          selectTextOnFocus
          editable={!busy}
          value={fields[key] ?? String(n)}
          onChangeText={(text) => edit(key, text)}
        />
      </Field>
    );
  }
  return (
    <Sheet
      visible
      busy={busy}
      title="Terminar preparación"
      subtitle={[customer, order.quantity + " × " + order.product].filter(Boolean).join(" · ")}
      onClose={close}
      onBack={back}
    >
      <OrderInstructions notes={order.notes} />
      {run.withoutStock && <Text style={s.small}>El pedido cubre la tanda completa. Las porciones extra quedan sin seguimiento y no se cuentan como desperdicio.</Text>}
      {plan?.extra && (
        <Text style={s.label}>
          Adicional · {plan.quantity} × {plan.extra.name}
        </Text>
      )}
      {run.steps.map((t) => {
        const id = t.recipe;
        const made = Number(fields[id + "made"] ?? t.produced);
        const extra = made - t.fresh;
        if (run.withoutStock || !t.batches || !Number.isSafeInteger(extra) || extra <= 0) return null;
        const choice = fields[id + "choice"];
        const keep = choice === "all" ? extra : choice === "some" ? Number(fields[id + "keep"]) : 0;
        return (
          <Card key={id}>
            <Text style={s.title}>{t.name}</Text>
            <Text style={s.text}>
              {fields[id + "made"] === undefined ? "La receta rinde" : "Preparaste"} {portions(made)} y el
              pedido usa {t.fresh}.
            </Text>
            <Text style={s.label}>
              {extra === 1
                ? "¿Guardas la porción que sobra?"
                : "Sobran " + extra + " porciones. ¿Cuántas guardas?"}
            </Text>
            <Chips
              selected={choice === "some" && extra <= 4 ? fields[id + "keep"] : choice}
              onPick={(key) => {
                if (/^\d+$/.test(key)) {
                  edit(id + "keep", key);
                  edit(id + "choice", "some");
                } else edit(id + "choice", key);
              }}
              items={[
                { key: "none", label: extra === 1 ? "No" : "Ninguna" },
                ...(extra > 4
                  ? [{ key: "some", label: "Algunas" }]
                  : Array.from({ length: extra - 1 }, (_, index) => ({
                      key: String(index + 1),
                      label: String(index + 1),
                    }))),
                { key: "all", label: extra === 1 ? "Sí" : "Todas" },
              ]}
            />
            {choice === "some" && extra > 4 && field(id + "keep", "Porciones que guardas", "")}
            {choice && Number.isInteger(keep) && (keep > 0 || choice === "none") && keep <= extra && (
              <Text style={s.small}>
                {keep > 0 ? "Para otro pedido · " + portions(keep) : ""}
                {keep < extra ? (keep ? " · " : "") + "Descarte · " + portions(extra - keep) : ""}
              </Text>
            )}
            {keep > 0 && (
              <Details
                label={
                  fields[id + "expiry"]
                    ? "Usar hasta " + fields[id + "expiry"]
                    : "Añadir fecha de uso (opcional)"
                }
              >
                <DateField
                  today={today}
                  min={today}
                  optional
                  value={fields[id + "expiry"] ?? ""}
                  onChange={(day) => edit(id + "expiry", day)}
                />
              </Details>
            )}
          </Card>
        );
      })}
      <Details label="Ajustar cantidades, tiempo o gastos">
        {run.steps
          .filter((t) => t.batches > 0)
          .map((t) => (
            <Card key={t.recipe}>
              <Text style={s.label}>{t.name}</Text>
              {field(t.recipe + "made", "Porciones obtenidas", t.produced)}
              {field(t.recipe + "time", "Minutos de trabajo", t.active)}
              {field(
                t.recipe + "extras",
                run.extraCost !== undefined
                  ? "Otros gastos sin el adicional (USD)"
                  : "Servicios y otros gastos (USD)",
                t.extras / 100,
              )}
            </Card>
          ))}
        {run.extraCost !== undefined && field("extraCost", "Costo del adicional (USD)", run.extraCost / 100)}
        {field("pack", "Empaque (USD)", run.packaging / 100)}
      </Details>
      {result && (
        <View style={s.row}>
          <Text style={[s.label, { flex: 1 }]}>Costo {money(result.total)}</Text>
          <Text style={[s.label, { flex: 1 }]}>
            {result.profit < 0 ? "Pérdida" : "Ganancia"} {money(Math.abs(result.profit))}
          </Text>
        </View>
      )}
      {book && run.extraCost !== undefined && (
        <ExpensePicker
          book={book}
          cents={result?.extraCost ?? run.extraCost}
          expense={expense ?? undefined}
          skipped={expense === null}
          select={(e) => {
            setExpense(e ?? null);
            setError("");
          }}
        />
      )}
      {body && !result && !error && <Text style={s.small}>Calculando el costo…</Text>}
      <FormError text={error || draft.error || ""} />
      {error && body && !result && (
        <GhostButton
          label="Reintentar"
          onPress={() => {
            setError("");
            retry((n) => n + 1);
          }}
        />
      )}
      <Text style={s.small}>
        El pedido quedará listo para entregar. El cobro y la entrega se registran aparte.
      </Text>
      <PrimaryButton busy={busy} disabled={!result} label="Marcar como listo" onPress={() => void finish()} />
    </Sheet>
  );
}
