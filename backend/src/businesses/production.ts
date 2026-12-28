import type { Versions } from './supply-versions';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { shopping } from './shopping';
import type { StoredRecipe } from './costing';
import type { FinishDto, UseDto } from './dto/inventory.dto';

export type Lot = {
  expiry?: string | null;
  id: string;
  offer: string | null;
  recipe: string | null;
  amount: number;
  remaining: number;
  cents: number;
  created: string;
  source: string | null;
};
export type Snapshot = {
  extra?: { name: string; cost: number; charge: number };
  recipe: StoredRecipe;
  product: { portions: number; packaging: number };
  quantity: number;
  cost: number;
  sale: number;
  preparations?: { recipe: StoredRecipe }[];
};
type Draw = { lot: string; amount: number; cents: number };
function check(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new BadRequestException('Revisa las cantidades o el costo del lote.');
  return value;
}
// Prorrateo acumulado. El último retiro absorbe cualquier centavo pendiente.
export function share(cents: number, take: number, amount: number) {
  if (!amount || !take) return 0;
  return check(
    Number(
      (2n * BigInt(check(cents)) * BigInt(check(take)) + BigInt(amount)) /
        (2n * BigInt(check(amount))),
    ),
  );
}
export function withdraw(lot: Lot, amount: number): Draw {
  if (amount <= 0 || amount > lot.remaining)
    throw new ConflictException('El lote no tiene esa cantidad disponible.');
  const consumed = lot.amount - lot.remaining;
  const cents =
    share(lot.cents, consumed + amount, lot.amount) -
    share(lot.cents, consumed, lot.amount);
  lot.remaining -= amount;
  return { lot: lot.id, amount, cents };
}
function draw(lots: Lot[], amount: number) {
  const draws: Draw[] = [];
  for (const lot of lots) {
    if (!amount) break;
    if (!lot.remaining) continue;
    const line = withdraw(lot, Math.min(amount, lot.remaining));
    draws.push(line);
    amount -= line.amount;
  }
  return {
    draws,
    missing: amount,
    cents: draws.reduce((n, d) => n + d.cents, 0),
  };
}

