import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../../brand";
import { money } from "../format";
import { s as ui } from "../ui";
import Tap from "../../components/Tap";
import type { Dialog } from "./forms";
import type { GroupCashKind, MovementItem, Transaction } from "./types";

// Un movimiento del estado de cuenta, como MovementRow / GroupMovementRow de la web: lo propio, o
// lo de la caja de un grupo vinculado (pago de un socio, préstamo, salida…) con la etiqueta del
// grupo, el saldo de la cuenta que dejó y, debajo, su multa que pasó al Fondo SOMA. El monto y el
// saldo llegan calculados (mobilePersonalView.ts); aquí solo se dibuja.

const INCOME = "#2E7D4F";
const EXPENSE = "#C2412D";

const KIND: Record<GroupCashKind, { icon: React.ComponentProps<typeof Ionicons>["name"]; color: string }> = {
  payment: { icon: "arrow-down", color: INCOME },
  loan: { icon: "cash-outline", color: "#2F5FA8" },
  movement_in: { icon: "add", color: "#0F766E" },
  movement_out: { icon: "arrow-up", color: EXPENSE },
  movement_recovery: { icon: "arrow-undo", color: INCOME },
  closeout_payout: { icon: "gift-outline", color: "#8A6A1F" },
  closeout_reversal: { icon: "arrow-undo", color: "#8A6A1F" },
  admin_fee_payout: { icon: "briefcase-outline", color: "#0F8FA6" },
  admin_fee_reversal: { icon: "arrow-undo", color: "#0F8FA6" },
  soma_fines: { icon: "swap-horizontal", color: brand.forest },
};

const signed = (amount: number) => `${amount >= 0 ? "+" : "−"}${money(Math.abs(amount))}`;

export const ManualActions = React.createContext<{
  manual: Map<string, Transaction>;
  open: (dialog: Dialog) => void;
} | null>(null);

// Se usa el mismo identificador en el resumen, los filtros y ambas cuentas.
export function ManualEntry({ id, children }: { id: string; children: React.ReactNode }) {
  const actions = React.useContext(ManualActions);
  const transaction = actions?.manual.get(id);
  if (!actions || !transaction) return <>{children}</>;
  return (
    <View style={st.manual}>
      <View style={{ flex: 1 }}>{children}</View>
      <Tap accessibilityRole="button" accessibilityLabel={`Eliminar ${transaction.description}, ${money(Number(transaction.amount))}`}
        accessibilityHint="Abre la confirmación antes de modificar el saldo"
        style={st.remove} onPress={() => actions.open({ type: "void", transaction })}>
        <Ionicons name="trash-outline" size={19} color={brand.muted} />
      </Tap>
    </View>
  );
}

export function InterestMovement({ amount, description, balance = null }: { amount: number; description: string; balance?: number | null }) {
  return (
    <View style={[st.row, { alignItems: "center" }]}>
      <Icon name="trending-up" color="#0F766E" />
      <View style={st.description}>
        <Text style={ui.label}>{description || "Interés del banco"}</Text>
      </View>
      <Amount value={signed(amount)} color="#0F766E" balance={balance} />
    </View>
  );
}

export function MovementLine({ item }: { item: MovementItem }) {
  if (item.type === "personal") {
    if (item.categoryKey === "bank-interest") return <InterestMovement amount={item.amount} description={item.description} balance={item.balanceAfter} />;
    const income = item.kind === "income";
    // Retirar o depositar efectivo (docs/efectivo.md): mueve dinero entre cuentas, no es gasto ni ingreso.
    const color = item.transfer ? brand.muted : income ? INCOME : EXPENSE;
    const where = item.account === "cash" ? "efectivo" : "banco";
    const subtitle = item.transfer ? `${income ? "Entró al" : "Salió del"} ${where}` : `${item.category ?? (income ? "Ingreso" : "Gasto")}${item.account === "cash" ? " · Efectivo" : ""}`;
    return (
      <ManualEntry id={item.id}>
        <View style={st.row}>
          <Icon name={item.transfer ? "swap-horizontal" : income ? "arrow-down" : "arrow-up"} color={color} />
          <View style={st.description}>
            <Text style={ui.label}>{item.description}</Text>
            <Text style={ui.small}>{subtitle}</Text>
          </View>
          <Amount value={`${income ? "+" : "−"}${money(item.amount)}`} color={color} balance={item.balanceAfter} />
        </View>
      </ManualEntry>
    );
  }
  const kind = KIND[item.kind] ?? KIND.payment;
  return (
    <View style={{ gap: 6 }}>
      <View style={st.row}>
        <Icon name={kind.icon} color={kind.color} />
        <View style={st.description}>
          <Text style={ui.label}>{item.title}</Text>
          <View style={st.chip}>
            <Ionicons name="people" size={14} color={brand.forest} />
            <Text style={st.chipText}>{item.group}</Text>
          </View>
          {item.transfer ? <Text style={ui.small}>Traspaso de la caja al Fondo SOMA</Text> : item.kind !== "payment" && item.detail ? <Text style={ui.small}>{item.detail}</Text> : null}
        </View>
        <Amount value={item.transfer ? money(Math.abs(item.amount)) : signed(item.amount)} color={item.transfer ? brand.forest : item.amount >= 0 ? INCOME : EXPENSE} balance={item.kind === "payment" ? null : item.balanceAfter} />
      </View>
      {item.kind !== "payment" && item.fines.map((fine) => (
        <View key={fine.id} style={st.fine}>
          <Ionicons name="business-outline" size={14} color={brand.forest} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={st.fineText}>De este pago, {money(fine.amount)} de multa → Fondos de SOMA</Text>
            {fine.detail ? <Text style={ui.small}>{fine.detail}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function Icon({ name, color }: { name: React.ComponentProps<typeof Ionicons>["name"]; color: string }) {
  return (
    <View style={[st.icon, { backgroundColor: `${color}1A` }]}>
      <Ionicons name={name} size={18} color={color} />
    </View>
  );
}

function Amount({ value, color, balance }: { value: string; color: string; balance: number | null }) {
  return (
    <View style={st.amount}>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[ui.amount, { color, marginLeft: 0, fontVariant: ["tabular-nums"] }]}>{value}</Text>
      {balance !== null ? <Text style={ui.small}>Saldo {money(balance)}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  manual: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 52 },
  remove: { alignItems: "center", justifyContent: "center", width: 48, minHeight: 48 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", columnGap: 10, rowGap: 4, paddingVertical: 6 },
  description: { flexGrow: 1, flexBasis: 112, gap: 3 },
  amount: { alignItems: "flex-end", marginLeft: "auto", maxWidth: "100%" },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  chip: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", maxWidth: "100%", gap: 5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: "#E6F3EC" },
  chipText: { flexShrink: 1, fontSize: 13, lineHeight: 17, fontWeight: "700", color: brand.forest },
  fine: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginLeft: 17, paddingLeft: 26, paddingVertical: 4, borderLeftWidth: 2, borderLeftColor: "rgba(201,162,74,0.6)" },
  fineText: { fontSize: 13, fontWeight: "700", color: brand.forest },
});
