import { AdminPanel, AdminLoading, ReceiptSummary } from "./AdminSummary";
import { forgetCash } from "../offline/store";
import { OfflineBanner } from "../member/parts";
import { receiptImage } from "./receiptImage";
import { ManualPayment } from "./ManualPayment";
import React, { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type Session } from "../api";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import { SomaMascot } from "../components/SomaMascot";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { longDay, money } from "../member/format";
import { Empty, s as ui } from "../member/ui";
import { useCopy } from "./useCopy";
import { DISMISS_REASONS, filterReceipts, nextPending, pendingLists, type PendingFilter, receiptsRequest, type MobileReceipt, type ReceiptsView } from "./receipts";

// Comprobantes de WhatsApp nativos (docs/app-nativa.md → «Comprobantes nativos»): lo que falta
// resolver primero, con su foto, y las tres decisiones del administrador: registrar el pago,
// reintentar la lectura o descartarlo. El servidor dice
// qué se puede hacer con cada uno (lib/mobileReceiptsView.ts); la app no decide nada.
type Props = { session: Session; onPay: (groupSlug: string, memberId: string, intake: string) => void; onSessionEnd: () => void; refreshKey: number };

const TONE: Record<MobileReceipt["outcome"]["tone"], { color: string; wash: string }> = {
  green: { color: "#2E7D4F", wash: "#E6F2EA" },
  blue: { color: "#2F5FA8", wash: "#E7EEF8" },
  amber: { color: "#8A6512", wash: brand.goldWash },
  rose: { color: "#C2412D", wash: "#FBE9E5" },
  slate: { color: "#5B6560", wash: "#EFEDE5" },
};

