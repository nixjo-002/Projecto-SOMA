import { describe, expect, it } from 'vitest';
import { homeSummary, panelGroups, summaryPose, type HomeCard, type HomeGroup } from './memberHome';

// Los mismos casos que la app (mobile/src/member/homeSummary.test.ts y panelGroups.test.ts).
const today = '2026-12-19';
const next = { dueDay: '2027-01-12', total: 20.5, count: 2 };
const card = (over: Partial<HomeCard> = {}): HomeCard => ({
    today,
    savings: { saved: 0, target: 0, pct: 0, fee: 0, agasajo: 0 },
    due: { overdueTotal: 0, next },
    loans: [],
    closeout: null,
    ...over,
});
const group = (id: string, c?: HomeCard): HomeGroup => ({ id, name: id, slug: id, cycleYear: 2026, memberCount: 6, canManage: false, card: c });

describe('homeSummary', () => {
    it('da prioridad al atraso sin sumarle los próximos pagos', () => {
        expect(homeSummary(card({ due: { overdueTotal: 12.3, next } }))).toMatchObject({ amount: 12.3, overdue: true, label: 'Pago atrasado' });
        expect(homeSummary(card({ due: { overdueTotal: 12.3, overdueSince: '2026-12-15', next } })).label).toBe('Atraso desde el 15 de diciembre');
    });
    it('distingue hoy de un vencimiento en otro ciclo', () => {
        expect(homeSummary(card()).label).toContain('12 de enero de 2027');
        expect(homeSummary(card({ today: next.dueDay })).label).toBe('Vence hoy');
    });
    it('distingue un cierre de un grupo sin pagos pendientes', () => {
        const clear = card({ due: { overdueTotal: 0, next: null } });
        expect(homeSummary(clear).label).toBe('Sin pagos pendientes');
        expect(homeSummary({ ...clear, closeout: { entitlement: 100, paid: 0, remaining: 100 } }).label).toBe('Ciclo cerrado');
    });
    it('usa el pendiente de enero sin adelantar o duplicar valores en febrero', () => {
        const january = { period: '2027-01', total: 40.5, pending: 30.5 };
        expect(homeSummary(card({ january })).amount).toBe(30.5);
        expect(homeSummary(card({ january, today: '2027-02-01' })).amount).toBe(next.total);
        expect(homeSummary(card({ january, due: { overdueTotal: 2, next } })).amount).toBe(2);
    });
});

describe('panelGroups', () => {
    it('destaca el atraso más antiguo y deja los demás pagos aparte', () => {
        const late = group('b', card({ due: { overdueTotal: 5, overdueSince: '2026-11-15', next } }));
        const later = group('a', card({ due: { overdueTotal: 9, overdueSince: '2026-12-15', next } }));
        const soon = group('c', card());
        const result = panelGroups([soon, later, late]);
        expect(result.featured).toBe(late);
        expect(result.payments).toEqual([later, soon]);
    });
    it('sin atrasos destaca el pago más próximo; sin pagos, el primer grupo abierto', () => {
        const far = group('far', card({ due: { overdueTotal: 0, next: { ...next, dueDay: '2027-02-12' } } }));
        const near = group('near', card());
        expect(panelGroups([far, near]).featured).toBe(near);
        const closed = group('closed', card({ due: { overdueTotal: 0, next: null }, closeout: { entitlement: 1, paid: 0, remaining: 1 } }));
        const open = group('open', card({ due: { overdueTotal: 0, next: null } }));
        expect(panelGroups([closed, open]).featured).toBe(open);
    });
    it('el último consultado nunca repite al destacado y los préstamos se listan aparte', () => {
        const a = group('a', card({ loans: [{ remaining: 100 }] }));
        const b = group('b', card({ due: { overdueTotal: 0, next: null }, loans: [{ remaining: 0 }] }));
        expect(panelGroups([a, b], 'a').previous).toBeUndefined();
        expect(panelGroups([a, b], 'b').previous).toBe(b);
        expect(panelGroups([a, b]).loans).toEqual([a]);
    });
});

describe('summaryPose', () => {
    it('sin mascota con atraso; cierre, próximo pago o ahorro según el caso', () => {
        expect(summaryPose(card({ due: { overdueTotal: 5, next } }))).toBeNull();
        expect(summaryPose(card({ closeout: { entitlement: 100, paid: 0, remaining: 100 } }))).toBe('success');
        expect(summaryPose(card())).toBe('calendar');
        expect(summaryPose(card({ due: { overdueTotal: 0, next: null } }))).toBe('saving');
    });
});
