"use client";

// Vista de escritorio (PC): el diseño que tenía la web antes de igualar el celular a la app.
// En el celular se usa la vista nueva; ver `components/user/PhoneOrDesktop.tsx`.

import { useMemberFinance } from '@/app/(user)/groups/[slug]/useMemberFinance';
import { SavedCopyNotice } from '@/components/user/panel/SavedCopyNotice';
import { useLoanRequests } from '@/app/(user)/groups/[slug]/useLoanRequests';
import { useLoanSuggestion } from '@/app/(user)/groups/[slug]/useLoanSuggestion';
import LoanSuggestionCard from '@/components/user/panel/LoanSuggestionCard';
import LoanDetail from './LoanDetail';
import { LoanChange, LoanOverview } from '@/components/user/panel/LoanTools';
import { useMemberCloseout } from '@/app/(user)/groups/[slug]/useMemberCloseout';
import { memberLoans } from '@/lib/mobileMemberView';
import { useMemo } from 'react';
import LoanRequestsCard from '@/components/user/resumen/LoanRequestsCard';
import { Card, PageTitle, PanelError, PanelLoading } from '@/components/user/panel/ui';
import AccountSwitcher from '@/components/user/panel/AccountSwitcher';
import { accountPhrase } from '@/lib/memberAccount';
import { SomaMascot } from '@/components/ui/SomaMascot';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Préstamo del socio: avance y cuotas de cada préstamo, y pedir uno nuevo (o por qué hoy no
// se puede: la elegibilidad la decide el backend y trae su motivo).
export default function MemberLoanPage() {
    const { slug, loading, error, savedAt, updateFailed, group, groupConfig, currentTime, today, raw, loans, loanViews, extraAccount } = useMemberFinance();
    // Los préstamos como los ve la app (multa por cuota y su cálculo), para el saldo, las multas
    // y liquidar o ampliar el plazo (components/user/panel/LoanTools.tsx).
    const appLoans = useMemo(() => memberLoans({ config: groupConfig, raw, loans, now: currentTime }), [groupConfig, raw, loans, currentTime]);
    const closeoutData = useMemberCloseout(slug, extraAccount?.id ?? null);
    const closed = closeoutData?.status === 'frozen';
    const accountName = extraAccount?.label ?? 'Mi cuenta';
    const cycleYear = Number(group?.cycle_year) || Number(today.slice(0, 4));
    const loansEnabled = Boolean(groupConfig?.loans?.enabled);
    // Pedir un préstamo es de la cuenta propia: el de una cuenta adicional lo registra el
    // administrador (docs/cuenta-adicional.md).
    const ownAccount = !extraAccount;
    const loanRequests = useLoanRequests(loansEnabled && ownAccount ? slug : undefined);
    // Camino al 65 % (docs/sugerencias-de-prestamo.md), solo en grupos con bolsas de capital.
    const suggestion = useLoanSuggestion(loansEnabled && ownAccount && group?.capital_books ? slug : undefined);

    // Cierre estimado con el préstamo (solo grupos con bolsas de capital, como en la app).
    const closingGroupId = group?.capital_books && group?.id ? String(group.id) : undefined;

    if (loading) return <PanelLoading label="Cargando tu préstamo…" />;
    if (error) return <PanelError message={error} />;

    const sorted = [...loanViews].sort((a, b) => {
        const open = (v: typeof a) => (v.installments.some((i) => i.status !== 'paid') ? 0 : 1);
        return open(a) - open(b);
    });

    return (
        <div className="screen-enter mx-auto max-w-3xl space-y-3 p-4 md:space-y-4 md:p-8">
            <div className="hidden md:block"><PageTitle title="Préstamo" subtitle="Cuánto devolviste, qué cuotas faltan y cómo pedir uno." /></div>
            <SavedCopyNotice savedAt={savedAt} failed={updateFailed} />

            <AccountSwitcher slug={slug} />

            {!loansEnabled && sorted.length === 0 && (
                <Card><p className="text-sm text-[#4B5A50]">Este grupo no ofrece préstamos.</p></Card>
            )}

            <LoanOverview loans={appLoans} account={accountName} today={today} year={cycleYear} stale={Boolean(savedAt)} />

            {sorted.map((loan) => {
                const app = appLoans.find((l) => l.id === loan.id);
                return (
                    <div key={loan.id} className="space-y-3 md:space-y-4">
                        <LoanDetail loan={loan} today={today} createdAt={loans.find((l) => l.id === loan.id)?.created_at} />
                        {app && <LoanChange loan={app} loans={appLoans} today={today} year={cycleYear} account={accountName} stale={Boolean(savedAt)} closed={closed} />}
                    </div>
                );
            })}

            {loansEnabled && sorted.length === 0 && (
                <Card className="text-center"><SomaMascot pose="rest" size={112} className="mx-auto mb-1" /><p className="text-sm text-[#4B5A50]">{extraAccount ? `${capitalize(accountPhrase(extraAccount))} no tiene préstamos en este grupo.` : 'No tienes préstamos en este grupo.'}</p></Card>
            )}

            {loansEnabled && extraAccount && (
                <Card><p className="text-sm text-[#4B5A50]">Para pedir un préstamo para {accountPhrase(extraAccount)}, escríbele al administrador.</p></Card>
            )}

            {loansEnabled && ownAccount && suggestion.data && (
                <LoanSuggestionCard
                    view={suggestion.data}
                    eligibility={loanRequests.data?.eligibility ?? null}
                    currentTime={currentTime}
                    onCreate={loanRequests.create}
                    onCreated={() => void suggestion.refresh()}
                    closingGroupId={closingGroupId}
                />
            )}

            {loansEnabled && ownAccount && !loanRequests.data && loanRequests.error && (
                <Card><p className="text-sm text-[#C2412D]">{loanRequests.error}</p></Card>
            )}

            {loansEnabled && ownAccount && loanRequests.data && (
                <LoanRequestsCard
                    data={loanRequests.data}
                    currentTime={currentTime}
                    onCreate={loanRequests.create}
                    onCancel={loanRequests.cancel}
                    closingGroupId={closingGroupId}
                />
            )}
        </div>
    );
}
