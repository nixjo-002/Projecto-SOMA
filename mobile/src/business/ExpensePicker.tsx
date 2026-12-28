import { useMemo } from "react";
import { Text, View } from "react-native";
import { space } from "../brand";
import { s } from "../member/ui";
import { Choice } from "./Browse";
import { unlinkedExpenses, type Book } from "./cash";
import { money } from "./model";

type Expense = Book["entries"][number];

export function ExpensePicker({
  book,
  cents,
  expense,
  select,
  skipped,
  cash,
}: {
  book: Book;
  cents: number;
  expense?: Expense;
  select: (entry?: Expense) => void;
  skipped?: boolean;
  cash?: boolean;
}) {
  const entries = useMemo(() => unlinkedExpenses(book), [book]);
  if (!entries.length || (!cents && !expense)) return null;
  return (
    <View style={{ gap: space.small }}>
      <Text style={s.label}>¿Ya anotaste este adicional en Caja?</Text>
      <Choice
        hint="Buscar gasto por nombre o fecha"
        collapsedLabel="Elegir gasto anterior o continuar"
        items={[
          { key: "new", label: cash ? "Registrar un pago nuevo" : "Continuar sin vincular un gasto" },
          ...entries.map((e) => ({
            key: String(e.sequence),
            label:
              e.label +
              " · " +
              money(e.cents) +
              " · " +
              e.day.split("-").reverse().join("/") +
              " · #" +
              e.sequence,
          })),
        ]}
        selected={expense ? String(expense.sequence) : skipped ? "new" : ""}
        onPick={(key) => select(entries.find((e) => String(e.sequence) === key))}
      />
      {expense ? (
        <Text style={s.small}>
          {expense.cents > cents
            ? "El gasto supera el adicional por " +
              money(expense.cents - cents) +
              ". Elige otro gasto o revisa el costo real."
            : "Se vinculará sin descontar dinero otra vez. " +
              (expense.cents < cents
                ? "Faltarán " + money(cents - expense.cents) + " por registrar."
                : "El adicional queda cubierto.")}
        </Text>
      ) : (
        <Text style={s.small}>
          Si ya lo pagaste, elige el gasto para que se cuente una sola vez en la ganancia.
        </Text>
      )}
    </View>
  );
}
