import { ManualPayment } from "./ManualPayment";
import { GhostButton } from "../member/finance/kit";
import { ReviewSheet, type Loan, type Receipt } from "./ReviewSheet";
import { useEffect, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import Tap from "../components/Tap";
import { brand, display } from "../brand";
import { money, plural } from "../member/format";

type Queue = {
  receipts: { id: string; member: string; name: string; amount: number | null }[];
  loans: { id: string; name: string; amount: number; months: number }[];
};
type Actions = { onPay: (member: string) => void; onReview: (id: string) => void };

export function PendingQueue({
  session,
  slug,
  onPay,
  onReview,
  onSessionEnd,
  onRefresh,
}: Actions & {
  session: Session;
  slug: string;
  onSessionEnd: () => void;
  onRefresh: () => void;
}) {
  const [data, setData] = useState<Queue | null>(null);
  const [failed, fail] = useState(false);
  const [retry, again] = useState(0);
  const [end] = useState(() => onSessionEnd);
  useEffect(() => {
    let current = true;
    api<Queue>(`manage/groups/${slug}/pending`, session)
      .then((value) => {
        if (current) setData(value);
      })
      .catch((error) => {
        if (!current) return;
        if (error instanceof ApiError && error.status === 401) end();
        else {
          setData(null);
          fail(true);
        }
      });
    return () => {
      current = false;
    };
  }, [session, slug, retry, end]);
  if (failed)
    return (
      <Tap
        accessibilityRole="button"
        onPress={() => {
          fail(false);
          again((v) => v + 1);
        }}
        style={s.box}
      >
        <Text style={s.link}>No se pudieron consultar los pendientes. Reintentar</Text>
      </Tap>
    );
  if (!data) return <Text style={s.note}>Consultando pendientes…</Text>;
  return (
    <QueueRows
      session={session}
      slug={slug}
      onSessionEnd={onSessionEnd}
      onRefresh={onRefresh}
      data={data}
      onPay={onPay}
      onReview={onReview}
    />
  );
}

function QueueRows({
  data,
  onPay,
  onReview,
  session,
  slug,
  onSessionEnd,
  onRefresh,
}: {
  data: Queue;
  session?: Session;
  slug?: string;
  onSessionEnd?: () => void;
  onRefresh?: () => void;
} & Partial<Actions>) {
  const [limit, more] = useState(4);
  const [selected, show] = useState<(Loan | Receipt)[]>([]);
  const [resolved, resolve] = useState<string[]>([]);
  const [message, notify] = useState("");
  const receipts = data.receipts.filter((r) => !resolved.includes(r.id));
  const loans = data.loans.filter((r) => !resolved.includes(r.id));
  const counts = new Map<string, { first: Queue["receipts"][number]; count: number }>();
  for (const r of receipts) {
    const item = counts.get(r.member);
    if (item) item.count++;
    else counts.set(r.member, { first: r, count: 1 });
  }
  const rows = [
    ...Array.from(counts, ([member, { first: r, count }]) => {
      return {
        id: r.id,
        name: r.name,
        receipt: true,
        label:
          plural(count, "comprobante", "comprobantes") +
          (count === 1 && r.amount === null ? " · Monto por verificar" : ""),
        amount: count === 1 ? r.amount : null,
        open: () => show(receipts.filter((r) => r.member === member)),
      };
    }),
    ...loans.map((r) => ({
      id: r.id,
      name: r.name,
      receipt: false,
      label: `Préstamo · ${plural(r.months, "mes", "meses")}`,
      amount: r.amount,
      open: () => show([r]),
    })),
  ];
  if (!rows.length) return <Text style={s.note}>{message} Sin comprobantes ni solicitudes por revisar.</Text>;
  return (
    <View style={s.box}>
      <Text style={s.title}>Por revisar · {receipts.length + loans.length}</Text>
      {!!message && <Text style={s.link}>{message}</Text>}
      {selected.length > 0 && (
        <ReviewSheet
          items={selected}
          session={session}
          slug={slug}
          onSessionEnd={onSessionEnd}
          onClose={() => show([])}
          onManual={() => {
            const r = selected[0];
            show([]);
            if ("member" in r) onPay?.(r.member);
            else onReview?.(r.id);
          }}
          onDone={(id, text) => {
            show([]);
            resolve((ids) => [...ids, id]);
            notify(text);
            onRefresh?.();
          }}
        />
      )}
      {rows.slice(0, limit).map((row) => (
        <View key={row.id}>
          <Tap accessibilityRole="button" style={s.row} onPress={row.open}>
            <View style={[s.icon, row.receipt && { backgroundColor: brand.goldWash }]}>
              <Ionicons
                name={row.receipt ? "receipt-outline" : "calendar-outline"}
                size={20}
                color={brand.forest}
              />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.name}>{row.name}</Text>
              <Text style={s.note}>{row.label}</Text>
            </View>
            {row.amount !== null && <Text style={s.name}>{money(row.amount)}</Text>}
            <Ionicons name="chevron-forward" color={brand.muted} size={16} />
          </Tap>
        </View>
      ))}
      {rows.length > limit && (
        <Tap accessibilityRole="button" onPress={() => more(limit + 8)} style={s.row}>
          <Text style={s.link}>Ver más pendientes</Text>
        </Tap>
      )}
    </View>
  );
}
export function DemoQueue() {
  const [pay, open] = useState(false);
  const [done, finish] = useState(false);
  return (
    <>
      <QueueRows
        data={{
          receipts: [
            { id: "1", member: "a", name: "Vera - Ana", amount: 40 },
            { id: "2", member: "b", name: "Luna - Mateo", amount: null },
          ],
          loans: [{ id: "3", name: "Paz - Elena", amount: 300, months: 3 }],
        }}
      />
      <GhostButton
        label={done ? "Pago simulado · Probar otro" : "Probar pago con foto"}
        onPress={() => open(true)}
      />
      {pay && (
        <ManualPayment
          member="demo"
          demo={{
            name: "Vera - Ana",
            today: "2027-01-15",
            receipts: [],
            lines: [
              { id: "fee", label: "Cuota mensual", period: "2027-01", day: "2027-01-15", base: 4000, fine: 0 },
            ],
          }}
          onClose={() => open(false)}
          onDone={() => {
            open(false);
            finish(true);
          }}
        />
      )}
    </>
  );
}
const s = StyleSheet.create({
  box: { backgroundColor: "white", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, borderRadius: 20 },
  title: { fontFamily: display, fontSize: 21, color: brand.ink, marginBottom: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minHeight: 62,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderColor: brand.line,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: brand.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 15, fontWeight: "700", color: brand.ink, fontVariant: ["tabular-nums"] },
  note: { fontSize: 13, color: brand.muted },
  link: { fontSize: 15, fontWeight: "700", color: brand.forest, paddingVertical: 8 },
  preview: { fontSize: 14, lineHeight: 20, color: brand.muted, paddingBottom: 14 },
});