// Los insumos se miden en centésimas de unidad base y las preparaciones en porciones enteras.
// La cotización conserva las dependencias en orden de elaboración. Se recorre al revés
// para restar sobrantes antes de calcular las tandas de cada subreceta compartida.
export function planRun(
  q: Snapshot,
  lots: Lot[],
  reuse: string[],
  uses?: UseDto[],
  versions: Versions = {},
  withoutStock = false,
) {
  const chosen = lots.filter((l) => l.recipe && reuse.includes(l.id));
  if (chosen.length !== reuse.length)
    throw new ConflictException('Revisa los sobrantes seleccionados.');
  const catalog = [...(q.preparations ?? []).map((p) => p.recipe), q.recipe];
  if (chosen.some((lot) => !catalog.some((r) => r.id === lot.recipe)))
    throw new ConflictException(
      'El sobrante no pertenece a esta versión de receta.',
    );
  const need = new Map([[q.recipe.id, q.quantity * q.product.portions]]);
  const overrides = new Map(
    uses?.map((u) => [u.recipe + '/' + u.offer, u.amount]),
  );
  let lines = 0;
  const stages = catalog
    .reverse()
    .flatMap((r) => {
      const required = need.get(r.id) ?? 0;
      if (!required) return [];
      const prior = draw(
        chosen.filter((l) => l.recipe === r.id),
        required,
      );
      const fresh = prior.missing;
      const batches = Math.ceil(fresh / r.portions);
      for (const part of r.components ?? [])
        need.set(
          part.recipe,
          (need.get(part.recipe) ?? 0) + batches * part.quantity,
        );
      return [
        {
          recipe: r.id,
          name: r.name,
          revision: r.revision ?? 1,
          required,
          fresh,
          batches,
          produced: batches * r.portions,
          active: r.active * batches,
          hourly: r.hourly,
          extras: r.extras * batches,
          prior: prior.draws,
          reusedCost: prior.cents,
          components: (r.components ?? []).map((p) => ({
            recipe: p.recipe,
            quantity: p.quantity * batches,
          })),
          ingredients: batches ? shopping({ recipe: r, batches }).items : [],
        },
      ];
    })
    .reverse();
  // Los pasos comparten los mismos lotes mutables, en orden de vencimiento.
  const packages = new Map<string, Lot[]>();
  for (const lot of lots) {
    if (!lot.offer) continue;
    const key = versions[lot.offer] ?? lot.offer;
    const queue = packages.get(key) ?? [];
    queue.push(lot);
    packages.set(key, queue);
  }
  const steps = stages.map(({ ingredients, ...stage }) => {
    const supplies = ingredients.map((item) => {
      lines++;
      const suggested = check(Math.round(item.gross * 100));
      const amount = overrides.get(stage.recipe + '/' + item.id) ?? suggested;
      if (item.unit === 'u' && amount % 100)
        throw new BadRequestException('Usa unidades enteras.');
      const used = withoutStock
        ? {
            draws: [],
            missing: 0,
            cents: share(item.cost / item.packs, amount, item.size * 100),
          }
        : draw(packages.get(versions[item.id] ?? item.id) ?? [], amount);
      if (uses && used.missing)
        throw new ConflictException(
          'Faltan existencias de ' +
            item.name +
            ' de ' +
            item.supplier +
            '. Registra la compra antes de iniciar.',
        );
      return {
        offer: item.id,
        name: item.name,
        supplier: item.supplier,
        unit: item.unit,
        amount,
        ...used,
      };
    });
    return { ...stage, supplies };
  });
  if (
    uses &&
    (uses.length !== lines ||
      overrides.size !== lines ||
      steps.some((s) =>
        s.supplies.some((i) => !overrides.has(s.recipe + '/' + i.offer)),
      ))
  )
    throw new BadRequestException('El consumo no coincide con la preparación.');
  if (
    !steps.length ||
    steps.some((s) =>
      s.components.some(
        (c) => c.quantity && !steps.find((t) => t.recipe === c.recipe),
      ),
    )
  )
    throw new BadRequestException('Falta una versión de receta.');
  return {
    steps,
    ...(withoutStock && { withoutStock: true }),
    sale: q.sale,
    estimated: q.cost,
    ...(q.extra && { extraCost: q.extra.cost * q.quantity }),
    packaging: q.quantity * q.product.packaging,
  };
}
export type Run = ReturnType<typeof planRun>;
export function closeRun(
  run: Run,
  d: Pick<FinishDto, 'yields' | 'packaging' | 'extraCost'>,
) {
  if (d.yields.length !== run.steps.length)
    throw new BadRequestException('Revisa el rendimiento de cada preparación.');
  const pool = new Map<string, Lot>();
  let materials = 0,
    labor = 0,
    extras = 0,
    reused = 0,
    retained = 0;
  const results = run.steps.map((step, i) => {
    const actual = d.yields[i];
    const { produced, keep, active } = actual;
    if (
      actual.recipe !== step.recipe ||
      produced < step.fresh ||
      keep > produced - step.fresh ||
      (!step.batches && (produced || active || actual.extras))
    )
      throw new BadRequestException(
        'Revisa las porciones entregadas y guardadas de ' + step.name + '.',
      );
    const raw = step.supplies.reduce((n, line) => n + line.cents, 0);
    const work = share(step.hourly, active, 60);
    materials += raw;
    labor += work;
    extras += actual.extras;
    reused += step.reusedCost;
    let cost = raw + work + actual.extras;
    for (const part of step.components) {
      if (!part.quantity) continue;
      const lot = pool.get(part.recipe);
      if (!lot) throw new BadRequestException('Revisa las subrecetas.');
      cost += withdraw(lot, part.quantity).cents;
    }
    // Lo descartado queda como costo de la tanda. Solo se capitaliza lo que se guarda.
    const held = share(cost, keep, produced);
    retained += held;
    pool.set(step.recipe, {
      id: step.recipe,
      recipe: step.recipe,
      offer: null,
      amount: step.required,
      remaining: step.required,
      cents: check(cost - held + step.reusedCost),
      created: '',
      source: null,
    });
    return {
      ...actual,
      name: step.name,
      discarded: run.withoutStock ? 0 : produced - step.fresh - keep,
      ...(run.withoutStock && { untracked: produced - step.fresh }),
      held,
    };
  });
  if (d.extraCost !== undefined && run.extraCost === undefined)
    throw new BadRequestException('Este pedido no incluye un adicional.');
  const extraCost = d.extraCost ?? run.extraCost ?? 0;
  const total = check(
    materials + labor + extras + reused + d.packaging + extraCost - retained,
  );
  const final = pool.get(run.steps[run.steps.length - 1].recipe);
  if (!final || final.cents + d.packaging + extraCost !== total)
    throw new BadRequestException('No se pudo conciliar el costo.');
  return {
    results,
    ...(run.extraCost !== undefined && { extraCost }),
    materials,
    labor,
    extras,
    reused,
    packaging: d.packaging,
    retained,
    total,
    profit: run.sale - total,
    variance: total - run.estimated,
  };
}
