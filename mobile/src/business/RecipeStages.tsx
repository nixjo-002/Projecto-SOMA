import { useState } from "react";
import Tap from "../components/Tap";
import { BusinessInput } from "./BusinessInput";
import { Text, View } from "react-native";
import { brand } from "../brand";
import { Chips, Field, GhostButton, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import { stageTotals, type Draft } from "./recipeDraft";
import type { Stage } from "./model";

export function StageList({ stages }: { stages?: Stage[] }) {
  return (
    <>
      {stages?.map((item, i) => (
        <View key={i} style={[s.row, { alignItems: "flex-start" }]}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: item.kind === "active" ? brand.forest : brand.goldWash,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={[s.label, { color: item.kind === "active" ? "white" : brand.ink }]}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={s.label}>
              {item.kind === "active" ? "Trabajo" : "Espera"} · {item.minutes} min
            </Text>
            <Text style={s.text}>{item.instruction}</Text>
          </View>
        </View>
      ))}
    </>
  );
}

type Stages = Draft["stages"];
export function StageEditor({
  draft,
  update,
  confirmRemove,
}: {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  confirmRemove: (index: number, action: () => void) => void;
}) {
  const { stages } = draft;
  const [editing, select] = useState(-1);
  const totals = stageTotals(stages.map((i) => ({ ...i, minutes: Number(i.minutes) || 0 })));
  function change(i: number, patch: Partial<Stages[number]>) {
    update({ stages: stages.map((item, j) => (j === i ? { ...item, ...patch } : item)) });
  }
  function add() {
    const next: Stages = [...stages];
    if (!next.length && (Number(draft.active) > 0 || Number(draft.waiting) > 0)) {
      if (Number(draft.active) > 0) next.push({ kind: "active", minutes: draft.active, instruction: "" });
      if (Number(draft.waiting) > 0) next.push({ kind: "waiting", minutes: draft.waiting, instruction: "" });
    } else next.push({ kind: "active", minutes: "", instruction: "" });
    select(stages.length);
    update({ stages: next });
  }
  return (
    <>
      {!!stages.length && (
        <Text style={s.text}>
          Trabajo · {totals.active} min · Espera · {totals.waiting} min{"\n"}Solo el trabajo suma mano de
          obra.
        </Text>
      )}
      {stages.map((stage, i) =>
        editing !== i ? (
          <Tap
            accessibilityRole="button"
            accessibilityHint="Editar paso"
            onPress={() => select(i)}
            key={i}
            style={{ gap: 4, borderBottomWidth: 1, borderColor: brand.line, paddingVertical: 12 }}
          >
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={[s.label, { flex: 1 }]}>
                Paso {i + 1} · {stage.kind === "active" ? "Trabajo" : "Espera"} · {stage.minutes || "—"} min
              </Text>
              <Text style={s.small}>Editar</Text>
            </View>
            <Text style={s.text} numberOfLines={2}>
              {stage.instruction.trim() || "Falta escribir este paso"}
            </Text>
          </Tap>
        ) : (
          <View key={i} style={{ padding: 14, borderRadius: 16, gap: 10, backgroundColor: brand.paper }}>
            <Text style={s.label}>Paso {i + 1}</Text>
            {i > 0 && (
              <GhostButton
                label={"Subir al paso " + i}
                onPress={() => {
                  const next = [...stages];
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  select(i - 1);
                  update({ stages: next });
                }}
              />
            )}
            <Segmented
              value={stage.kind}
              options={[
                { value: "active", label: "Trabajo" },
                { value: "waiting", label: "Espera" },
              ]}
              onChange={(kind) => change(i, { kind })}
            />
            {!stage.instruction.trim() && (
              <Chips
                items={(stage.kind === "active"
                  ? ["Mezclar", "Amasar", "Dar forma"]
                  : ["Dejar reposar", "Hornear", "Dejar enfriar"]
                ).map((label) => ({ key: label, label }))}
                onPick={(instruction) => change(i, { instruction })}
              />
            )}
            <Field label="¿Qué haces en este paso?">
              <BusinessInput
                accessibilityLabel={"Instrucción de la etapa " + (i + 1)}
                value={stage.instruction}
                multiline
                maxLength={400}
                placeholder={
                  stage.kind === "active" ? "Ej. Mezclar los ingredientes" : "Ej. Enfriar antes de cortar"
                }
                onChangeText={(instruction) => change(i, { instruction })}
              />
            </Field>
            <Field label="Minutos">
              <BusinessInput
                accessibilityLabel={"Minutos de la etapa " + (i + 1)}
                keyboardType="number-pad"
                maxLength={5}
                value={stage.minutes}
                onChangeText={(minutes) => change(i, { minutes })}
              />
            </Field>
            <GhostButton
              label="Listo"
              disabled={
                !stage.instruction.trim() || !/^\d+$/.test(stage.minutes) || Number(stage.minutes) > 10080
              }
              onPress={() => select(-1)}
            />
            <GhostButton
              label="Quitar paso"
              onPress={() =>
                confirmRemove(i, () => {
                  select(-1);
                  update({
                    stages: stages.filter((_, j) => j !== i),
                    ...(stages.length === 1 ? { active: "0", waiting: "0" } : {}),
                  });
                })
              }
            />
          </View>
        ),
      )}
      {stages.length < 30 && (
        <GhostButton
          label={stages.length ? "Añadir paso " + (stages.length + 1) : "Describir paso a paso (opcional)"}
          onPress={add}
        />
      )}
    </>
  );
}