const received = (iso: string) =>
  new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default function NativeReceipts({ session, onPay, onSessionEnd, refreshKey }: Props) {
  const [payment, pay] = useState<MobileReceipt | null>(null);
  const [query, search] = useState("");
  const [filter, setFilter] = useState<PendingFilter>("all");
  const list = useRef<FlatList<MobileReceipt>>(null);
  const resetScroll = () => list.current?.scrollToOffset({ offset: 0, animated: false });
  const updateQuery = (value: string) => {
    search(value);
    resetScroll();
  };
  const [result, report] = useState<{ id: string; previous: string[]; title: string; retry: boolean } | null>(null);
  const [bump, setBump] = useState(0);
  const { data, savedAt, verified, error, refreshing, refresh } = useCopy<ReceiptsView>(session, receiptsRequest, refreshKey + bump, onSessionEnd);
  const [tab, setTab] = useState<"open" | "recent">("open");
  const [open, setOpen] = useState<MobileReceipt | null>(null);
  if (!data)
    return (
      <View style={st.center}>
        {error ? (
          <>
            <Text style={[ui.text, { textAlign: "center" }]}>{error}</Text>
            <Tap accessibilityRole="button" onPress={refresh} style={st.primary}>
              <Text style={st.primaryText}>Reintentar</Text>
            </Tap>
          </>
        ) : (
          <AdminLoading receipts />
        )}
      </View>
    );
  const pending = pendingLists(filterReceipts(data.open, query));
  const recent = filterReceipts(data.recent, query);
  const rows = tab === "open" ? pending[filter] : recent;
  const filtered = tab === "open" && filter !== "all";
  const next = result && verified && tab === "open" ? nextPending(rows, result.previous, result.id) : null;
  const processed = result?.retry && verified
    ? [...data.open, ...data.recent].find(row => row.id === result.id) : undefined;
  const finish = (id: string, title: string, retry = false) => {
    setOpen(null);
    pay(null);
    report({ id, title, retry, previous: rows.map(row => row.id) });
    setBump(b => b + 1);
  };
  return (
    <>
      <AdminPanel>
        {result && <View style={st.result}>
          <Text accessibilityLiveRegion="polite" style={st.name}>{processed
            ? [processed.outcome.label, processed.member?.name, processed.transactionId].filter(Boolean).join(" · ")
            : result.title}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {processed?.open && <Tap accessibilityRole="button" style={st.secondary} onPress={() => { setOpen(processed); report(null); }}>
              <Text style={st.secondaryText}>Revisar de nuevo</Text>
            </Tap>}
            {next && !processed?.open && <Tap accessibilityRole="button" style={st.secondary} onPress={() => { setOpen(next); report(null); }}>
              <Text style={st.secondaryText}>Siguiente pendiente</Text>
            </Tap>}
            <Tap accessibilityRole="button" style={st.iconButton} accessibilityLabel="Cerrar resultado" onPress={() => report(null)}>
              <Ionicons name="close" size={22} color={brand.ink} />
            </Tap>
          </View>
        </View>}
        <View style={st.search}>
          <Ionicons name="search" size={19} color={brand.muted} />
          <TextInput style={{ flex: 1, minHeight: 48, color: brand.ink, fontSize: 16 }}
            accessibilityLabel="Buscar por socio, grupo, banco, monto, referencia o mensaje"
            placeholder="Socio, monto, referencia o mensaje" placeholderTextColor={brand.muted}
            autoCorrect={false} returnKeyType="search" value={query} onChangeText={updateQuery} />
          {!!query && <Tap accessibilityRole="button" accessibilityLabel="Borrar búsqueda" style={st.iconButton} onPress={() => updateQuery("")}>
            <Ionicons name="close-circle" size={20} color={brand.muted} />
          </Tap>}
        </View>
        <FlatList
          ref={list}
          style={st.screen}
          contentContainerStyle={st.content}
          data={rows}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          keyExtractor={(r) => r.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[brand.forest]} />}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListHeaderComponent={
            <View style={{ gap: 14, marginBottom: 12 }}>
              <OfflineBanner savedAt={savedAt} manual />
              {error ? <Text style={st.error}>{error}</Text> : null}
              {!query.trim() && !filtered && tab === "open" && <ReceiptSummary counts={data.counts} verified={verified} />}
              <View style={st.segment} accessibilityRole="tablist">
                {(
                  [
                    ["open", `Por resolver · ${pending.all.length}`],
                    ["recent", `Resueltos · ${recent.length}`],
                  ] as const
                ).map(([key, label]) => (
                  <Tap key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => { setTab(key); resetScroll(); }} style={[st.segmentItem, tab === key && st.segmentOn]}>
                    <Text style={[st.segmentText, tab === key && { color: brand.ink }]}>{label}</Text>
                  </Tap>
                ))}
              </View>
              {tab === "open" && (pending.all.length > 0 || filtered) && (
                <View style={st.filters}>
                  {([["all", "Todos"], ["assign", "Asignar"], ["review", "Revisar"]] as const).map(([id, title]) => (
                    <Tap key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }}
                      style={[st.filter, filter === id && st.chosen]}
                      onPress={() => { setFilter(id); resetScroll(); }}>
                      <Text style={[st.filterText, filter === id && { color: "white" }]}>
                        {title}{id === "all" ? "" : " · " + pending[id].length}
                      </Text>
                    </Tap>
                  ))}
                </View>
              )}
              {tab === "recent" && <Text style={st.detail}>Se muestran hasta 25 comprobantes resueltos recientes.</Text>}
            </View>
          }
          ListEmptyComponent={
            filtered || query.trim() ? (
              <View style={{ gap: 12 }}>
                <Empty title="Sin coincidencias" text="Prueba otro filtro, referencia o apellido." />
                <Tap accessibilityRole="button" style={st.primary} onPress={() => { setFilter("all"); updateQuery(""); }}>
                  <Text style={st.primaryText}>Limpiar filtros</Text>
                </Tap>
              </View>
            ) : tab === "open" ? null : <Empty title="Aún no hay comprobantes resueltos" />
          }
          renderItem={({ item }) => <ReceiptRow receipt={item} session={session} onPress={() => { report(null); setOpen(item); }} />}
        />
      </AdminPanel>
      {payment?.group?.slug && payment.member && (
        <ManualPayment key={payment.id} session={session} slug={payment.group.slug} member={payment.member.id}
          initial={payment.id} context={payment} onSessionEnd={onSessionEnd}
          onAdvanced={() => { pay(null); onPay(payment.group!.slug!, payment.member!.id, payment.id); }}
          onClose={() => { pay(null); setOpen(payment); }}
          onDone={(id, total) => {
            void forgetCash(session.user.id, payment.group!.slug!).catch(() => undefined);
            finish(id ?? payment.id, id === payment.id
              ? ["Pago registrado", total ? money(total / 100) : "", payment.member?.name, payment.transactionId].filter(Boolean).join(" · ")
              : "Se comprobó un pago anterior. Revisa el comprobante actual.");
          }} />
      )}
      <ReceiptSheet
        key={open?.id ?? "closed"}
        session={session}
        verified={verified}
        savedAt={savedAt}
        receipt={open ? [...data.open, ...data.recent].find(item => item.id === open.id) ?? null : null}
        onClose={() => setOpen(null)}
        onDone={(action) => {
          if (!open) return;
          if (action === "retry" && open.group?.slug) void forgetCash(session.user.id, open.group.slug).catch(() => undefined);
          finish(open.id, action === "retry" ? "Reprocesamiento solicitado. Comprueba el estado actualizado." :
            action === "mistake" ? "Retirado sin aviso" : "Comprobante descartado", action === "retry");
        }}
        onPay={(receipt) => { setOpen(null); pay(receipt); }}
      />
    </>
  );
}

