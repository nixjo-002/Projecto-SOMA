import { EntryForm } from "./CashPanel";
import type { Bill } from "./cash";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { api, type Session } from "../api";
import { brand, typography } from "../brand";
import { Card, Eyebrow, s } from "../member/ui";
import { Field, FormError, PrimaryButton, GhostButton, Sheet, Segmented } from "../member/finance/kit";
import { useMovementDraft } from "../updateAccess";
import { BusinessInput } from "./BusinessInput";
import { Browse, Choice } from "./Browse";
import { money, unitPrice, type Workshop } from "./model";
import { changeLabel } from "./offerHistory";
import { supplyAlerts } from "./insights";
import { pending } from "./supplyOrders";
import { orderDraft, suppliers, supplierAccounts } from "./suppliers";

type Supplier = ReturnType<typeof suppliers>[number];
type Profile = { revision: number; contact: string; phone: string; notes: string };
type Result = {
  totals?: { purchased: number; remaining: number };
  profile: Profile;
  more: boolean;
  history: {
    version: number;
    created: string;
    detail: {
      name: string;
      size: number;
      unit: string;
      packs: number;
      cents: number;
      paid?: number;
      invoice?: string;
      purchased?: string;
      supply?: number;
    };
  }[];
};
type Props = { data: Workshop; session: Session };

