import { AllocationService } from '../charges/allocation.service';
import { buildFamilyResidualAllocation, familyReadings, resolveMultiUserAllocation } from './multi-user-allocation';

const now = new Date('2026-09-25T12:00:00Z');
const charge = (id: string, userId: string, amount: number, dueDate: string) => ({
    id, user_id: userId, type: 'fee', amount, paid_amount: 0, fine_amount: 0,
    due_date: dueDate, status: 'pending', loan_id: null,
});

function allocationWith(charges: ReturnType<typeof charge>[]) {
    const db = {
        query: jest.fn((sql: string, params: unknown[]) => {
            if (sql.includes('FROM savings_groups')) return Promise.resolve({ rows: [{ modules_config: {} }] });
            if (sql.includes('FROM charges')) {
                const owner = params[0];
                const owners = Array.isArray(owner) ? owner : [owner];
                return Promise.resolve({ rows: charges.filter((c) => owners.includes(c.user_id)) });
            }
            throw new Error(`Unexpected query: ${sql}`);
        }),
    };
    return new AllocationService(db as never);
}

describe('reparto del remanente familiar', () => {
    it('cubre $130 vigentes del líder y $70 de su dependiente, nunca $70 futuros del líder', async () => {
        const allocation = allocationWith([
            charge('alfredo-hoy', 'alfredo', 130, '2026-09-25'),
            charge('alfredo-futuro', 'alfredo', 70, '2026-10-25'),
            charge('familiar-hoy', 'familiar', 70, '2026-09-25'),
        ]);

        const result = await buildFamilyResidualAllocation(
            allocation, 'alfredo', ['familiar'], 'grupo', 200, now,
        );

        expect(result.strategy).toBe('exact_match');
        expect(result.allocations).toEqual([
            { chargeId: 'alfredo-hoy', userId: 'alfredo', amount: 130, fine: 0 },
            { chargeId: 'familiar-hoy', userId: 'familiar', amount: 70, fine: 0 },
        ]);
        expect(result.allocations.some((a) => a.chargeId === 'alfredo-futuro')).toBe(false);
    });

    it('no decide entre dos familiares que deben exactamente el mismo remanente', async () => {
        const allocation = allocationWith([
            charge('lider-hoy', 'lider', 130, '2026-09-25'),
            charge('hijo-1', 'hijo1', 70, '2026-09-25'),
            charge('hijo-2', 'hijo2', 70, '2026-09-25'),
        ]);
        const result = await buildFamilyResidualAllocation(
            allocation, 'lider', ['hijo1', 'hijo2'], 'grupo', 200, now,
        );
        expect(result.strategy).toBe('none');
        expect(result.allocations).toEqual([]);
    });

    it('no infiere familia si solo comparten teléfono sin vínculo formal', async () => {
        const allocation = allocationWith([
            charge('lider-hoy', 'lider', 130, '2026-09-25'),
            charge('otro-hoy', 'otro', 70, '2026-09-25'),
        ]);
        const own = await allocation.buildAllocation('lider', 'grupo', 200, now);
        const outcome = await resolveMultiUserAllocation(
            allocation, 'lider', 'grupo', 200, [{ userId: 'otro', firstName: 'Otro' }],
            '', [], own,
        );
        // La búsqueda general anterior puede proponer al otro; la vía automática
        // de remanente familiar no debe marcarlo como dependiente formal.
        expect(outcome.familyResidualDependentIds).toBeUndefined();
    });
});

describe('enero 2027: la cuota de diciembre adelantada en comprobantes de familia', () => {
    const jan = new Date('2027-01-10T15:00:00Z');
    // Cada persona debe gestión $0.50 + enero $20 (vence 12/01) + diciembre $20 (vence 12/02).
    const cuotas = (userId: string) => [
        { id: `${userId}-gest`, user_id: userId, type: 'adminFee', part: 0, period: '2027-01', amount: 0.5, paid_amount: 0, fine_amount: 0, due_date: '2027-01-13T04:59:59.999Z', status: 'pending', loan_id: null },
        { id: `${userId}-ene`, user_id: userId, type: 'fee', part: 0, period: '2027-01', amount: 20, paid_amount: 0, fine_amount: 0, due_date: '2027-01-13T04:59:59.999Z', status: 'pending', loan_id: null },
        { id: `${userId}-dic`, user_id: userId, type: 'fee', part: 1, period: '2027-01', amount: 20, paid_amount: 0, fine_amount: 0, due_date: '2027-02-13T04:59:59.999Z', status: 'pending', loan_id: null },
    ];
    const allocation = () => allocationWith([...cuotas('madre'), ...cuotas('hija')] as never);

    it('$41 sin texto: puede ser $40.50 + $0.50 o $20.50 cada una, así que va a revisión', async () => {
        const result = await buildFamilyResidualAllocation(allocation(), 'madre', ['hija'], 'grupo', 41, jan);
        expect(result.strategy).toBe('none');
    });

    it('$41: las dos formas de repartir, para elegir una con un toque', async () => {
        const readings = await familyReadings(allocation(), 'madre', ['hija'], 'grupo', 41, jan);
        const byUser = readings.map((r) => ['madre', 'hija'].map((u) =>
            r.allocations.filter((a) => a.userId === u).reduce((sum, a) => sum + a.amount, 0)));
        expect(byUser).toEqual([[40.5, 0.5], [20.5, 20.5]]);
    });

    it('$81: una sola forma (no hay nada que elegir)', async () => {
        expect(await familyReadings(allocation(), 'madre', ['hija'], 'grupo', 81, jan)).toHaveLength(1);
    });

    it('$81 sin texto: lo de las dos completo, se reparte solo', async () => {
        const result = await buildFamilyResidualAllocation(allocation(), 'madre', ['hija'], 'grupo', 81, jan);
        expect(result.strategy).toBe('exact_match');
        expect(result.allocations.map((a) => a.chargeId).sort()).toEqual(
            ['hija-dic', 'hija-ene', 'hija-gest', 'madre-dic', 'madre-ene', 'madre-gest']);
    });

    it('«pago de Hija» $30: gestión, enero y $9.50 de su cuota de diciembre, como si pagara ella', async () => {
        const outcome = await resolveMultiUserAllocation(
            allocation(), 'madre', 'grupo', 30, [{ userId: 'hija', firstName: 'Hija' }], 'pago de Hija', ['hija'], undefined, jan,
        );
        expect(outcome.candidateUserIds).toEqual(['hija']);
        expect(outcome.allocationResult.strategy).toBe('sequential_fill');
        expect(outcome.allocationResult.partialIsAdvanceFee).toBe(true);
        expect(outcome.allocationResult.allocations).toEqual([
            { chargeId: 'hija-gest', amount: 0.5, fine: 0 },
            { chargeId: 'hija-ene', amount: 20, fine: 0 },
            { chargeId: 'hija-dic', amount: 9.5, fine: 0 },
        ]);
    });
});