function Thumb({ receipt, session, size }: { receipt: MobileReceipt; session: Session; size: number }) {
  const [failed, setFailed] = useState(false);
  if (!receipt.hasImage || failed)
    return (
      <View style={[st.thumb, { width: size, height: size }]}>
        <Ionicons name="receipt-outline" size={size * 0.42} color={brand.muted} />
      </View>
    );
  return (
    <Image
      source={receiptImage(session, `manage/receipts/${receipt.id}/image`)}
      style={[st.thumb, { width: size, height: size }]}
      onError={() => setFailed(true)}
      accessibilityLabel="Foto del comprobante"
    />
  );
}

function Pill({ receipt }: { receipt: MobileReceipt }) {
  const tone = TONE[receipt.outcome.tone];
  return (
    <View style={[st.pill, { backgroundColor: tone.wash }]}>
      <Text style={[st.pillText, { color: tone.color }]}>{receipt.outcome.label}</Text>
    </View>
  );
}

function ReceiptRow({ receipt, session, onPress }: { receipt: MobileReceipt; session: Session; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={st.row}>
      <Thumb receipt={receipt} session={session} size={58} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Pill receipt={receipt} />
          <Text style={st.when}>{received(receipt.receivedAt)}</Text>
        </View>
        {receipt.open && receipt.amount === null && <Text style={st.attention}>Monto sin leer</Text>}
        {receipt.open && !!receipt.caption && <Text numberOfLines={2} style={st.detail}>{receipt.caption}</Text>}
        {!!receipt.transactionId && <Text numberOfLines={1} ellipsizeMode="middle" style={st.detail}>Ref. {receipt.transactionId}</Text>}
        <Text style={st.name}>{receipt.member?.name ?? (receipt.phoneEnd ? `Número que termina en ${receipt.phoneEnd}` : "Remitente sin identificar")}</Text>
        <Text style={st.detail} numberOfLines={1}>
          {[receipt.group?.name, receipt.bank].filter(Boolean).join(" · ") || receipt.cause}
        </Text>
      </View>
      <Text style={st.amount}>{receipt.amount === null ? "—" : money(receipt.amount)}</Text>
    </Tap>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View style={st.fact}>
      <Text style={st.factLabel}>{label}</Text>
      <Text style={st.factValue} selectable>
        {value}
      </Text>
    </View>
  );
}

