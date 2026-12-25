import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { money, periodName } from "../member/format";
import { Card, Eyebrow, BigMoney, s, Row } from "../member/ui";
import { parseAmount } from "../member/finance/input";
import { Sheet, PrimaryButton, GhostButton } from "../member/finance/kit";
import Tap from "../components/Tap";

type Change = {
  id: string;
  status: string;
  name: string;
  requester: string;
  months: number;
  total: number;
  capital: number;
  interest: number;
  extra: number;
  schedule: { period: string; capital: number; interest: number }[];
};
const title = (v: Change) =>
  v.months
    ? "Ampliar a " + v.months + " cuotas"
    : v.status === "approved"
      ? "Cobro pendiente"
      : "Liquidación anticipada";
export function LoanChanges({
  group,
  session,
  reload,
}: {
  group: string;
  session: Session;
  reload: () => void;
}) {
  const path = "manage/loan-changes/" + group;
  const [items, set] = useState<Change[]>([]);
  const [item, open] = useState<Change>();
  const [received, type] = useState("");
  const [busy, save] = useState(false);
  const [reject, confirmReject] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    api<Change[]>(path, session)
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live)
          fail("No se pudieron consultar las solicitudes de préstamos.");
      });
    return () => {
      live = false;
    };
  }, [path, session]);
  const collecting = item?.status === "approved";
  const cents = Math.round((parseAmount(received) ?? 0) * 100);
  async function submit() {
    if (!item || busy) return;
    save(true);
    try {
      await api(path, session, {
        id: item.id,
        action: reject ? "reject" : collecting ? "collect" : "approve",
        received: collecting && !reject ? cents : undefined,
      });
      open(undefined);
      reload();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Actualiza y revisa el saldo.");
    } finally {
      save(false);
    }
  }
  if (!items.length) return error ? <Text style={s.fine}>{error}</Text> : null;
  return (
    <Card>
      <Eyebrow>Préstamos · {items.length} por atender</Eyebrow>
      {items.map((v) => (
        <Tap
          key={v.id}
          accessibilityRole="button"
          onPress={() => {
            open(v);
            type("");
            confirmReject(false);
            fail("");
          }}
          style={{ paddingVertical: 12 }}
        >
          <Row>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={s.label}>{v.name}</Text>
              <Text style={s.small}>{title(v)}</Text>
            </View>
            <Text style={s.label}>{money(v.total / 100)} ›</Text>
          </Row>
        </Tap>
      ))}
      {item && (
        <Sheet
          visible
          title={reject ? "¿Rechazar solicitud?" : title(item)}
          subtitle={item.name}
          onClose={() => {
            if (!busy) open(undefined);
          }}
        >
          <Text style={s.small}>Solicitó {item.requester}</Text>
          <BigMoney value={item.total / 100} size={36} />
          <Text style={s.text}>
            Capital {money(item.capital / 100)} · Interés{" "}
            {money(item.interest / 100)}
          </Text>
          <View
            style={{
              backgroundColor: brand.goldWash,
              padding: 15,
              borderRadius: 16,
            }}
          >
            <Text style={s.label}>
              {item.months ? "Interés adicional" : "Interés futuro a descontar"}{" "}
              · {money(Math.abs(item.extra) / 100)}
            </Text>
          </View>
          {item.schedule.map((r) => (
            <Row key={r.period}>
              <Text style={s.text}>{periodName(r.period)}</Text>
              <Text style={s.label}>
                {money((r.capital + r.interest) / 100)}
              </Text>
            </Row>
          ))}
          {reject ? (
            <Text style={s.text}>
              Se cerrará la solicitud sin modificar la deuda.
            </Text>
          ) : collecting ? (
            <>
              <Text style={s.text}>
                Confirma solo si ya recibiste el dinero. Se registrará el pago
                en caja y se descontará el interés futuro.
              </Text>
              <TextInput
                placeholder="Monto recibido"
                accessibilityLabel="Monto recibido"
                keyboardType="decimal-pad"
                value={received}
                onChangeText={type}
                style={{
                  padding: 16,
                  borderWidth: 1,
                  borderColor: brand.forest,
                  borderRadius: 16,
                }}
              />
            </>
          ) : (
            <Text style={s.text}>
              {item.months
                ? "Al aprobar se reemplazarán las cuotas pendientes por este calendario."
                : "Al aprobar se autoriza la liquidación. El descuento se aplica al registrar el cobro."}
            </Text>
          )}
          {!!error && <Text style={s.fine}>{error}</Text>}
          <PrimaryButton
            busy={busy}
            disabled={!reject && collecting && cents !== item.total}
            tone={reject ? "danger" : "forest"}
            label={
              reject
                ? "Confirmar rechazo"
                : collecting
                  ? "Registrar cobro y liquidar"
                  : item.months
                    ? "Aprobar y actualizar cuotas"
                    : "Autorizar liquidación"
            }
            onPress={submit}
          />
          <GhostButton
            disabled={busy}
            label={reject ? "Volver" : "Rechazar solicitud"}
            onPress={() => confirmReject(!reject)}
          />
        </Sheet>
      )}
    </Card>
  );
}
