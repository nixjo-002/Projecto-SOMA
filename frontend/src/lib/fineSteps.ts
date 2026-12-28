// Cálculo de una multa paso a paso («Ver cálculo»), el mismo que la app recibe del servidor
// (mobileMemberView) y que la web dibuja en Pagos y Préstamo. Sale de la misma fórmula de
// memberFinance; si no reproduce la multa exacta devuelve [] y la pantalla no inventa pasos.

import { calculateFineFromDays, getFineConfig } from '@/utils/financialUtils';
import type { EnrichedCharge } from './memberFinance';
import { roundMoney } from '@/utils/money';

export interface FineStep { label: string; formula: string; amount: number }

// Mismas bases y reglas que enrichCharge. El redondeo se hace sobre la multa
// completa, por eso el segundo tramo recibe la diferencia exacta de centavos.
export function fineSteps(parts: EnrichedCharge[], config: unknown): FineStep[] {
    const steps: FineStep[] = [];
    for (const c of parts) {
        if (c.fine <= 0) continue;
        const rule = getFineConfig(c.type, c.rules_config ?? config);
        const base = c.fineBase ?? c.pendingBase;
        const days = c.daysOverdue;
        const pct = (n: unknown) => '$' + base.toFixed(2) + ' × ' + Number(n || 0) + '%';
        if (roundMoney(calculateFineFromDays(base, days, rule)) !== c.fine) return [];
        if (rule.fineType === 'step_cumulative') {
            const first = roundMoney(calculateFineFromDays(base, 1, rule));
            steps.push({ label: 'Primer día', formula: pct(rule.fineInitialPercentage), amount: first });
            if (days > 1) steps.push({
                label: days === 2 ? 'Segundo día' : 'Días 2 a ' + days,
                formula: pct(rule.fineDailyPercentageStep) + ' × ' + (days - 1),
                amount: roundMoney(c.fine - first),
            });
        } else if (rule.fineType === 'daily_simple') {
            steps.push({ label: 'Multa diaria', formula: pct(rule.fineDailyPercentage) + ' × ' + days, amount: c.fine });
        } else if (rule.fineType === 'percentage_fixed') {
            steps.push({ label: 'Porcentaje único', formula: pct(rule.finePercentage), amount: c.fine });
        } else if (rule.fineType === 'fixed') {
            steps.push({ label: 'Multa fija', formula: 'Un solo cargo por atraso', amount: c.fine });
        }
    }
    return steps;
}
