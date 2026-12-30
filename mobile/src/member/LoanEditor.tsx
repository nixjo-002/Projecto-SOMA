import { type ReactNode, memo, useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { editLoan, validateLoanAmount, type LoanDraft } from "./loanDraft";
import { Chips, Field, MoneyBox, PrimaryButton, TextBox } from "./finance/kit";
import { money, plural } from "./format";
import { s } from "./ui";

type LoanLimits = { minAmount?: number; maxTerm: number; maxAmount: number; interestRate: number };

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
  plan,
}: {
  initial: LoanDraft;
  rules: LoanLimits;
  busy: boolean;
  save?: (draft: LoanDraft) => void;
  label?: string;
  onPreview?: (draft: LoanDraft) => void;
  plan?: (draft: LoanDraft) => ReactNode;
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
  const min = rules.minAmount ?? 1;
  const status = validateLoanAmount(draft.amount, rules.maxAmount, min);
  const invalid = status === "below" || status === "above" || status === "invalid";
  const hint =
    status === "below" ? "El mínimo es " + money(min) : status === "above"
      ? "Supera el máximo de " + money(rules.maxAmount)
      : status === "invalid"
        ? "Usa un monto positivo con hasta 2 decimales"
        : rules.maxAmount > 0
          ? `Desde ${money(min)} hasta ${money(rules.maxAmount)}`
          : `Desde ${money(min)}`;
  return (
    <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 12 }}>
      {draft.proposal && <Text style={s.small}>Propuesta válida hasta {new Date(draft.proposal.expiresAt).toLocaleString("es-EC")}</Text>}
      <View style={{ gap: 6 }}>
        <Field label="¿Cuánto necesitas?">
          <MoneyBox invalid={invalid} value={draft.amount} onChange={(amount) => update({ amount })} />
        </Field>
        <Text
          accessibilityLiveRegion="polite"
          style={[s.small, invalid && { color: "#B42318" }]}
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
      {draft.term > rules.maxTerm && <Text style={s.fine}>Elige un plazo disponible.</Text>}
      {plan && status === "valid" && draft.term <= rules.maxTerm && plan(draft)}
      {onPreview && <PrimaryButton
        label={label}
        busy={busy}
        disabled={status !== "valid" || draft.term > rules.maxTerm}
        onPress={() => onPreview(draft)}
      />}
    </View>
  );
}
