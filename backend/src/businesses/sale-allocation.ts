import { BadRequestException } from '@nestjs/common';

// Reparto por restos mayores. El orden estable de las líneas desempata fracciones.
export function allocateSale(amount: number, weights: number[]) {
  const sum = weights.reduce((s, n) => s + n, 0);
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    amount > sum ||
    !Number.isSafeInteger(sum) ||
    weights.some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    throw new BadRequestException('El importe supera el saldo disponible.');
  if (!amount) return weights.map(() => 0);
  const scale = BigInt(sum);
  const parts = weights.map((n, index) => {
    const value = BigInt(n) * BigInt(amount);
    return {
      index,
      cents: Number(value / scale),
      remainder: Number(value % scale),
    };
  });
  const left = amount - parts.reduce((s, p) => s + p.cents, 0);
  const ranked = [...parts].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < left; i++) ranked[i].cents++;
  return parts.map((p) => p.cents);
}
