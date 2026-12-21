import { it, expect } from 'vitest';
import { buildMemberGroupView } from './mobileMemberView';
import type { RawCharge } from './memberFinance';

const input = {
    group: { id: 'g', slug: 'g', name: 'Caja', memberCount: 1, cycleYear: 2027 },
    now: new Date('2026-12-19T15:00:00Z'), config: {}, roster: [], loans: [],
};
const fee = (part: number): RawCharge => ({
    id: String(part), part, type: 'fee', period: '2027-01', amount: 20, status: 'pending',
    paid_amount: 0, fine_amount: 0, due_date: `2027-0${part+1}-13T04:59:59.999Z`,
});
it('incluye diciembre en enero y respeta la exención de gestión', () => {
    const raw = [fee(0), fee(1)];
    const member = buildMemberGroupView({ ...input, raw });
    expect(member.january?.pending).toBe(40);
    expect(member.due.next).toMatchObject({ total: 40, dueDay: '2027-01-12' });
    expect(member.due.groups[0].lines).toContainEqual(expect.objectContaining({ label: 'Cuota de diciembre', dueDay: '2027-01-12' }));
    const withFee = [...raw, { ...fee(0), type: 'adminFee', amount: 0.5, id: 'admin' }];
    const managed = buildMemberGroupView({ ...input, raw: withFee });
    expect(managed.january?.pending).toBe(40.5);
    expect(managed.due.next?.total).toBe(40.5);
    expect(buildMemberGroupView({ ...input, raw: [fee(0)] }).january).toBeUndefined();
});

it('tras el 12 de enero presenta el saldo de diciembre en febrero sin adelantar la multa', () => {
    const raw = [{ ...fee(0), status: 'paid', paid_amount: 20 }, { ...fee(1), part: '1', status: 'partial', paid_amount: 9.5 }];
    const view = buildMemberGroupView({ ...input, raw, now: new Date('2027-01-20T17:00:00Z') });
    expect(view.january?.pending).toBe(10.5);
    expect(view.due.overdueTotal).toBe(0);
    expect(view.due.next).toMatchObject({ total: 10.5, dueDay: '2027-02-12' });
    expect(view.due.groups[0].lines[0]).toMatchObject({ label: 'Cuota de diciembre', fine: 0, dueDay: '2027-02-12' });
});
