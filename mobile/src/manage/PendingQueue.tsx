import { Avatar } from "../member/Avatar";
import { initials } from "./types";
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
  receipts: Receipt[];
  loans: Loan[];
};
type Actions = { onPay: (member: string, intake: string) => void; onReview: (id: string) => void };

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
        name: r.name, avatar: r.avatar,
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
      name: r.name, avatar: r.avatar,
      receipt: false,
      label: `Préstamo · ${plural(r.months, "mes", "meses")}`,
      amount: r.amount,
      open: () => show([r]),
    })),
  ];
  if (!rows.length) return (
    <View style={s.empty} accessibilityLiveRegion="polite">
      <Ionicons name="checkmark-circle-outline" color={brand.forest} size={24} />
      <View style={s.copy}>
        {!!message && <Text style={s.name}>{message}</Text>}
        <Text style={s.note}>Sin comprobantes ni solicitudes por revisar.</Text>
      </View>
    </View>
  );
  return (
    <View style={s.box}>
      <Text accessibilityRole="header" style={s.title}>Por revisar · {receipts.length + loans.length}</Text>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.link}>{message}</Text>}
      {selected.length > 0 && (
        <ReviewSheet
          items={selected}
          session={session}
          slug={slug}
          onSessionEnd={onSessionEnd}
          onClose={() => show([])}
          onManual={(r) => {
            show([]);
            if ("member" in r) onPay?.(r.member, r.id);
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
        <Tap
          key={row.id}
          accessibilityRole="button"
          accessibilityHint={row.receipt ? "Abrir comprobantes" : "Revisar solicitud de préstamo"}
          style={s.row}
          onPress={row.open}
        >
          <Avatar avatar={row.avatar} initials={initials(row.name)} size={40} />
          <View style={s.copy}>
            <View style={s.heading}>
              <Text style={s.name}>{row.name}</Text>
              {row.amount !== null && <Text style={s.amount}>{money(row.amount)}</Text>}
            </View>
            <Text style={s.note}>{row.label}</Text>
          </View>
          <Ionicons name="chevron-forward" color={brand.muted} size={16} />
        </Tap>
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
  empty: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  copy: { flex: 1, gap: 3 },
  heading: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 8 },
  name: { fontSize: 15, lineHeight: 21, fontWeight: "700", color: brand.ink },
  amount: { fontFamily: display, fontSize: 17, lineHeight: 22, color: brand.forestDeep, fontVariant: ["tabular-nums"] },
  note: { fontSize: 13, lineHeight: 18, color: brand.muted },
  link: { fontSize: 15, fontWeight: "700", color: brand.forest, paddingVertical: 8 },
});