function ReceiptSheet({
  verified, savedAt,
  session,
  receipt,
  onClose,
  onDone,
  onPay,
}: {
  session: Session;
  verified: boolean;
  savedAt: number | null;
  receipt: MobileReceipt | null;
  onClose: () => void;
  onDone: (action: string) => void;
  onPay: (receipt: MobileReceipt) => void;
}) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dialog, setDialog] = useState<SomaDialogSpec | null>(null);
  const [picture, reloadPicture] = useState(0);
  const [zoom, setZoom] = useState(false);
  const locked = useRef(false);
  async function act(path: string, body?: unknown) {
    if (!receipt || !verified || locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      await api(`manage/receipts/${receipt.id}/${path}`, session, body ?? {});
      onDone(path);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "No se pudo completar.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const identify = [receipt?.member?.name, receipt?.group?.name,
    receipt?.amount != null ? money(receipt.amount) : "", receipt?.transactionId].filter(Boolean).join(" · ");
  const askRetry = () => setDialog({
    title: "¿Reprocesar comprobante?",
    message: [identify, "Si los datos coinciden, SOMA puede registrar el pago automáticamente y avisar al socio."].filter(Boolean).join("\n"),
    actions: [{ label: "Reprocesar comprobante", onPress: () => void act("retry") }, { label: "Cancelar", tone: "cancel" }],
  });
  const askDismiss = () =>
    setDialog({
      title: "Descartar comprobante",
      message: "Elige el motivo del descarte o retira una detección errónea sin aviso.",
      icon: "trash-outline",
      tone: "danger",
      actions: [
        { label: "No es un comprobante · Sin aviso", onPress: () => setDialog({
          title: "¿Retirar sin notificar?",
          message: "Se quitará de pendientes sin registrar pagos ni avisar al socio. Quedará constancia interna.",
          icon: "trash-outline", tone: "danger",
          actions: [{ label: "Retirar sin notificar", tone: "danger", onPress: () => void act("mistake") }, { label: "Cancelar", tone: "cancel" }],
        }) },
        ...DISMISS_REASONS.map((reason) => ({ label: reason, tone: "danger" as const, onPress: () => setDialog({
          title: "¿Descartar comprobante?",
          message: [identify, "SOMA solo avisará por WhatsApp si antes prometió una respuesta.", "Motivo: " + reason].filter(Boolean).join("\n"),
          tone: "danger",
          actions: [{ label: "Confirmar descarte", tone: "danger", onPress: () => void act("dismiss", { reason }) }, { label: "Cancelar", tone: "cancel" }],
        }) })),
        { label: "Cancelar", tone: "cancel" as const },
      ],
    });
  return (
    <Modal visible={!!receipt} animationType="slide" onRequestClose={() => { if (!busy) onClose(); }} statusBarTranslucent>
      <View style={st.sheet}>
        <View style={[st.sheetTop, { paddingTop: 6 + insets.top }]}>
          <Tap accessibilityRole="button" accessibilityLabel="Volver a los comprobantes" disabled={busy} onPress={onClose} style={st.iconButton} hitSlop={6}>
            <Ionicons name="arrow-back" size={24} color={brand.forest} />
          </Tap>
          <Text style={st.sheetTitle}>Comprobante</Text>
          {receipt ? <Pill receipt={receipt} /> : null}
        </View>
        {receipt ? (
          <>
            <ScrollView contentContainerStyle={[st.content, { paddingBottom: 24 }]}>
              <Tap accessibilityRole="button" accessibilityLabel="Ver la foto completa" onPress={() => receipt.hasImage && setZoom(true)} style={st.photo}>
                <ReceiptImage key={picture} receipt={receipt} session={session} />
              </Tap>
              {receipt.hasImage && <Tap accessibilityRole="button" style={st.secondary} onPress={() => reloadPicture(n => n + 1)}>
                <Text style={st.secondaryText}>Recargar solo la foto</Text>
              </Tap>}
              <View style={st.card}>
                <View style={ui.row}>
                  <Text style={[st.bigAmount, {flex:1}]}>{receipt.amount === null ? "Monto no leído" : money(receipt.amount)}</Text>
                  {receipt.open && verified && <SomaMascot pose="review" size={56} />}
                </View>
                <Fact label="Socio" value={receipt.member?.name ?? null} />
                <Fact label="Grupo" value={receipt.group?.name ?? null} />
                <Fact label="Banco" value={receipt.bank} />
                <Fact label="Fecha del pago" value={receipt.paidDay ? longDay(receipt.paidDay) : null} />
                <Fact label="N.º de transacción" value={receipt.transactionId} />
                <Fact label="Llegó" value={received(receipt.receivedAt)} />
                <Fact label="Desde" value={receipt.phoneEnd ? `Número que termina en ${receipt.phoneEnd}` : null} />
                <Fact label="Mensaje" value={receipt.caption} />
              </View>
              <View style={st.card}>
                <Text style={ui.eyebrow}>{receipt.cause}</Text>
                {receipt.summary ? <Text style={ui.label}>{receipt.summary}</Text> : null}
                {receipt.action ? <Text style={ui.text}>{receipt.action}</Text> : null}
              </View>
              <OfflineBanner savedAt={savedAt} manual />
              {message ? <Text style={st.error}>{message}</Text> : null}
            </ScrollView>
            {verified && (receipt.canPay || receipt.canRetry || receipt.canDismiss) ? (
              <View style={[st.footer, { paddingBottom: 12 + insets.bottom }]}>
                {receipt.canPay && receipt.group?.slug && receipt.member ? (
                  <Tap
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => onPay(receipt)}
                    style={st.primary}
                  >
                    <Ionicons name="cash-outline" size={20} color="#FFFFFF" />
                    <Text style={st.primaryText}>Registrar pago</Text>
                  </Tap>
                ) : null}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {receipt.canRetry ? (
                    <Tap accessibilityRole="button" disabled={busy} onPress={askRetry} style={st.secondary}>
                      <Ionicons name="refresh" size={18} color={brand.forest} />
                      <Text style={st.secondaryText}>Reprocesar</Text>
                    </Tap>
                  ) : null}
                  {receipt.canDismiss ? (
                    <Tap accessibilityRole="button" disabled={busy} onPress={askDismiss} style={st.secondary}>
                      <Ionicons name="trash-outline" size={18} color="#B4321F" />
                      <Text style={[st.secondaryText, { color: "#B4321F" }]}>Descartar</Text>
                    </Tap>
                  ) : null}
                </View>
                {busy ? <ActivityIndicator color={brand.forest} /> : null}
              </View>
            ) : null}
            <Modal visible={zoom} transparent animationType="fade" onRequestClose={() => setZoom(false)} statusBarTranslucent>
              <Tap accessibilityRole="button" accessibilityLabel="Cerrar la foto" onPress={() => setZoom(false)} style={st.zoom}>
                <ReceiptImage receipt={receipt} session={session} contain />
              </Tap>
            </Modal>
          </>
        ) : null}
        <SomaDialog spec={dialog} onClose={() => setDialog(null)} />
      </View>
    </Modal>
  );
}

