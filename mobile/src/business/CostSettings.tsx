import { useRef, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { useMovementDraft } from "../updateAccess";
import { s } from "../member/ui";
import { FormError, PrimaryButton, Sheet } from "../member/finance/kit";
import { money } from "./model";
import { CostGuide } from "./CostGuide";
import { defaultEstimate, profileTotals, type CostDefaults, type Estimate } from "./batchCosts";

function summary(value: Estimate) {
  if (!Object.values(value).some((v) => v.trim())) return "Configura tu hora, luz, agua y gas";
  const t = profileTotals(value);
  return [t.hourly ? money(t.hourly) + "/h" : "Hora pendiente", money(t.extras) + " por tanda"].join(" · ");
}

export function CostShortcut({ defaults, open }: { defaults?: CostDefaults; open: () => void }) {
  return (
    <Tap
      accessibilityRole="button"
      style={[s.row, { backgroundColor: brand.surface, padding: 16, borderRadius: 18 }]}
      onPress={open}
    >
      <Ionicons name="options-outline" size={24} color={brand.forest} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.label}>Mis costos habituales</Text>
        <Text style={s.small}>{summary(defaultEstimate(defaults))}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={brand.forest} />
    </Tap>
  );
}

export function CostSettings({
  session,
  defaults,
  close,
  saved,
}: {
  session: Session;
  defaults?: CostDefaults;
  close: () => void;
  saved: (settings: CostDefaults) => void;
}) {
  useMovementDraft(true);
  const [initial] = useState(() => defaultEstimate(defaults));
  const [revision] = useState(defaults?.revision ?? 0);
  const [value, set] = useState(initial);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const [error, fail] = useState("");
  const changed = JSON.stringify(value) !== JSON.stringify(initial);
  function exit() {
    if (!changed) return close();
    ask({
      title: "¿Descartar los cambios?",
      message: "Se conservarán los costos que tenías guardados.",
      actions: [
        { label: "Seguir editando", tone: "cancel" },
        { label: "Descartar", tone: "danger", onPress: close },
      ],
    });
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const result = await api<CostDefaults>("business/cost-defaults", session, { revision, values: value });
      saved(result);
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudieron guardar los costos.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function review() {
    try {
      const clearing = !Object.values(value).some((v) => v.trim());
      const label = clearing ? "Borrar costos habituales" : "Guardar costos";
      const result = summary(value);
      ask({
        title: label,
        message:
          "Las recetas nuevas partirán de estos valores. Tus recetas y cotizaciones anteriores conservarán sus costos.",
        details: [
          {
            label: "Antes",
            value: defaults && Object.keys(defaults.values).length ? summary(initial) : "Sin configurar",
          },
          { label: "Ahora", value: clearing ? "Sin configurar" : result, highlight: true },
        ],
        actions: [
          { label: "Volver", tone: "cancel" },
          { label, onPress: save },
        ],
      });
    } catch (e) {
      fail(e instanceof Error ? e.message : "Revisa los importes.");
    }
  }
  return (
    <Sheet
      visible
      fullHeight
      title="Mis costos habituales"
      subtitle="Para las próximas recetas de este negocio"
      onClose={exit}
      busy={busy}
    >
      <Text style={s.text}>
        Guarda lo que conozcas. Puedes completar lo demás después y adaptar cada receta sin cambiar esta
        configuración.
      </Text>
      <CostGuide
        profile
        active={60}
        portions={1}
        value={value}
        change={(next) => {
          set(next);
          fail("");
        }}
      />
      {!!error && <FormError text={error} />}
      <PrimaryButton label="Revisar cambios" disabled={!changed} busy={busy} onPress={review} />
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
