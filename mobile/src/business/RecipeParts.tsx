import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { space } from "../brand";
import { Chips, Field } from "../member/finance/kit";
import { s } from "../member/ui";
import { portions, type Recipe } from "./model";
import { partSizes, recipeBody, type Draft } from "./recipeDraft";
import { production } from "./simulation";

type Review = {
  cost: number;
  materials: number;
  labor: number;
  active: number;
  waiting: number;
  extras: number;
  parts: {
    id: string;
    name: string;
    revision: number;
    required: number;
    spare: number;
    batches: number;
    minutes: number;
  }[];
};

export function useRecipeReview(session: Session, draft?: Draft, previous?: string) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    draft: Draft;
    attempt: number;
    review?: Review;
    error?: string;
  }>();
  useEffect(() => {
    if (!draft) return;
    let live = true;
    api<Review>("business/recipes/preview", session, recipeBody(draft, previous))
      .then((review) => {
        if (live) setResult({ draft, attempt, review });
      })
      .catch((e) => {
        if (live)
          setResult({
            draft,
            attempt,
            error: e instanceof Error ? e.message : "No se pudo calcular el costo.",
          });
      });
    return () => {
      live = false;
    };
  }, [draft, session, previous, attempt]);
  const current = result && result.draft === draft && result.attempt === attempt ? result : undefined;
  return { ...current, retry: () => retry((n) => n + 1) };
}

export function PartSize({
  recipe,
  quantity,
  change,
}: {
  recipe: Recipe;
  quantity: string;
  change: (value: string) => void;
}) {
  const plan = production(quantity, recipe.portions);
  return (
    <Field label={"Una tanda de " + recipe.name + " rinde " + portions(recipe.portions)}>
      <Chips items={partSizes(recipe.portions)} selected={quantity} onPick={change} />
      {plan && (
        <Text accessibilityLiveRegion="polite" style={s.small}>
          Para esta cantidad necesitas {plan.batches === 1 ? "una tanda" : plan.batches + " tandas"}.
          {plan.spare ? (plan.spare === 1 ? " Queda " : " Quedan ") + portions(plan.spare) + " para otros usos." : ""}
        </Text>
      )}
    </Field>
  );
}

export function PartSummary({ parts }: { parts: Review["parts"] }) {
  return (
    <View style={{ gap: space.small }}>
      <Text style={s.label}>Preparaciones incluidas</Text>
      {parts.map((part) => (
        <View key={part.id} style={{ gap: space.tight }}>
          <Text style={s.label}>
            {part.name} · v{part.revision}
          </Text>
          <Text style={s.text}>
            {part.batches === 1 ? "1 tanda" : part.batches + " tandas"} · {part.minutes} min
          </Text>
          <Text style={s.small}>
            Usas {portions(part.required)}
            {part.spare ? (part.spare === 1 ? " · Sobra " : " · Sobran ") + portions(part.spare) : " · Sin sobrantes"}
          </Text>
        </View>
      ))}
      <Text style={s.small}>
        El cálculo supone que preparas todo desde cero. Sumamos los usos de cada receta antes de contar tandas
        completas.
      </Text>
    </View>
  );
}
