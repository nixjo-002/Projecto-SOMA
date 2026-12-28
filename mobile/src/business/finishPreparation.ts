import type { Run } from "./inventory";
import { numberField } from "./model";

export function finishPreparation(run: Run, fields: Record<string, string>) {
  try {
    const value = (key: string, n: number) => fields[key] ?? String(n);
    let pending = false;
    const yields = run.steps.map((t) => {
      const id = t.recipe;
      const produced = numberField(value(id + "made", t.produced), t.name, false, t.fresh, 1e12);
      const surplus = produced - t.fresh;
      const choice = run.withoutStock ? "none" : fields[id + "choice"];
      const waiting = surplus > 0 && (!choice || (choice === "some" && !fields[id + "keep"]?.trim()));
      if (waiting) pending = true;
      const keep =
        !surplus || waiting || choice === "none"
          ? 0
          : choice === "all"
            ? surplus
            : numberField(fields[id + "keep"] ?? "", "Guardar de " + t.name, false, 1, surplus);
      return {
        recipe: id,
        produced,
        keep,
        expiry: keep ? fields[id + "expiry"] || undefined : undefined,
        active: numberField(value(id + "time", t.active), "Minutos de " + t.name, false, 0),
        extras: numberField(value(id + "extras", t.extras / 100), "Gastos de " + t.name, true, 0, 1e10),
      };
    });
    if (pending) return { pending: true };
    return {
      body: {
        yields,
        packaging: numberField(value("pack", run.packaging / 100), "Empaque", true, 0, 1e10),
        extraCost:
          run.extraCost === undefined
            ? undefined
            : numberField(value("extraCost", run.extraCost / 100), "Adicional", true, 0, 1e11),
      },
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
