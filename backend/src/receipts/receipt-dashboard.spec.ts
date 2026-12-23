import { buildReasonCases, buildReceiptDashboard, DashboardIntakeRow, outcomeOf, reasonOf, weekStart } from './receipt-dashboard';

const now = new Date('2027-01-20T17:00:00Z'); // miércoles 20/01 en Ecuador
const row = (over: Partial<DashboardIntakeRow>): DashboardIntakeRow => ({
    received_at: '2027-01-18T15:00:00Z', voucher_id: null, voucher_source: null, voucher_created_at: null, voucher_amount: null,
    dismissed_at: null, dismissed_by: null, phone_match_count: 1, group_id: 'g1', group_name: 'Grupo 2027',
    diagnosis_category: null, diagnosis_code: null, diagnosis_summary: null, ...over,
});

describe('tablero de comprobantes', () => {
    it('la semana empieza el lunes en hora de Ecuador', () => {
        expect(weekStart(new Date('2027-01-18T04:00:00Z'))).toBe('2027-01-11'); // domingo 17 a las 23:00
        expect(weekStart(new Date('2027-01-18T06:00:00Z'))).toBe('2027-01-18');
    });

    it('clasifica el desenlace de cada comprobante', () => {
        expect(outcomeOf(row({ voucher_id: 'v', voucher_source: 'auto_applied' }))).toBe('auto');
        expect(outcomeOf(row({ voucher_id: 'v', voucher_source: 'manual' }))).toBe('manual');
        expect(outcomeOf(row({ dismissed_at: '2027-01-18T16:00:00Z', dismissed_by: 'auto' }))).toBe('dismissed');
        expect(outcomeOf(row({ diagnosis_category: 'not_incoming' }))).toBe('dismissed');
        expect(outcomeOf(row({}))).toBe('pending');
        expect(outcomeOf(row({ phone_match_count: 0 }))).toBe('unidentified');
    });

    it('suma semanas, montos, motivos, tiempos y grupos', () => {
        const d = buildReceiptDashboard([
            row({ voucher_id: 'a', voucher_source: 'auto_applied', voucher_amount: '40.50', voucher_created_at: '2027-01-18T15:02:00Z' }),
            row({ voucher_id: 'b', voucher_source: 'auto_applied', voucher_amount: '20.50', voucher_created_at: '2027-01-18T15:04:00Z' }),
            row({ voucher_id: 'c', voucher_source: 'manual', voucher_amount: '41', voucher_created_at: '2027-01-18T19:00:00Z',
                  diagnosis_code: 'allocation_requires_review', diagnosis_summary: 'El importe no tiene una asignación inequívoca' }),
            row({ diagnosis_code: 'allocation_requires_review', diagnosis_summary: 'El importe no tiene una asignación inequívoca', received_at: '2027-01-19T17:00:00Z' }),
            row({ phone_match_count: 0, group_id: null, group_name: null }),
            row({ dismissed_at: '2027-01-18T15:01:00Z', dismissed_by: 'auto' }),
            row({ voucher_id: 'old', voucher_source: 'manual', voucher_amount: '20', received_at: '2026-12-01T15:00:00Z' }),
            row({ voucher_id: 'far', voucher_source: 'manual', voucher_amount: '20', received_at: '2026-01-01T15:00:00Z' }),
        ], 12, now);
        expect(d.from).toBe('2026-11-02');
        expect(d.byWeek).toHaveLength(12);
        expect(d.byWeek[11]).toEqual({ start: '2027-01-18', auto: 2, manual: 1, dismissed: 1, pending: 1, unidentified: 1 });
        expect(d.totals).toMatchObject({ received: 7, auto: 2, manual: 2, autoAmount: 61, manualAmount: 61, autoShare: 0.5 });
        expect(d.reasons[0]).toEqual({ code: 'allocation_requires_review', label: 'El importe no tiene una asignación inequívoca', manual: 1, pending: 1 });
        expect(d.reasons.map((r) => r.code)).toEqual(['allocation_requires_review', 'phone_not_matched', 'legacy']);
        expect(d.timing).toEqual({ autoMinutes: 3, manualMinutes: 240, oldestPendingHours: 50 });
        expect(d.byGroup[0]).toMatchObject({ groupId: 'g1', received: 5, auto: 2, manual: 2, pending: 1 });
        expect(d.byGroup[1]).toMatchObject({ groupId: null, name: 'Sin grupo identificado', pending: 1 });
    });

    it('sin comprobantes no inventa porcentajes', () => {
        const d = buildReceiptDashboard([], 4, now);
        expect(d.totals).toMatchObject({ received: 0, autoShare: null });
        expect(d.timing).toEqual({ autoMinutes: null, manualMinutes: null, oldestPendingHours: null });
    });

    it('da el motivo con el mismo criterio que las barras', () => {
        expect(reasonOf(row({ voucher_id: 'v', voucher_source: 'auto_applied' }))).toBeNull();
        expect(reasonOf(row({ dismissed_at: '2027-01-18T16:00:00Z' }))).toBeNull();
        expect(reasonOf(row({ phone_match_count: 0 }))?.code).toBe('phone_not_matched');
        expect(reasonOf(row({}))).toEqual({ code: 'legacy', label: 'Sin motivo guardado (comprobantes antiguos)' });
        expect(reasonOf(row({ diagnosis_code: 'amount_unconfirmed', diagnosis_summary: 'Dos lecturas distintas' }))).toEqual({ code: 'amount_unconfirmed', label: 'Dos lecturas distintas' });
    });

    it('lista los comprobantes de un motivo: los que esperan primero, el más viejo arriba', () => {
        const base = { diagnosis_code: 'allocation_requires_review', member_name: 'Pérez Gómez - Ana Lucía', matched_user_id: 'u1', group_slug: 'grupo-2027', parsed_amount: '41' };
        const cases = buildReasonCases([
            row({ ...base, intake_id: 'hecho', voucher_id: 'v', voucher_source: 'manual', voucher_amount: '40.5', received_at: '2027-01-19T15:00:00Z' }),
            row({ ...base, intake_id: 'nuevo', received_at: '2027-01-19T17:00:00Z' }),
            row({ ...base, intake_id: 'viejo', received_at: '2027-01-12T17:00:00Z' }),
            row({ ...base, intake_id: 'otro', diagnosis_code: 'amount_unconfirmed' }),
            row({ ...base, intake_id: 'fuera', received_at: '2026-01-01T15:00:00Z' }),
            row({ ...base, intake_id: 'solo', voucher_id: 'w', voucher_source: 'auto_applied' }),
        ], 'allocation_requires_review', 12, now);
        expect(cases.map((c) => c.intakeId)).toEqual(['viejo', 'nuevo', 'hecho']);
        expect(cases[2]).toMatchObject({ outcome: 'manual', amount: 40.5, memberName: 'Pérez Gómez - Ana Lucía', userId: 'u1', groupSlug: 'grupo-2027' });
        expect(cases[0]).toMatchObject({ outcome: 'pending', amount: 41 });
    });

    it('un número sin socio no muestra a nadie aunque la lectura sugiriera uno', () => {
        const [c] = buildReasonCases([row({ intake_id: 'x', phone_match_count: 2, member_name: 'Alguien', matched_user_id: 'u9' })], 'phone_not_matched', 4, now);
        expect(c).toMatchObject({ outcome: 'unidentified', memberName: null, userId: null });
    });
});
