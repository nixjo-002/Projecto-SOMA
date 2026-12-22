import { isBalanceQuestion, summarizeBalance, BalanceCharge } from './balance-inquiry';
import { buildBalanceReplyMessage } from '../messaging/message-catalog';

describe('isBalanceQuestion', () => {
    it.each([
        'Saldo', 'saldo?', 'Mi saldo', '¿Cuál es mi saldo?', 'Buenas, quiero saber mi saldo por favor',
        'cuanto debo', '¿Cuánto debo?', 'Hola, cuánto le debo al grupo', 'Cuanto tengo que pagar este mes',
        'cuánto me toca pagar', 'cuánto me falta por pagar', 'Me puede enviar mi estado de cuenta',
        'cuanto pago este mes', 'Qué debo', 'cuánto debemos con mi hija',
    ])('«%s» pregunta el saldo', (text) => expect(isBalanceQuestion(text)).toBe(true));

    it.each([
        'Ya pagué el saldo', 'Te envío el comprobante, cuánto debo ahora', 'quiero un préstamo',
        'Buenos días', 'Pago de Ana', 'mi cuota y la de enero de Gloria', '', null,
        'el saldo de la cuenta del banco no me alcanzó para todo, ' + 'x'.repeat(150),
    ])('«%s» no', (text) => expect(isBalanceQuestion(text)).toBe(false));
});

describe('summarizeBalance', () => {
    const d = (iso: string) => new Date(iso);
    const charges: BalanceCharge[] = [
        { userId: 'ana', base: 20, fine: 2.5, overdue: true, dueDate: d('2027-01-13T04:59:59.999Z') },
        { userId: 'ana', base: 0.5, fine: 0, overdue: true, dueDate: d('2027-01-13T04:59:59.999Z') },
        { userId: 'ana', base: 20, fine: 0, overdue: false, dueDate: d('2027-02-13T04:59:59.999Z') },
        { userId: 'ana', base: 0.5, fine: 0, overdue: false, dueDate: d('2027-02-13T04:59:59.999Z') },
        { userId: 'ana', base: 20, fine: 0, overdue: false, dueDate: d('2027-03-13T04:59:59.999Z') },
        { userId: 'eva', base: 0, fine: 0, overdue: false, dueDate: d('2027-02-13T04:59:59.999Z') },
    ];

    it('atrasado con su multa y el próximo pago (solo lo que vence ese día)', () => {
        const s = summarizeBalance('ana', charges);
        expect(s.overdue).toBe(23);
        expect(s.overdueFine).toBe(2.5);
        expect(s.next?.amount).toBe(20.5);
        expect(s.next?.dueDate.toISOString()).toBe('2027-02-13T04:59:59.999Z');
    });

    it('al día y sin nada más', () => {
        expect(summarizeBalance('eva', charges)).toEqual({ userId: 'eva', overdue: 0, overdueFine: 0, next: null, suspendedTotal: null });
    });

    it('suspendido: todo lo que le falta', () => {
        expect(summarizeBalance('ana', charges, true).suspendedTotal).toBe(63.5);
    });
});

describe('buildBalanceReplyMessage', () => {
    const base = { firstName: 'Ana', groupName: 'Grupo 2027', payTo: { account: '2200112233', holder: 'Caja' } };

    it('una persona con atraso: atrasado, multa explicada, próximo pago y cuenta', () => {
        const text = buildBalanceReplyMessage({
            ...base,
            people: [{ name: 'Ana Pérez', isReader: true, overdue: 23, overdueFine: 2.5, next: { amount: 20.5, dueDate: '2027-02-13T04:59:59.999Z' }, suspendedTotal: null }],
        });
        expect(text).toContain('*SOMA · Tu saldo*');
        expect(text).toContain('Hola, Ana.');
        expect(text).toContain('*Tienes atrasado: $23.00.* Incluye $2.50 de multa por atraso, que sube cada día hasta que se pague.');
        expect(text).toContain('Tu próximo pago es de *$20.50* y vence el 12/02/2027.');
        expect(text).toContain('*Cuenta para pagar:* N.º 2200112233, a nombre de Caja.');
        expect(text).not.toContain('Ana Pérez');
    });

    it('al día y sin nada más: sin cuenta para pagar', () => {
        const text = buildBalanceReplyMessage({
            ...base, people: [{ name: 'Ana Pérez', isReader: true, overdue: 0, overdueFine: 0, next: null, suspendedTotal: null }],
        });
        expect(text).toContain('✅ Estás al día: no tienes nada atrasado.');
        expect(text).toContain('Ya no tienes nada más por pagar en este grupo.');
        expect(text).not.toContain('Cuenta para pagar');
    });

    it('un jefe de familia: una línea por persona', () => {
        const text = buildBalanceReplyMessage({
            ...base,
            people: [
                { name: 'Ana Pérez', isReader: true, overdue: 0, overdueFine: 0, next: { amount: 40.5, dueDate: '2027-01-13T04:59:59.999Z' }, suspendedTotal: null },
                { name: 'Sofía Pérez', isReader: false, overdue: 22.75, overdueFine: 2.25, next: null, suspendedTotal: null },
            ],
        });
        expect(text).toContain('• Ana Pérez: al día; próximo pago $40.50 el 12/01/2027');
        expect(text).toContain('• Sofía Pérez: atrasado $22.75 (con $2.25 de multa)');
        expect(text).toContain('Las multas suben cada día hasta que se paguen.');
    });

    it('escribe por otra persona (responsable de SOMA): en tercera persona', () => {
        const text = buildBalanceReplyMessage({
            ...base, firstName: 'Nixon',
            people: [{ name: 'SOMA', isReader: false, overdue: 0, overdueFine: 0, next: { amount: 40, dueDate: '2027-01-13T04:59:59.999Z' }, suspendedTotal: null }],
        });
        expect(text).toContain('✅ SOMA está al día: no tiene nada atrasado.');
        expect(text).toContain('Su próximo pago es de *$40.00*');
    });
});
