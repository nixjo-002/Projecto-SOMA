export type Entry = { id: string; section: string; actor_name: string | null; changed_at: string; previous_config: Record<string, unknown>; applied_config: Record<string, unknown> };
export const labels: Record<string, string> = {
  annual_policy: 'Reglas del ciclo anual', thresholdPercent: 'Cumplimiento (%)', bonusPercent: 'Bonificación (%)', suspensionRetentionPercent: 'Retención a suspendidos (%)', rewardPercent: 'Premios por desempeño (%)',
  baseline: 'Configuración inicial', savings_groups: 'Reglas del grupo', auto_payment_config: 'Comprobantes', notification_automation_config: 'Avisos automáticos',
  fees: 'Cuotas', agasajo: 'Agasajo', loans: 'Préstamos', adminFee: 'Administración', extraActivity: 'Actividades', receipts: 'Comprobantes',
  enabled: 'Habilitado', amount: 'Monto', interestRate: 'Tasa de interés', maxAmount: 'Monto máximo', paymentDayOfMonth: 'Día de vencimiento', skipDecember: 'Sin cuota en diciembre',
  months: 'Mes de vencimiento', frequency: 'Periodicidad', fineType: 'Tipo de multa', fineAmount: 'Multa fija', finePercentage: 'Porcentaje de multa',
  fineDailyPercentage: 'Porcentaje diario', fineInitialPercentage: 'Porcentaje inicial', fineDailyPercentageStep: 'Incremento diario',
  destinationAccount: 'Cuenta receptora', daily_cap: 'Límite diario', payment_days: 'Días de aviso', fine_notice_enabled: 'Avisos de multa',
  fine_notice_interval_days: 'Intervalo de avisos', dry_run: 'Solo vista previa',
};
const values: Record<string, string> = { monthly: 'Mensual', none: 'Sin multa', fixed: 'Fija', percentage_fixed: 'Porcentaje fijo', daily_simple: 'Diaria', step_cumulative: 'Acumulativa' };
const display = (value: unknown): string => value === undefined || value === null ? 'Sin configurar' : typeof value === 'boolean' ? (value ? 'Sí' : 'No') : Array.isArray(value) ? value.join(', ') : values[String(value)] || String(value);

export function configurationChanges(previous: Record<string, unknown>, applied: Record<string, unknown>, prefix = ''): { label: string; before: string; after: string }[] {
  return [...new Set([...Object.keys(previous), ...Object.keys(applied)])].flatMap(key => {
    if (!labels[key]) return [];
    const before = previous[key]; const after = applied[key];
    if (JSON.stringify(before) === JSON.stringify(after)) return [];
    if ((before && typeof before === 'object' && !Array.isArray(before)) || (after && typeof after === 'object' && !Array.isArray(after))) {
      return configurationChanges((before || {}) as Record<string, unknown>, (after || {}) as Record<string, unknown>, `${labels[key]} · `);
    }
    return [{ label: prefix + labels[key], before: display(before), after: display(after) }];
  });
}
