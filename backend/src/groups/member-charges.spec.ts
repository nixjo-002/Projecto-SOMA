import { buildChargeTemplate } from './member-charges';
import { basePartAmount } from './member-charges';

const row = (user: string, type: string, period: string, amount: number, due = `${period}-16T04:59:59.999Z`) =>
    ({ user_id: user, type, period, amount, due_date: due });

describe('cuotas para un socio que entra tarde', () => {
    it('copia lo que tiene la mayoría, por tipo y mes, ordenado', () => {
        const items = buildChargeTemplate([
            row('a', 'agasajo', '2027-01', 20, '2027-04-16T04:59:59.999Z'),
            row('a', 'fee', '2027-01', 20), row('b', 'fee', '2027-01', 20), row('c', 'fee', '2027-01', 15),
            row('a', 'adminFee', '2027-01', 0.5),
            row('a', 'fee', '2027-02', 20),
            row('a', 'loan_capital', '2027-02', 50),
        ]);
        expect(items.map((i) => [i.type, i.period, i.amount, i.members])).toEqual([
            ['fee', '2027-01', 20, 3],
            ['adminFee', '2027-01', 0.5, 1],
            ['agasajo', '2027-01', 20, 1],
            ['fee', '2027-02', 20, 1],
        ]);
        expect(items[2].dueDate).toBe('2027-04-16T04:59:59.999Z');
    });

    it('sin cargos de otros socios no hay nada que copiar', () => {
        expect(buildChargeTemplate([])).toEqual([]);
    });
});

describe('cuota de diciembre cobrada en enero (part 1)', () => {
    const rows = ['a', 'b', 'c'].flatMap((u) => [
        { user_id: u, type: 'fee', period: '2027-01', part: 0, amount: '20.00', due_date: '2027-01-13T04:59:59.999Z' },
        { user_id: u, type: 'fee', period: '2027-01', part: 1, amount: '20.00', due_date: '2027-02-13T04:59:59.999Z' },
        { user_id: u, type: 'fee', period: '2027-02', part: 0, amount: '20.00', due_date: '2027-02-13T04:59:59.999Z' },
    ]);

    it('va dentro de la cuota de enero, con su propio vencimiento', () => {
        const [jan, feb] = buildChargeTemplate(rows);
        expect(jan).toMatchObject({ period: '2027-01', amount: 40, dueDate: '2027-01-13T04:59:59.999Z' });
        expect(jan.extraParts).toEqual([{ part: 1, amount: 20, dueDate: '2027-02-13T04:59:59.999Z' }]);
        expect(basePartAmount(jan)).toBe(20);
        expect(feb.extraParts).toBeUndefined();
        expect(basePartAmount(feb)).toBe(20);
    });
});