function Details({ row, data, session, close }: { row: Supplier; close: () => void } & Props) {
  const [tab, select] = useState<"order" | "history" | "contact">("order");
  const [result, set] = useState<Result>();
  const [draft, edit] = useState<Profile>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [attempt, retry] = useState(0);
  const [notice, notify] = useState("");
  useMovementDraft(!!draft);
  const alerts = useMemo(() => {
    const open = new Set(data.stock.supplies?.filter(pending).map((o) => o.offer));
    return supplyAlerts(data).filter(
      (i) => i.supplier.toLowerCase() === row.name.toLowerCase() && !open.has(i.id),
    );
  }, [data, row]);
  const dates = [...new Set(alerts.map((i) => i.date))];
  const [day, pick] = useState(dates[0]);
  const message = orderDraft(alerts, row.name, day);
  const offer = row.offer;
  useEffect(() => {
    let live = true;
    api<Result>("business/supplier", session, { offer, before: 0 })
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [session, offer, attempt]);
  async function save() {
    if (!draft || !result) return;
    wait(true);
    fail("");
    try {
      const { revision } = await api<{ revision: number }>("business/contact", session, { offer, ...draft });
      set({ ...result, profile: { ...draft, revision } });
      edit(undefined);
      notify("Ficha guardada");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function more() {
    if (!result) return;
    wait(true);
    fail("");
    try {
      const next = await api<Result>("business/supplier", session, {
        offer,
        before: result.history[result.history.length - 1].version,
      });
      set({ ...result, history: [...result.history, ...next.history], more: next.more });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet visible fullHeight title={row.name} busy={busy} onClose={close} pageKey={tab}>
      {!draft && (
        <Segmented
          value={tab}
          options={[
            { value: "order", label: "Pedido" },
            { value: "history", label: "Compras" },
            { value: "contact", label: "Contacto" },
          ]}
          onChange={(v) => {
            if (!busy) {
              select(v);
              notify("");
            }
          }}
        />
      )}
      {tab === "order" && (
        <>
          {message ? (
            <>
              <Eyebrow>Solicitud de abastecimiento</Eyebrow>
              {dates.length > 1 && (
                <Choice
                  items={dates.map((key) => ({ key, label: key.split("-").reverse().join("/") }))}
                  selected={day}
                  onPick={(key) => {
                    pick(key);
                    notify("");
                  }}
                />
              )}
              <Text selectable style={s.text}>
                {message}
              </Text>
              <PrimaryButton
                label="Copiar solicitud"
                onPress={async () => {
                  try {
                    notify(
                      (await Clipboard.setStringAsync(message)) ? "Solicitud copiada" : "No se pudo copiar",
                    );
                  } catch {
                    notify("No se pudo copiar");
                  }
                }}
              />
              <Text style={s.small}>Copiar no envía el pedido ni modifica las existencias.</Text>
            </>
          ) : (
            <Text style={s.text}>
              Sin nuevas solicitudes. Los insumos con una orden abierta se gestionan en Órdenes.
            </Text>
          )}
          <Eyebrow>Últimos precios registrados</Eyebrow>
          <Browse items={row.lines} label={(l) => l.current.name} hint="Buscar insumo">
            {({ current: o, previous }) => (
              <View key={o.id} style={{ gap: 4, borderTopWidth: 1, borderColor: brand.line, paddingTop: 12 }}>
                <Text style={s.label}>
                  {o.name} · {o.size} {o.unit}
                </Text>
                <Text style={s.text}>
                  {money(o.cents)} · {unitPrice(o)}
                </Text>
                {previous[0] && (
                  <Text style={s.small}>
                    {changeLabel(o.cents, previous[0].cents)} desde {money(previous[0].cents)}
                  </Text>
                )}
              </View>
            )}
          </Browse>
        </>
      )}
      {tab !== "order" && !result && !error && <Text style={s.text}>Cargando ficha…</Text>}
      {tab === "history" && result && (
        <>
          {result.totals && (
            <View style={{ gap: 5 }}>
              <Eyebrow>Compras registradas</Eyebrow>
              <Text style={s.title}>{money(result.totals.purchased)}</Text>
              <Text style={s.text}>Pagado · {money(result.totals.purchased - result.totals.remaining)}</Text>
              <Text style={s.label}>Por pagar · {money(result.totals.remaining)}</Text>
            </View>
          )}
          {!result.history.length && <Text style={s.text}>Aún no hay compras registradas.</Text>}
          {result.history.map(({ version, created, detail: i }) => (
            <View
              key={version}
              style={{ gap: 3, borderBottomWidth: 1, borderColor: brand.line, paddingBottom: 12 }}
            >
              <Text style={s.small}>
                {i.invoice ? "Factura " + i.invoice + " · " + i.purchased : created}
              </Text>
              <Text style={s.label}>
                {i.name} · {money(i.cents)}
              </Text>
              <Text style={s.text}>
                {i.packs} × {i.size} {i.unit}
                {i.supply ? " · Orden #" + i.supply : ""}
              </Text>
              <Text style={s.small}>
                {i.paid === 0
                  ? "Recibida a crédito sin abono inicial"
                  : i.paid !== undefined && i.paid < i.cents
                    ? "Pago inicial · " + money(i.paid) + " · Crédito inicial · " + money(i.cents - i.paid)
                    : "Pagada al recibir"}
              </Text>
            </View>
          ))}
          {result.more && <GhostButton label="Compras anteriores" disabled={busy} onPress={more} />}
        </>
      )}
      {tab === "contact" &&
        result &&
        (draft ? (
          <>
            <Field label="Persona de contacto">
              <BusinessInput
                accessibilityLabel="Persona de contacto"
                value={draft.contact}
                maxLength={90}
                onChangeText={(contact) => edit({ ...draft, contact })}
              />
            </Field>
            <Field label="Teléfono">
              <BusinessInput
                accessibilityLabel="Teléfono"
                keyboardType="phone-pad"
                value={draft.phone}
                maxLength={32}
                onChangeText={(phone) => edit({ ...draft, phone })}
              />
            </Field>
            <Field label="Notas">
              <BusinessInput
                accessibilityLabel="Notas"
                placeholder="Entregas, horarios, condiciones"
                multiline
                value={draft.notes}
                maxLength={400}
                onChangeText={(notes) => edit({ ...draft, notes })}
              />
            </Field>
            <PrimaryButton label="Guardar ficha" busy={busy} onPress={save} />
            <GhostButton
              label="Cancelar"
              disabled={busy}
              onPress={() => {
                edit(undefined);
                fail("");
              }}
            />
          </>
        ) : (
          <>
            <Text style={typography.title}>{result.profile.contact || "Sin persona de contacto"}</Text>
            <Text selectable style={s.text}>
              {result.profile.phone || "Sin teléfono"}
            </Text>
            {!!result.profile.notes && <Text style={s.text}>{result.profile.notes}</Text>}
            <GhostButton
              label="Editar contacto"
              onPress={() => {
                edit(result.profile);
                notify("");
              }}
            />
          </>
        ))}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {notice}
        </Text>
      )}
      <FormError text={error} />
      {!!error && !result && (
        <GhostButton
          label="Reintentar"
          onPress={() => {
            fail("");
            retry(attempt + 1);
          }}
        />
      )}
    </Sheet>
  );
}
export function Suppliers({
  data,
  session,
  add,
  orders,
  reload,
}: { reload: () => Promise<void>; orders: () => void; add: () => void } & Props) {
  const rows = useMemo(() => suppliers(data.offers), [data.offers]);
  const accounts = useMemo(() => supplierAccounts(data.cash?.bills ?? []), [data.cash]);
  const deliveries = data.stock.supplies?.filter(pending).length ?? 0;
  const [bill, pay] = useState<Bill>();
  const [selected, open] = useState<Supplier>();
  return (
    <>
      <PrimaryButton
        label={
          deliveries
            ? "Por recibir · " + deliveries + (deliveries === 1 ? " orden" : " órdenes")
            : "Órdenes de compra"
        }
        onPress={orders}
      />
      <Browse
        items={rows}
        hint="Buscar proveedor o insumo"
        label={(r) => r.name + " " + r.lines.map((l) => l.current.name).join(" ")}
      >
        {(r) => {
          const account = accounts.get(r.name.toLowerCase());
          return (
            <Card key={r.offer}>
              <Text style={typography.title}>{r.name}</Text>
              <Text numberOfLines={2} style={s.text}>
                {[...new Set(r.lines.map((l) => l.current.name))].join(" · ")}
              </Text>
              {account && (
                <>
                  <Text style={s.label}>Por pagar · {money(account.remaining)}</Text>
                  <Browse
                    items={account.bills}
                    hint="Buscar cuenta o insumo"
                    label={(b) => b.item + " #" + b.sequence + " #" + b.supply}
                  >
                    {(b) => (
                      <View key={b.sequence} style={{ gap: 4 }}>
                        <Text style={s.text}>
                          {b.invoice ? "Factura " + b.invoice : b.item + " · Orden #" + b.supply} · Cuenta #
                          {b.sequence}
                        </Text>
                        <Text style={s.small}>
                          {b.due < data.cash!.today
                            ? "Venció"
                            : b.due === data.cash!.today
                              ? "Vence hoy"
                              : "Vence"}{" "}
                          · {b.due.split("-").reverse().join("/")}
                        </Text>
                        <PrimaryButton
                          label={
                            account.bills.length === 1
                              ? "Registrar abono"
                              : "Abonar · Saldo " + money(b.remaining)
                          }
                          onPress={() => pay(b)}
                        />
                      </View>
                    )}
                  </Browse>
                </>
              )}
              <GhostButton label="Ver ficha y pedidos" onPress={() => open(r)} />
            </Card>
          );
        }}
      </Browse>
      {!rows.length && (
        <Text style={s.text}>Registra el primer insumo para crear la ficha de su proveedor.</Text>
      )}
      <GhostButton label="Ir a insumos" onPress={add} />
      {bill && data.cash && (
        <EntryForm
          book={data.cash}
          action={{ kind: "payment", bill }}
          close={() => pay(undefined)}
          available={data.cash.balance}
          session={session}
          reload={reload}
        />
      )}
      {selected && <Details row={selected} session={session} data={data} close={() => open(undefined)} />}
    </>
  );
}
