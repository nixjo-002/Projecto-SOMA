import { BadRequestException } from '@nestjs/common';
import { IsInt, IsObject, Min } from 'class-validator';

export class CostDefaultsDto {
  @IsInt() @Min(0) revision: number;
  @IsObject() values: Record<string, unknown>;
}

const groups = [
  ['rate'],
  ['goal', 'days', 'hours'],
  ['monthlyLight', 'monthlyBatches'],
  ['bill', 'kwh', 'watts', 'minutes'],
  ['water', 'waterBatches'],
  ['refill', 'batches'],
  ['other'],
];
const limits = new Map([
  ['days', 31],
  ['hours', 24],
  ['minutes', 10080],
  ...['monthlyBatches', 'kwh', 'watts', 'waterBatches', 'batches'].map(
    (key): [string, number] => [key, 100000],
  ),
] as [string, number][]);

export function validateDefaults(values: Record<string, unknown>) {
  const invalid = () =>
    new BadRequestException(
      'Revisa los importes y las cantidades de tus costos habituales.',
    );
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (
      !groups.some((g) => g.includes(key)) ||
      typeof value !== 'string' ||
      value.length > 20
    )
      throw invalid();
    const raw = value.trim().replace(',', '.');
    if (!raw) continue;
    const limit = limits.get(key);
    if (
      !(limit ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(raw) ||
      +raw > (limit ?? 100000) ||
      (+raw === 0 && key !== 'other')
    )
      throw invalid();
    result[key] = raw;
  }
  const present = groups.map((g) => {
    const count = g.filter((k) => result[k]).length;
    if (count && count !== g.length) throw invalid();
    return !!count;
  });
  if ((present[0] && present[1]) || (present[2] && present[3])) throw invalid();
  if (
    result.goal &&
    Math.round(
      Math.round(+result.goal * 100) / (+result.days * +result.hours),
    ) < 1
  )
    throw invalid();
  const power = result.bill
    ? (+result.bill / +result.kwh) *
      (+result.watts / 1000) *
      (+result.minutes / 60)
    : 0;
  const share = (amount: string, count: string) =>
    result[amount] ? +result[amount] / +result[count] : 0;
  const extras =
    power +
    share('monthlyLight', 'monthlyBatches') +
    share('water', 'waterBatches') +
    share('refill', 'batches') +
    Number(result.other ?? 0);
  if (Math.round(extras * 100) > 10000000) throw invalid();
  return result;
}
