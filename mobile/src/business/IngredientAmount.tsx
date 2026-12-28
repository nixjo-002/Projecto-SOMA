import { Text, type TextInput } from "react-native";
import { Chips, Field, GhostButton, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import { BusinessInput } from "./BusinessInput";
import { FieldIssue } from "./editorFields";
import { money, type Offer } from "./model";
import { stockAmount } from "./purchaseReview";
import { draftCost } from "./recipeDraft";
import { amountChoices, measureIngredient, switchMeasure, type Measurement } from "./recipeMeasure";

type Props = {
  offer: Offer;
  previous: number[];
  line: Measurement;
  change: (v: Partial<Measurement>) => void;
  issue?: FieldIssue;
  report: (issue: FieldIssue) => void;
  controls: (key: string) => { ref: (node: TextInput | null) => void; invalid: boolean };
};

export function IngredientAmount({ offer, line, change, issue, report, controls, previous }: Props) {
  const largeUnit = offer.unit === "g" ? "kg" : "L";
  const unit = line.large ? largeUnit : offer.unit === "u" ? "unidades" : offer.unit;
  const measured = line.before !== undefined;
  const keyboardType = line.large ? "decimal-pad" : "number-pad";
  let preview: ReturnType<typeof measureIngredient> | undefined;
  try {
    preview = measureIngredient(offer.id, offer.unit, line);
  } catch {
    // A partially entered amount is validated on confirmation.
  }
  const cost =
    preview && draftCost([preview.entry], new Map([[offer.id, offer]]), { active: 0, hourly: 0, extras: 0 });
  const warning = (key: string) => (issue?.key === key ? issue.message : undefined);
  return (
    <>
      {offer.unit !== "u" && (
        <Segmented
          adaptive
          value={line.large ? "large" : "base"}
          options={[
            { value: "base", label: offer.unit === "g" ? "Gramos" : "Mililitros" },
            { value: "large", label: largeUnit === "kg" ? "Kilos" : "Litros" },
          ]}
          onChange={(mode) => {
            try {
              change(switchMeasure(line, mode === "large"));
            } catch (e) {
              if (e instanceof FieldIssue) report(e);
              else throw e;
            }
          }}
        />
      )}
      {measured && (
        <Field
          label={"¿Cuánto tenías antes de preparar? (" + unit + ")"}
          hint="Incluye la parte que descartas."
          error={warning("before")}
        >
          <BusinessInput
            {...controls("before")}
            accessibilityLabel={"Cantidad inicial en " + unit}
            keyboardType={keyboardType}
            value={line.before}
            onChangeText={(before) => change({ before })}
          />
        </Field>
      )}
      <Field
        label={
          (measured || line.manual || line.waste !== "0"
            ? "¿Cuánto aprovechas?"
            : "¿Cuánto usas en una tanda?") +
          " (" +
          unit +
          ")"
        }
        error={warning("quantity")}
      >
        <BusinessInput
          {...controls("quantity")}
          accessibilityLabel={"Cantidad necesaria en " + unit}
          keyboardType={keyboardType}
          value={line.quantity}
          onChangeText={(quantity) => change({ quantity })}
        />
      </Field>
      {!measured && !line.manual && line.waste === "0" && (
        <Chips
          items={amountChoices(offer.unit, offer.size, !!line.large, previous)}
          selected={line.quantity.replace(".", ",")}
          onPick={(quantity) => change({ quantity })}
        />
      )}
      {measured ? (
        <>
          <GhostButton
            label="Ya sé el porcentaje de pérdida"
            onPress={() =>
              change({
                before: undefined,
                manual: true,
                waste: preview ? String(preview.entry.waste) : line.waste === "0" ? "" : line.waste,
              })
            }
          />
        </>
      ) : line.waste !== "0" || line.manual ? (
        <>
          <Field label="Pérdida al preparar (%)" error={warning("waste")}>
            <BusinessInput
              {...controls("waste")}
              accessibilityLabel="Pérdida en porcentaje"
              keyboardType="number-pad"
              value={line.waste}
              onChangeText={(waste) => change({ waste })}
            />
          </Field>
          <GhostButton label="Calcular con las cantidades" onPress={() => change({ before: "" })} />
        </>
      ) : (
        <GhostButton label="¿Se pierde algo al preparar?" onPress={() => change({ before: "" })} />
      )}
      {(measured || line.manual || line.waste !== "0") && (
        <GhostButton
          label="Usar todo sin pérdida"
          onPress={() => change({ before: undefined, manual: false, waste: "0" })}
        />
      )}
      {preview && (
        <>
          <Text accessibilityLiveRegion="polite" style={s.label}>
            Necesitas {stockAmount(preview.gross, offer.unit)} por tanda
            {cost ? " · " + (cost.cents ? money(cost.cents) : "menos de $0,01") : ""}
          </Text>
          {(measured || preview.entry.waste > 0) && (
            <Text style={s.text}>
              Aprovechas {stockAmount(preview.entry.quantity, offer.unit)} · Pérdida {preview.entry.waste} %
            </Text>
          )}
          {preview.approximate && (
            <Text style={s.label}>
              SOMA guarda porcentajes enteros. Al preparar una tanda descontará aproximadamente{" "}
              {stockAmount(preview.gross, offer.unit)}. Revisa esta cantidad antes de aceptar.
            </Text>
          )}
        </>
      )}
    </>
  );
}
