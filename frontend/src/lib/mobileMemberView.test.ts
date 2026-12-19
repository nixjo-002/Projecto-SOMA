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
it('separa el total del período del vencimiento y respeta la exención de gestión', () => {
    const raw = [fee(0), fee(1)];
    const member = buildMemberGroupView({ ...input, raw });
    expect(member.january?.pending).toBe(40);
    expect(member.due.next).toMatchObject({ total: 20, dueDay: '2027-01-12' });
    expect(member.due.groups[1].lines[0].label).toBe('Diciembre adelantado');
    const withFee = [...raw, { ...fee(0), type: 'adminFee', amount: 0.5, id: 'admin' }];
    expect(buildMemberGroupView({ ...input, raw: withFee }).january?.pending).toBe(40.5);
    expect(buildMemberGroupView({ ...input, raw: [fee(0)] }).january).toBeUndefined();
});
