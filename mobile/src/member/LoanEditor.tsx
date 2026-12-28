import { memo, useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { editLoan, validateLoanAmount, type LoanDraft } from "./loanDraft";
import { Chips, Field, MoneyBox, PrimaryButton, TextBox } from "./finance/kit";
import { money, plural } from "./format";
import { s } from "./ui";

type LoanLimits = { maxTerm: number; maxAmount: number; interestRate: number };

const LoanTerms = memo(function LoanTerms({
  term,
  rules,
  choose,
}: {
  term: number;
  rules: LoanLimits;
  choose: (term: number) => void;
}) {
  return (
    <Field
      label={`Plazo · ${plural(term, "mes", "meses")}`}
      hint={`Interés mensual del ${rules.interestRate}%`}
    >
      <Chips
        items={Array.from({ length: rules.maxTerm }, (_, i) => ({
          key: String(i + 1),
          label: String(i + 1),
        }))}
        selected={String(term)}
        onPick={(v) => choose(Number(v))}
      />
    </Field>
  );
});

export function LoanEditor({
  initial,
  rules,
  busy,
  save,
  label = "Simular cuotas",
  onPreview,
}: {
  initial: LoanDraft;
  rules: LoanLimits;
  busy: boolean;
  save?: (draft: LoanDraft) => void;
  label?: string;
  onPreview: (draft: LoanDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const update = useCallback(
    (change: Parameters<typeof editLoan>[1]) => {
      const next = editLoan(latest.current, change);
      latest.current = next;
      setDraft(next);
      save?.(next);
    },
    [save],
  );
  const choose = useCallback((term: number) => update({ term }), [update]);
  const status = validateLoanAmount(draft.amount, rules.maxAmount);
  const hint =
    status === "above"
      ? "Supera el máximo de " + money(rules.maxAmount)
      : status === "invalid"
        ? "Usa un monto positivo con hasta 2 decimales"
        : rules.maxAmount > 0
          ? "Máximo " + money(rules.maxAmount)
          : "Puedes usar coma o punto decimal";
  return (
    <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 12 }}>
      {draft.proposal && <Text style={s.small}>Propuesta válida hasta {new Date(draft.proposal.expiresAt).toLocaleString("es-EC")}</Text>}
      <View style={{ gap: 6 }}>
        <Field label="¿Cuánto necesitas?">
          <MoneyBox invalid={status === "above" || status === "invalid"} value={draft.amount} onChange={(amount) => update({ amount })} />
        </Field>
        <Text
          accessibilityLiveRegion="polite"
          style={[s.small, (status === "invalid" || status === "above") && { color: "#B42318" }]}
        >
          {hint}
        </Text>
      </View>
      <LoanTerms rules={rules} term={draft.term} choose={choose} />
      <Field label="Motivo (opcional)">
        <TextBox
          value={draft.reason}
          onChangeText={(reason) => update({ reason })}
          maxLength={500}
          returnKeyType="done"
          accessibilityLabel="Motivo del préstamo, opcional"
          placeholder="Ej. Compra de herramientas"
        />
      </Field>
      <PrimaryButton
        label={label}
        busy={busy}
        disabled={status !== "valid" || draft.term > rules.maxTerm}
        onPress={() => onPreview(draft)}
      />
    </View>
  );
}