function ReceiptImage({ receipt, session, contain }: { receipt: MobileReceipt; session: Session; contain?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!receipt.hasImage || failed)
    return (
      <View style={st.noPhoto}>
        <Ionicons name="image-outline" size={36} color={brand.muted} />
        <Text style={ui.small}>{receipt.hasImage ? "No se pudo abrir la foto." : "Este comprobante no trae foto."}</Text>
      </View>
    );
  return (
    <Image
      source={receiptImage(session, `manage/receipts/${receipt.id}/image`)}
      style={contain ? { width: "100%", height: "100%" } : { width: "100%", height: 320 }}
      resizeMode="contain"
      onError={() => setFailed(true)}
      accessibilityLabel="Foto del comprobante"
    />
  );
}

const st = StyleSheet.create({
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filter: { flexGrow: 1, minHeight: 44, paddingHorizontal: 10, justifyContent: "center", alignItems: "center", borderRadius: 14, backgroundColor: "white" },
  filterText: { color: brand.forest, fontSize: 14, fontWeight: "700" },
  chosen: { backgroundColor: brand.forest },
  attention: { color: "#9B3E20", fontSize: 13, fontWeight: "700" },
  search: { flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginTop: 8, backgroundColor: "white", borderRadius: 16, paddingHorizontal: 12, gap: 8 },
  result: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: "#E6F2EA", gap: 6 },
  screen: { flex: 1, backgroundColor: brand.paper },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24, backgroundColor: brand.paper },
  error: { color: "#B42318", fontSize: 14, fontWeight: "600" },
  segment: { flexDirection: "row", backgroundColor: "#ECE9DF", borderRadius: 16, padding: 4 },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: "#FFFFFF" },
  segmentText: { fontSize: 15, fontWeight: "800", color: brand.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 20, padding: 12, minHeight: 82 },
  thumb: { borderRadius: 14, backgroundColor: "#EFEDE5", alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontSize: 12, fontWeight: "800" },
  when: { fontSize: 12, color: brand.muted },
  name: { fontSize: 16, fontWeight: "700", color: brand.ink },
  detail: { fontSize: 13, color: brand.muted },
  amount: { fontFamily: display, fontSize: 18, color: brand.ink },
  sheet: { flex: 1, backgroundColor: brand.paper },
  sheetTop: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFFFFF", paddingHorizontal: 8, paddingBottom: 6, borderBottomWidth: 1, borderColor: brand.line },
  sheetTitle: { flex: 1, fontFamily: display, fontSize: 19, color: brand.ink },
  iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  photo: { backgroundColor: "#FFFFFF", borderRadius: 22, overflow: "hidden" },
  noPhoto: { height: 160, alignItems: "center", justifyContent: "center", gap: 8 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 22, padding: 18, gap: 8 },
  bigAmount: { fontFamily: display, fontSize: 34, color: brand.ink },
  fact: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 2 },
  factLabel: { fontSize: 14, color: brand.muted },
  factValue: { fontSize: 15, color: brand.ink, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 10, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderColor: brand.line },
  primary: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: brand.forest, borderRadius: 16, minHeight: 54, paddingHorizontal: 22 },
  primaryText: { color: "#FFFFFF", fontWeight: "800", fontSize: 17 },
  secondary: { flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 14, minHeight: 48, borderWidth: 1, borderColor: brand.line, backgroundColor: "#FFFFFF" },
  secondaryText: { color: brand.forest, fontWeight: "800", fontSize: 15 },
  zoom: { flex: 1, backgroundColor: "#000000", padding: 8 },
});
