import { useEffect, useState, useRef } from "react";
import { Text, View, ActivityIndicator } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import { s } from "../member/ui";
import { FormError, GhostButton } from "../member/finance/kit";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
export type Access = { session: Session; end: () => void };
const root = "manage/directory/";
export function useDirectory<T>({ session, end }: Access, action: string) {
  const [data, set] = useState<T>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [finish] = useState(() => end);
  useEffect(() => {
    let live = true;
    if (!action) return;
    api<T>(root + action, session)
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) finish();
        else fail(e.message || "No se pudo consultar.");
      });
    return () => {
      live = false;
    };
  }, [action, session, attempt, finish]);
  function refresh() {
    fail("");
    set(undefined);
    retry((n) => n + 1);
  }
  return {
    data,
    refresh,
    loading: error ? (
      <>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={refresh} />
      </>
    ) : !data && !!action ? (
      <ActivityIndicator color={brand.forest} />
    ) : null,
  };
}
export function useDecision({ session, end }: Access, done: (msg: string, slug?: string) => void) {
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  function decide(title: string, message: string, label: string, action: string, body: object, danger = false) {
    ask({
      title,
      message,
      tone: danger ? "danger" : "forest",
      actions: [
        {
          label,
          tone: danger ? "danger" : "primary",
          onPress: async () => {
            if (lock.current) return;
            lock.current = true;
            wait(true);
            fail("");
            try {
              const r = await api<{ slug?: string; failed?: number }>(root + action, session, body);
              done(
                r.failed
                  ? "No se pudieron activar " + r.failed + " cuentas. Revisa la lista."
                  : "Cambios guardados",
                r.slug,
              );
            } catch (e) {
              if (e instanceof ApiError && e.status === 401) end();
              else fail(e instanceof Error ? e.message : "No se pudo guardar.");
            } finally {
              lock.current = false;
              wait(false);
            }
          },
        },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  return {
    decide,
    busy,
    ask,
    feedback: (
      <>
        {!!error && <FormError text={error} />}
        {busy && <ActivityIndicator />}
        <SomaDialog spec={dialog} onClose={() => ask(null)} />
      </>
    ),
  };
}
export function Option({
  title,
  sub,
  icon,
  onPress,
  checked,
  danger,
}: {
  title: string;
  sub?: string;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
  checked?: boolean;
  danger?: boolean;
}) {
  const color = danger ? brand.danger : brand.forest;
  return (
    <Tap
      accessibilityRole={checked === undefined ? "button" : "checkbox"}
      accessibilityState={{ checked }}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", minHeight: 50, paddingVertical: 9, gap: 12 }}
    >
      {icon && (
        <View style={{ padding: 9, borderRadius: 14, backgroundColor: danger ? "#F9EBE6" : "#EAF2EB" }}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
      )}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[s.label, { color }]}>{title}</Text>
        {!!sub && <Text style={s.small}>{sub}</Text>}
      </View>
      <Ionicons
        name={checked === undefined ? "chevron-forward" : checked ? "checkmark-circle" : "ellipse-outline"}
        color={checked ? brand.forest : brand.muted}
        size={19}
      />
    </Tap>
  );
}
