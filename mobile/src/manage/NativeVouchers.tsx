import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import { GhostButton, FormError, Sheet, TextBox } from "../member/finance/kit";
import { money, shortDay } from "../member/format";
import { Card, Row, s } from "../member/ui";
import { forgetCash } from "../offline/store";
import { Allocation, Photo } from "./MemberHistory";
import { usePaymentDetail } from "./MovementPayment";
import { ReversePayment } from "./ReversePayment";
import { cashMemberRequest } from "./types";
import { matchesVoucher, voucherIndex, type Voucher } from "./vouchers";

type Props = { session: Session; slug: string; end: () => void };
const date = (row: Voucher) => shortDay(row.day) + " " + row.day.slice(0, 4);
const title = (row: Voucher) => row.names.join(" · ") || row.origin || "Pago sin asignar";
const info = (row: Voucher) => [row.bank, row.reference && "Ref. " + row.reference].filter(Boolean).join(" · ");

export function NativeVouchers({ session, slug, end }: Props) {
  const [rows, show] = useState<Voucher[]>();
  const [error, fail] = useState("");
  const [query, search] = useState("");
  const [selected, select] = useState<Voucher>();
  const [attempt, retry] = useState(0);
  const [message, notify] = useState("");
  const refresh = () => {
    fail("");
    show(undefined);
    retry((n) => n + 1);
  };
  useEffect(() => {
    let active = true;
    api<Voucher[]>("manage/groups/" + slug + "/vouchers", session)
      .then((data) => {
        if (active) show(data);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, slug, end, attempt]);
  const index = useMemo(() => rows?.map(voucherIndex), [rows]);
  const results = useMemo(
    () => (query.trim() && index ? rows?.filter((_, i) => matchesVoucher(index[i], query)) : rows),
    [index, query, rows],
  );
  return (
    <View style={st.fill}>
      <View style={st.header}>
        <Text style={typography.heading}>Historial de pagos</Text>
        <TextBox
          accessibilityLabel="Buscar pagos"
          placeholder="Socio, mes, referencia o banco"
          value={query}
          onChangeText={search}
          autoCorrect={false}
        />
        {!!rows && (
          <Text style={typography.caption}>
            {results?.length} de {rows.length} pagos{rows.length >= 300 ? " más recientes" : ""}
          </Text>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={s.label}>
            {message}
          </Text>
        )}
      </View>
      <FlatList
        data={results ?? []}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(row) => row.id}
        contentContainerStyle={st.list}
        onRefresh={refresh}
        refreshing={false}
        ListEmptyComponent={
          error ? (
            <>
              <FormError text={error} />
              <GhostButton label="Reintentar" onPress={refresh} />
            </>
          ) : !rows ? (
            <ActivityIndicator color={brand.forest} />
          ) : (
            <Text style={typography.body}>
              {query.trim() ? "No hay pagos con esos datos." : "Todavía no hay pagos registrados."}
            </Text>
          )
        }
        renderItem={({ item }) => (
          <Tap
            accessibilityRole="button"
            style={st.item}
            onPress={() => {
              notify("");
              select(item);
            }}
          >
            <View style={st.top}>
              <Text style={[typography.label, st.fill]} numberOfLines={2}>
                {title(item)}
              </Text>
              <Text style={st.amount}>{money(item.total)}</Text>
              <Ionicons name="chevron-forward" color={brand.muted} size={16} />
            </View>
            <Text style={typography.caption}>
              {date(item)}
              {info(item) ? " · " + info(item) : ""}
            </Text>
            {!!item.labels.length && (
              <Text numberOfLines={2} style={st.concept}>
                {item.labels.join(" · ")}
              </Text>
            )}
          </Tap>
        )}
      />
      {selected && (
        <VoucherDetail
          key={selected.id}
          row={selected}
          session={session}
          slug={slug}
          end={end}
          close={() => select(undefined)}
          done={() => {
            select(undefined);
            notify("Pago anulado");
            void forgetCash(session.user.id, slug).catch(() => undefined);
            refresh();
          }}
        />
      )}
    </View>
  );
}

function VoucherDetail({
  row,
  session,
  slug,
  end,
  close,
  done,
}: Props & { row: Voucher; close: () => void; done: () => void }) {
  const { data, error } = usePaymentDetail(row.id, row.total, session, slug, end);
  const [reverse, setReverse] = useState(false);
  const member = data?.people.find((p) => p.memberId)?.memberId;
  if (reverse && member)
    return (
      <ReversePayment
        session={session}
        path={cashMemberRequest(slug, member).path + "/history/" + row.id}
        date={date(row)}
        source={info(row) || title(row)}
        onSessionEnd={end}
        onClose={() => setReverse(false)}
        onDone={done}
      />
    );
  return (
    <Sheet visible fullHeight title="Detalle del pago" subtitle={"Recibido el " + date(row)} onClose={close}>
      <Text style={typography.heading}>{money(row.total)}</Text>
      {!!info(row) && (
        <Text selectable style={typography.label}>
          {info(row)}
        </Text>
      )}
      {!!row.origin && <Text style={s.small}>Origen · {row.origin}</Text>}
      {!!row.account && (
        <Text selectable style={s.small}>
          Cuenta de origen · {row.account}
        </Text>
      )}
      {!!row.destination && <Text style={s.small}>Destino · {row.destination}</Text>}
      {error ? (
        <FormError text={error} />
      ) : !data ? (
        <ActivityIndicator color={brand.forest} />
      ) : (
        <>
          {data.people.map((person) => (
            <Card key={person.lines[0].id}>
              <Row>
                <Text style={[s.label, st.fill]}>{person.name}</Text>
                <Text style={s.amount}>{money(person.total)}</Text>
              </Row>
              {person.lines.map((line) => {
                const adjusted = row.adjusted.find((a) => a.id === line.id);
                return (
                  <Allocation
                    key={line.id}
                    line={
                      adjusted ? { ...line, label: "Regularización de capital", period: adjusted.period } : line
                    }
                  />
                );
              })}
            </Card>
          ))}
          {data.unassigned > 0 && <Text style={s.small}>Sin asignar · {money(data.unassigned)}</Text>}
          {data.photoMember && (
            <Photo
              session={session}
              path={cashMemberRequest(slug, data.photoMember).path + "/history/" + row.id}
            />
          )}
          {member && !data.unassigned ? (
            <GhostButton label="Revisar anulación" onPress={() => setReverse(true)} />
          ) : (
            <Text style={s.small}>La anulación requiere un reparto completo y un socio del grupo.</Text>
          )}
        </>
      )}
    </Sheet>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  header: { padding: 16, gap: 10 },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  item: { padding: 15, borderRadius: 18, backgroundColor: brand.surface, gap: 6 },
  top: { flexDirection: "row", gap: 8, alignItems: "center" },
  amount: { fontWeight: "800", fontSize: 18, color: brand.forest, fontVariant: ["tabular-nums"] },
  concept: { fontSize: 14, fontWeight: "600", color: brand.finance },
});
