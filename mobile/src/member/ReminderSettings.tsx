import { useEffect, useState } from "react";
import { Linking, Switch, Text } from "react-native";
import { brand } from "../brand";
import { hasReminders, toggleReminders } from "./reminders";
import type { PanelGroup } from "./panelGroups";
import type { Renewal } from "./renewals";
import { Card, Row, s } from "./ui";
import { GhostButton } from "./finance/kit";
export function ReminderSettings({
  user,
  groups,
  offline,
  plans,
}: {
  user: string;
  groups: PanelGroup[];
  offline: boolean;
  plans?: Renewal[];
}) {
  const [enabled, set] = useState<boolean>();
  const [busy, wait] = useState(false);
  const [blocked, block] = useState(false);
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    void hasReminders(user, !!plans)
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [user, plans]);
  async function toggle(on: boolean) {
    if (busy) return;
    wait(true);
    fail(false);
    try {
      const ok = await toggleReminders(user, groups, on, plans);
      block(!ok);
      if (ok) set(on);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <Card>
      <Row>
        <Text style={[s.label, { flex: 1 }]}>
          {plans ? "Avisos de suscripciones" : "Recordatorios del teléfono"}
        </Text>
        <Switch
          accessibilityLabel={plans ? "Avisos de suscripciones" : "Recordatorios de vencimientos"}
          trackColor={{ true: brand.forest }}
          value={!!enabled}
          disabled={busy || enabled === undefined || (offline && !enabled)}
          onValueChange={toggle}
        />
      </Row>
      <Text style={s.small}>
        {plans
          ? "En este teléfono, antes de vencer y el último día de acceso. Sin nombres ni importes."
          : "Recibe un aviso sin saldos el día anterior o el día del vencimiento. Abre SOMA para actualizar las fechas."}
      </Text>
      {offline && <Text style={s.small}>Conéctate para actualizar los vencimientos.</Text>}
      {error && <Text style={s.fine}>No se pudo guardar la preferencia.</Text>}
      {blocked && (
        <GhostButton
          label="Revisar permisos de Android"
          onPress={() => void Linking.openSettings().catch(() => fail(true))}
        />
      )}
    </Card>
  );
}
