import { useEffect, useState, useRef } from "react";
import { ActivityIndicator, AppState, Text, View } from "react-native";
import { api, ApiError, type Session } from "../api";
import { brand, display } from "../brand";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, Hero, s } from "../member/ui";
import {
  Sheet,
  Field,
  TextBox,
  DateField,
  PrimaryButton,
  GhostButton,
  FormError,
} from "../member/finance/kit";
import { longDay } from "../member/format";
import { clockReading, clockTarget, type Reading, type ClockConfig } from "./clock";
const route = "manage/clock";
type Props = {
  session: Session;
  visible: boolean;
  close: () => void;
  end: () => void;
  indicate: (active: boolean) => void;
};
const describe = (day: string, time: string) => longDay(day, "0000-01-01") + " · " + time;
function Face({ reading }: { reading: Reading }) {
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const delay = 60000 - ((Date.parse(reading.systemTime) + now - reading.received) % 60000);
    const timer = setTimeout(() => tick(Date.now()), delay + 30);
    return () => clearTimeout(timer);
  }, [reading, now]);
  const { real, system } = clockReading(reading, now);
  return (
    <Hero>
      <Eyebrow light>{reading.isSimulated ? "Simulación activa" : "Hora real · Ecuador"}</Eyebrow>
      <Text
        style={{ fontFamily: display, fontVariant: ["tabular-nums"], fontSize: 46, color: brand.surface }}
      >
        {system.time}
      </Text>
      <Text style={{ color: brand.surface, fontSize: 16 }}>{longDay(system.day, "0000-01-01")}</Text>
      {reading.isSimulated && (
        <Text style={{ color: brand.goldSoft }}>Hora real · {describe(real.day, real.time)}</Text>
      )}
    </Hero>
  );
}
export function NativeClock({ session, visible, close, end, indicate }: Props) {
  const [reading, set] = useState<Reading>();
  const [day, date] = useState("");
  const [time, hour] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [attempt, retry] = useState(0);
  const sequence = useRef(0);
  const lock = useRef(false);
  const [finish] = useState(() => end);
  useEffect(() => {
    let live = true;
    function load() {
      if (lock.current || session.offline) return;
      const revision = ++sequence.current;
      api<ClockConfig>(route, session)
        .then((r) => {
          if (!live || sequence.current !== revision) return;
          const next = { ...r, received: Date.now() };
          fail("");
          set(next);
          indicate(r.isSimulated);
        })
        .catch((e) => {
          if (!live || sequence.current !== revision) return;
          if (e instanceof ApiError && e.status === 401) finish();
          else fail("No se pudo verificar la hora del servidor.");
        });
    }
    load();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") load();
    });
    return () => {
      live = false;
      subscription.remove();
    };
  }, [session, visible, attempt, finish, indicate]);
  async function save(targetDate: string | null) {
    if (!reading || lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    sequence.current++;
    try {
      const r = await api<ClockConfig>(route, session, {
        targetDate,
        expectedOffset: reading.offset,
        expectedSimulated: reading.isSimulated,
      });
      set({ ...r, received: Date.now() });
      indicate(r.isSimulated);
      date("");
      hour("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) finish();
      else
        fail(
          e instanceof ApiError && e.status === 409
            ? "El reloj cambió. Consulta la hora actual antes de continuar."
            : "No se pudo confirmar el cambio. Vuelve a consultar la hora.",
        );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  if (!visible) return null;
  const target = clockTarget(day, time);
  function confirm(value: string | null) {
    const action = value ? "Activar simulación" : "Restaurar hora real";
    ask({
      title: action,
      message:
        (value ? describe(day, time) + " en Ecuador. " : "") +
        "El cambio afecta a todos los grupos que usan este reloj. Los registros guardados conservarán sus fechas.",
      actions: [
        { label: action, onPress: () => void save(value) },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  const current = reading && clockReading(reading, reading.received);
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title="Reloj global"
      subtitle="Ecuador continental · UTC−5"
      onClose={close}
    >
      {session.offline ? (
        <FormError text="Conéctate para consultar el reloj." />
      ) : error ? (
        <>
          <FormError text={error} />
          <GhostButton
            label="Consultar hora"
            onPress={() => {
              fail("");
              set(undefined);
              retry((v) => v + 1);
            }}
          />
        </>
      ) : reading && current ? (
        <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 14 }}>
          <Face key={reading.received} reading={reading} />
          {reading.isSimulated && <PrimaryButton label="Restaurar hora real" onPress={() => confirm(null)} />}
          <Text style={s.text}>
            La hora simulada sigue avanzando. Puede cambiar los atrasos y multas que ves y la fecha de nuevos
            registros. Las operaciones se guardan.
          </Text>
          {!day ? (
            <PrimaryButton
              label={reading.isSimulated ? "Cambiar simulación" : "Elegir fecha y hora"}
              onPress={() => {
                date(clockReading(reading, Date.now()).system.day);
                hour("12:00");
              }}
            />
          ) : (
            <Card>
              <Field label="Fecha simulada">
                <DateField today={current.real.day} value={day} onChange={date} />
              </Field>
              <Field label="Hora en formato de 24 horas" hint="Por ejemplo, 08:30 o 17:45">
                <TextBox
                  value={time}
                  maxLength={5}
                  placeholder="HH:MM"
                  keyboardType="number-pad"
                  onChangeText={(v) => {
                    const digits = v.replace(/\D/g, "").slice(0, 4);
                    hour(digits.length > 2 ? digits.slice(0, 2) + ":" + digits.slice(2) : digits);
                  }}
                />
              </Field>
              <PrimaryButton
                label="Revisar cambio"
                disabled={!target || busy}
                onPress={() => {
                  if (target) confirm(target);
                }}
              />
            </Card>
          )}
          {busy && <ActivityIndicator color={brand.forest} />}
        </View>
      ) : (
        <ActivityIndicator color={brand.forest} />
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
