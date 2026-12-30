import { enabled as enabledTopics } from "./localNotices";
import { configureBackground, optedIn } from "./backgroundNotices";
import { useEffect, useState } from "react";
import { AppState, Linking, Platform, Switch, Text } from "react-native";
import * as Notifications from "expo-notifications";
import { brand } from "../brand";
import { readPreference, writeText } from "../offline/files";
import { Card, Row, s } from "./ui";
import { Chips, GhostButton } from "./finance/kit";
import { schedules, silent } from "./noticeHistory";

function AndroidPermission() {
  const [blocked, set] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    let live = true;
    const check = () =>
      void Notifications.getPermissionsAsync()
        .then((p) => {
          if (live) set(!p.granted);
        })
        .catch(() => {});
    check();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      live = false;
      listener.remove();
    };
  }, []);
  if (!blocked) return null;
  return (
    <Card>
      <Text style={s.label}>Android tiene los avisos bloqueados</Text>
      <GhostButton
        label="Abrir ajustes de Android"
        onPress={() => void Linking.openSettings().catch(() => {})}
      />
    </Card>
  );
}

export function QuietHours({ user }: { user: string }) {
  const [value, change] = useState(() => readPreference(user, "quiet-hours") ?? "off");
  const [error, fail] = useState(false);
  return (
    <>
      <AndroidPermission />
      <Card>
        <Text style={s.label}>Silencio nocturno</Text>
        <Chips
          items={schedules}
          selected={value}
          onPick={(next) => {
            void writeText(user, "quiet-hours", next)
              .then(() => {
                change(next);
                fail(false);
              })
              .catch(() => fail(true));
          }}
        />
        <Text style={s.small}>
          Según la hora del teléfono. Los avisos locales se quedan en la bandeja durante ese horario.
        </Text>
        {error && <Text style={s.fine}>No se pudo guardar el horario.</Text>}
      </Card>
    </>
  );
}
export function isQuiet(user: string) {
  return silent(readPreference(user, "quiet-hours"), new Date());
}

export function ModuleSwitches({
  user,
  scope,
  area,
  rows,
  changed,
}: {
  user: string;
  scope: string;
  area: "business" | "finance";
  rows: { key: string; title: string }[];
  changed?: (enabled: string[]) => void;
}) {
  const key = "alerts-" + scope + "-enabled";
  const [enabled, set] = useState(() => enabledTopics(user, scope));
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function toggle(topic: string, on: boolean) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      if (on) {
        await Notifications.setNotificationChannelAsync(area, {
          name: area === "business" ? "Mi negocio" : "Finanzas personales",
          importance: Notifications.AndroidImportance.DEFAULT,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        });
        if (!(await Notifications.requestPermissionsAsync()).granted) {
          fail("Permite las notificaciones de SOMA en Android.");
          return;
        }
      }
      const next = on ? [...enabled, topic] : enabled.filter((id) => id !== topic);
      await writeText(user, key, JSON.stringify(next));
      set(next);
      changed?.(next);
    } catch {
      fail("No se pudo guardar la preferencia.");
    } finally {
      wait(false);
    }
  }
  return (
    <Card>
      {rows.map((row) => (
        <Row key={row.key}>
          <Text style={[s.label, { flex: 1 }]}>{row.title}</Text>
          <Switch
            accessibilityLabel={row.title}
            trackColor={{ true: brand.forest }}
            disabled={busy}
            value={enabled.includes(row.key)}
            onValueChange={(v) => void toggle(row.key, v)}
          />
        </Row>
      ))}
      {!!error && <Text style={s.fine}>{error}</Text>}
    </Card>
  );
}

export function BackgroundSwitch({ user }: { user: string }) {
  const [on, set] = useState(() => optedIn(user));
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function toggle(value: boolean) {
    wait(true);
    fail("");
    try {
      await configureBackground(user, value);
      set(value);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "";
      fail(/^(Android ha|Permite las)/.test(message) ? message : "No se pudo guardar. Vuelve a intentarlo.");
    } finally {
      wait(false);
    }
  }
  return (
    <Card>
      <Row>
        <Text style={[s.label, { flex: 1 }]}>Con SOMA cerrada</Text>
        <Switch
          accessibilityLabel="Con SOMA cerrada"
          value={on}
          disabled={busy}
          trackColor={{ true: brand.forest }}
          onValueChange={toggle}
        />
      </Row>
      <Text style={s.small}>
        Android revisa las novedades periódicamente cuando hay conexión. Los avisos pueden tardar en llegar.
      </Text>
      {!!error && <Text style={s.fine}>{error}</Text>}
    </Card>
  );
}
