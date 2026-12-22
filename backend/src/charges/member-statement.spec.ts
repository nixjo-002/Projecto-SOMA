import { buildMemberStatement, conceptLabel, monthLabel } from './member-statement';
import { renderMemberStatementPdf } from './member-statement-pdf';

const jan12 = new Date('2027-01-13T04:59:59.999Z');
const feb12 = new Date('2027-02-13T04:59:59.999Z');

const charges = [
    { id: 'fee1', type: 'fee', part: 0, period: '2027-01', amount: '20', paid_amount: '20', fine_amount: '0', status: 'paid', due_date: jan12 },
    { id: 'fee1b', type: 'fee', part: 1, period: '2027-01', amount: '20', paid_amount: '9.50', fine_amount: '0', status: 'partial', due_date: feb12 },
    { id: 'gest1', type: 'adminFee', part: 0, period: '2027-01', amount: '0.50', paid_amount: '0.50', fine_amount: '0', status: 'paid', due_date: jan12 },
    { id: 'fee2', type: 'fee', part: 0, period: '2027-02', amount: '20', paid_amount: '0', fine_amount: '0', status: 'pending', due_date: feb12 },
    { id: 'cap1', type: 'loan_capital', part: 0, period: '2027-02', amount: '50', paid_amount: '0', fine_amount: '0', status: 'pending', due_date: feb12, loan_id: 'loan1' },
    { id: 'int1', type: 'loan_interest', part: 0, period: '2027-02', amount: '5', paid_amount: '5.50', fine_amount: '0.50', status: 'paid', due_date: feb12, loan_id: 'loan1' },
];

describe('estado de cuenta del socio', () => {
    it('nombra los conceptos y los meses como los ve el socio', () => {
        expect(conceptLabel('fee', 1)).toBe('Cuota de diciembre');
        expect(conceptLabel('adminFee')).toBe('Gestión');
        expect(monthLabel('2027-01')).toBe('ene 2027');
        expect(monthLabel(null)).toBe('');
    });

    it('agrupa cada comprobante, suma por concepto y separa las multas', () => {
        const s = buildMemberStatement({
            charges,
            allocations: [
                { voucher_id: 'v1', paid_on: '2027-01-10T15:00:00Z', transaction_id: ' 123 ', bank_name: 'Pichincha', voucher_amount: '61', charge_id: 'fee1', amount: '20', fine_amount: '0' },
                { voucher_id: 'v1', paid_on: '2027-01-10T15:00:00Z', transaction_id: ' 123 ', bank_name: 'Pichincha', voucher_amount: '61', charge_id: 'gest1', amount: '0.50', fine_amount: '0' },
                { voucher_id: 'v1', paid_on: '2027-01-10T15:00:00Z', transaction_id: ' 123 ', bank_name: 'Pichincha', voucher_amount: '61', charge_id: 'fee1b', amount: '9.50', fine_amount: '0' },
                { voucher_id: 'v2', paid_on: '2027-02-20T15:00:00Z', transaction_id: null, bank_name: null, voucher_amount: '5.50', charge_id: 'int1', amount: '5.50', fine_amount: '0.50' },
            ],
            transfers: [],
            loans: [{ id: 'loan1', amount: '100', created_at: '2027-01-05T15:00:00Z', term_months: 2, interest_rate: '5' }],
            open: [
                { chargeId: 'fee1b', userId: 'ana', base: 10.5, fine: 0, overdue: false, dueDate: feb12 },
                { chargeId: 'fee2', userId: 'ana', base: 20, fine: 3.5, overdue: true, dueDate: feb12 },
            ],
            userId: 'ana',
            suspended: false,
        });
        expect(s.payments).toHaveLength(2);
        expect(s.payments[0]).toMatchObject({ amount: 30, reference: '123', bank: 'Pichincha', shared: true, concepts: ['Cuota ene 2027', 'Cuota de diciembre ene 2027', 'Gestión ene 2027'] });
        expect(s.payments[1]).toMatchObject({ amount: 5.5, fine: 0.5, shared: false });
        expect(s.totals.paid).toBe(35.5);
        expect(s.totals.finesPaid).toBe(0.5);
        expect(s.totals.byConcept).toEqual([
            { concept: 'Cuota', amount: 20 },
            { concept: 'Gestión', amount: 0.5 },
            { concept: 'Cuota de diciembre', amount: 9.5 },
            { concept: 'Interés del préstamo', amount: 5 },
        ]);
        expect(s.pending.map((p) => [p.concept, p.amount, p.fine])).toEqual([['Cuota de diciembre', 10.5, 0], ['Cuota', 20, 3.5]]);
        expect(s.balance).toMatchObject({ overdue: 23.5, overdueFine: 3.5, next: { amount: 10.5 } });
        expect(s.loans[0]).toMatchObject({ amount: 100, capitalPaid: 0, capitalPending: 50, interestPaid: 5, interestPending: 0 });
    });

    it('un pago con ahorro aparece como tal, sin comprobante', () => {
        const s = buildMemberStatement({
            charges, allocations: [], loans: [], open: [], userId: 'ana', suspended: false,
            transfers: [{ to_charge_id: 'fee2', amount: '20', fine_amount: '0', date: '2027-12-02T15:00:00Z', own: true }],
        });
        expect(s.payments[0]).toMatchObject({ withSavings: true, amount: 20, concepts: ['Cuota feb 2027'] });
        expect(s.totals.paid).toBe(20);
    });

    it('dibuja un PDF de varias páginas sin fallar', async () => {
        const many = Array.from({ length: 70 }, (_, i) => ({
            voucher_id: `v${i}`, paid_on: new Date(Date.UTC(2027, 0, 1 + i)), transaction_id: String(1000 + i), bank_name: 'Banco Pichincha',
            voucher_amount: '20.50', charge_id: 'fee1', amount: '20.50', fine_amount: '0',
        }));
        const s = buildMemberStatement({ charges, allocations: many, transfers: [], loans: [], open: [], userId: 'ana', suspended: false });
        const pdf = await renderMemberStatementPdf(
            { memberName: 'Pérez Mora - Ana Lucía', groupName: 'SOMA 2027', cycleYear: 2027, generatedAt: new Date('2027-03-01T15:00:00Z'), suspended: false },
            s,
        );
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
        expect((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length).toBeGreaterThan(1);
    });
});
