"use client";

import Link from 'next/link';
import { ChevronRight, Eye } from 'lucide-react';
import { homeSummary } from '@/lib/memberHome';
import { useManaged, type ManagedGroup } from '@/lib/memberManaged';
import { rememberAccount } from '@/lib/memberAccount';
import { MemberAvatar } from '@/components/user/profile/MemberAvatar';
import { Eyebrow, money } from './PanelHome';

// «A mi cargo», como en la app (mobile/src/member/Managed.tsx): las personas de las que el socio
// es jefe de familia en un grupo, cada una con su ahorro y su próximo pago. Solo consulta: al
// tocarla se abre ese grupo mirando esa cuenta (el backend lo comprueba con `groupReaderId`).

const initials = (label: string) => label.split(' - ').map((part) => part.trim()[0] ?? '').join('').toUpperCase().slice(0, 2);

/**
 * Las tarjetas. `groupId` las limita a un grupo (dentro del grupo, `onChoose` cambia la cuenta
 * en lugar de navegar), como en el Inicio del grupo de la app.
 */
export function ManagedAccounts({ userId, groupId, onChoose }: { userId: string | null; groupId?: string; onChoose?: (id: string) => void }) {
    const { data, error } = useManaged(userId);
    const managed = (data ?? []).filter((g) => !groupId || g.id === groupId);
    if (error && !data) return <p className="px-1 text-sm text-[#4B5A50]">No se pudieron consultar las cuentas a tu cargo.</p>;
    if (managed.length === 0) return null;
    return (
        <section aria-label="A mi cargo" className="space-y-2.5">
            <Eyebrow>A mi cargo{managed.length > 1 ? ` · ${managed.length}` : ''}</Eyebrow>
            <div className="flex flex-wrap gap-3 [&>*]:min-w-[260px] [&>*]:flex-1 [&>*]:basis-[calc(50%-0.75rem)]">
                {managed.map((g) => <ManagedCard key={g.id + g.account.id} group={g} inGroup={Boolean(onChoose)} onChoose={onChoose} />)}
            </div>
        </section>
    );
}

function ManagedCard({ group, inGroup, onChoose }: { group: ManagedGroup; inGroup: boolean; onChoose?: (id: string) => void }) {
    const { account, card } = group;
    const line = card ? homeSummary(card) : null;
    const closeout = card?.closeout;
    const body = (
        <>
            <span className="flex items-center gap-3 p-4">
                {account.label === 'SOMA'
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src="/brand/soma-app.svg" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-[15px]" />
                    : <MemberAvatar initials={initials(account.label)} size={44} />}
                <span className="min-w-0 flex-1">
                    <span className="block font-display text-[18px] font-extrabold leading-tight text-[#13251A]">{account.label}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-[13px] text-[#4B5A50]">
                        {inGroup ? <><Eye className="h-3.5 w-3.5" aria-hidden="true" />Solo consulta</> : group.name}
                    </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
            </span>
            {card && (
                <span className="flex gap-3.5 bg-[#EAF2E9] p-4">
                    <span className="min-w-0 flex-1">
                        <span className="block text-[13px] text-[#4B5A50]">{closeout ? 'Por recibir' : 'Ahorro acumulado'}</span>
                        <span className="mt-0.5 block font-display text-[22px] font-extrabold text-[#1E4D2B]">{money(closeout?.remaining ?? card.savings.saved)}</span>
                    </span>
                    <span className="w-px bg-[#C9D9C9]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                        <span className="block text-[13px] text-[#4B5A50]">{closeout ? 'Entregado' : line?.overdue ? 'Pago atrasado' : line?.label.split(' · ')[0]}</span>
                        <span className={`mt-0.5 block font-display text-[22px] font-extrabold ${line?.overdue ? 'text-[#AB361D]' : 'text-[#13251A]'}`}>
                            {closeout ? money(closeout.paid) : line?.amount == null ? 'Al día' : money(line.amount)}
                        </span>
                    </span>
                </span>
            )}
        </>
    );
    const className = 'press block w-full overflow-hidden rounded-[22px] bg-white text-left shadow-[0_6px_14px_-4px_rgba(16,48,27,0.12)]';
    if (onChoose) return <button type="button" onClick={() => onChoose(account.id)} className={className}>{body}</button>;
    return (
        <Link href={`/groups/${group.slug}`} onClick={() => rememberAccount(group.slug, account.id)} className={className}>
            {body}
        </Link>
    );
}
