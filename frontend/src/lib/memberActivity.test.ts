import { describe, expect, it } from 'vitest';
import { activityFor, parseRead, type PanelGroup } from './memberActivity';

const group = (card: PanelGroup['card'], activity: PanelGroup['activity'] = []): PanelGroup => ({ id: 'g', name: 'Grupo 2027', slug: 'grupo-2027', card, activity });

describe('campana de actividad del socio', () => {
    it('pone primero atrasos y vencimientos de la semana, luego las novedades', () => {
        const items = activityFor([group(
            { today: '2027-01-11', due: { overdueTotal: 20.5, next: { dueDay: '2027-01-12', total: 40.5 } }, closeout: null },
            [
                { id: 'r1', kind: 'receipt_registered', at: '2027-01-10T15:00:00Z' },
                { id: 'l1', kind: 'loan_approved', at: '2027-01-09T15:00:00Z' },
                { id: 'x', kind: 'otro', at: '2027-01-09T15:00:00Z' },
            ],
        )]);
        expect(items.map((i) => i.title)).toEqual(['Tienes pagos atrasados', 'Tu pago vence mañana', 'Comprobante registrado', 'Préstamo aprobado']);
        expect(items[0]).toMatchObject({ detail: '$20.50 pendientes', href: '/groups/grupo-2027/pagos', priority: true });
        expect(items[1].detail).toBe('$40.50 · 12 ene');
        expect(items[3]).toMatchObject({ href: '/groups/grupo-2027/prestamo', kind: 'loan', detail: '9 ene 2027' });
    });

    it('un vencimiento a más de 7 días no avisa; con el cierre aprobado solo avisa el cierre', () => {
        expect(activityFor([group({ today: '2027-01-01', due: { overdueTotal: 0, next: { dueDay: '2027-01-12', total: 40.5 } }, closeout: null })])).toEqual([]);
        const closed = activityFor([group({ today: '2027-12-20', due: { overdueTotal: 5, next: null }, closeout: { entitlement: 300, paid: 100, remaining: 200 } })]);
        expect(closed.map((i) => [i.title, i.detail])).toEqual([['Cierre del grupo aprobado', '$200.00 por recibir']]);
    });

    it('una cuenta a su cargo avisa con su nombre y abre esa cuenta, solo si sus avisos le llegan', () => {
        const card = { today: '2027-01-11', due: { overdueTotal: 10, next: null }, closeout: null };
        const managed = { ...group(card), account: { id: 'h1', label: 'Pérez Mora - Mateo José' } };
        expect(activityFor([{ ...managed, notify: false }])).toEqual([]);
        const [item] = activityFor([group(card), { ...managed, notify: true }]).filter((i) => i.key.startsWith('g/h1/'));
        expect(item).toMatchObject({
            title: 'Pagos atrasados', groupName: 'Pérez Mora - Mateo José · Grupo 2027',
            href: '/groups/grupo-2027/pagos?cuenta=h1', key: 'g/h1/overdue/10',
        });
    });

    it('lee las claves guardadas sin romperse con basura', () => {
        expect(parseRead('["a",1,"b"]')).toEqual(['a', 'b']);
        expect(parseRead('{')).toEqual([]);
        expect(parseRead(null)).toEqual([]);
    });
});
