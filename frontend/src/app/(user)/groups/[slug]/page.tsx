"use client";

import PhoneOrDesktop from '@/components/user/PhoneOrDesktop';
import GroupHomePageDesktop from '@/components/user/classic/GroupHomePage';
import { SavedCopyNotice } from '@/components/user/panel/SavedCopyNotice';
import Link from 'next/link';
import { HandCoins, ChevronRight, Sprout } from 'lucide-react';
import { useMemberFinance } from './useMemberFinance';
import { useLoanRequests } from './useLoanRequests';
import { useLoanSuggestion } from './useLoanSuggestion';
import MemberCloseoutCard from '@/components/user/panel/MemberCloseoutCard';
import { useMemberCloseout } from './useMemberCloseout';
import { useMemberFailures } from './useMemberFailures';
import FailedMonthsCard from '@/components/user/panel/FailedMonthsCard';
import { GroupHeading, LoanBrief, NextPayment, OverdueCard, SavingsHero, UpToDate } from '@/components/user/panel/HomeCards';
import AccountSwitcher from '@/components/user/panel/AccountSwitcher';
import { Card, PanelError, PanelLoading } from '@/components/user/panel/ui';
import { monthsLabel } from '@/lib/loanRequests';
import { fmtMoney2 } from '@/lib/memberFinance';
import { ecShortDateTime } from '@/lib/loanSuggestions';

// Inicio del grupo, en el orden de la app (mobile/src/app/socio/[slug]/index.tsx): lo atrasado,
// el ahorro, el próximo pago (o «Estás al día») y el préstamo. Después, lo que solo tiene la
// web: los meses fallados y la invitación a pedir un préstamo.
// Capital, movimientos y cierre estimado viven en Grupo → «Mi dinero» y «Mi cierre», como en la app.
function MemberHomePagePhone() {
    const { slug, loading, error, savedAt, updateFailed, group, groupConfig, today, kpis, due, loanViews, goal, fineGrowth, extraAccount } = useMemberFinance();
    // Mirando su cuenta adicional (docs/cuenta-adicional.md): mismos datos de esa cuenta, sin
    // pedir préstamos ni retiros desde aquí (los registra el administrador).
    const account = extraAccount?.id ?? null;
    const loanRequests = useLoanRequests(groupConfig?.loans?.enabled && !account ? slug : undefined);
    // Cierre del año (solo con el cierre aprobado): lo que le toca en diciembre.
    const closeoutData = useMemberCloseout(slug, account);
    // Solo un cierre aprobado y con algo por recibir cambia el orden (igual que MemberCloseoutCard).
    const closeout = closeoutData?.status === 'frozen' && (closeoutData.member?.entitlement ?? 0) > 0.004 ? closeoutData : null;
    const failures = useMemberFailures(slug, account);
    // Camino al 65 % (docs/sugerencias-de-prestamo.md): solo una línea aquí, el detalle en Préstamo.
    const suggestion = useLoanSuggestion(group?.capital_books && groupConfig?.loans?.enabled && !account ? slug : undefined);

    if (loading) return <PanelLoading label="Cargando tu resumen…" />;
    if (error) return <PanelError message={error} />;

    const base = `/groups/${slug}`;
    const eligibility = loanRequests.data?.eligibility;
    const pendingRequest = loanRequests.data?.requests.find((r) => r.status === 'pending');
    const interestGoal = suggestion.data?.available ? suggestion.data.member : null;
    const showInterestGoal = !!interestGoal && !interestGoal.reaches && interestGoal.attributed > 0
        && !['closed', 'suspended', 'no_rate', 'active_loan'].includes(interestGoal.excluded ?? '');

    return (
        <div className="screen-enter mx-auto max-w-3xl space-y-3.5 p-4 md:space-y-4 md:p-8">
            <AccountSwitcher slug={slug} />
            <SavedCopyNotice savedAt={savedAt} failed={updateFailed} />

            <GroupHeading eyebrow={`Ciclo ${group?.cycle_year ?? ''}${extraAccount ? ` · ${extraAccount.label}` : ''}`} title={group?.name ?? ''} />

            <OverdueCard due={due} fineGrowth={fineGrowth} pagosHref={`${base}/pagos`} />

            {/* Con el cierre aprobado manda lo que le toca; el ahorro del ciclo pasa al final. */}
            {closeout ? <MemberCloseoutCard data={closeout} /> : <SavingsHero goal={goal} cuotas={kpis.ahorroCuotas} agasajo={kpis.ahorroAgasajo} />}

            {due.next ? <NextPayment due={due} today={today} pagosHref={`${base}/pagos`} />
                : due.overdueTotal <= 0 && !closeout ? <UpToDate pagosHref={`${base}/pagos`} /> : null}

            <LoanBrief loans={loanViews} href={`${base}/prestamo`} />

            {closeout && <SavingsHero goal={goal} cuotas={kpis.ahorroCuotas} agasajo={kpis.ahorroAgasajo} label="Ahorro del ciclo" />}

            {failures && <FailedMonthsCard data={failures} />}

            {pendingRequest ? (
                <Link href={`${base}/prestamo`} className="press block rounded-[26px]">
                    <Card tone="warn" className="flex items-center gap-3">
                        <HandCoins className="h-6 w-6 shrink-0 text-[#7A5B12]" aria-hidden="true" />
                        <p className="flex-1 text-sm text-[#3E2E08]"><b>Tu solicitud de préstamo está en revisión.</b> Te avisaremos por WhatsApp.</p>
                        <ChevronRight className="h-5 w-5 text-[#7A5B12]" aria-hidden="true" />
                    </Card>
                </Link>
            ) : showInterestGoal ? (
                <Link href={`${base}/prestamo`} className="press block rounded-[26px]">
                    <Card tone="warn" className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#7A5B12]"><Sprout className="h-5 w-5" aria-hidden="true" /></span>
                        <div className="min-w-0 flex-1">
                            <p className="font-display font-extrabold text-[#13251A]">{interestGoal.offer ? 'Te reservamos un préstamo' : `Te faltan ${fmtMoney2(interestGoal.gap)} para el ${suggestion.data?.thresholdPercent} %`}</p>
                            <p className="text-sm text-[#5B4410]">{interestGoal.offer
                                ? `Para llegar al ${suggestion.data?.thresholdPercent} % del interés de tus ahorros. Puedes pedirlo hasta el ${ecShortDateTime(interestGoal.offer.expiresAt)}.`
                                : 'Para recibir completo en diciembre el interés de tus ahorros. Mira cómo llegar.'}</p>
                        </div>
                        <ChevronRight className="h-5 w-5 text-[#7A5B12]" aria-hidden="true" />
                    </Card>
                </Link>
            ) : eligibility?.canRequest && (
                <Link href={`${base}/prestamo`} className="press block rounded-[26px]">
                    <Card tone="warn" className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#7A5B12]"><HandCoins className="h-5 w-5" aria-hidden="true" /></span>
                        <div className="min-w-0 flex-1">
                            <p className="font-display font-extrabold text-[#13251A]">¿Necesitas un préstamo?</p>
                            <p className="text-sm text-[#5B4410]">{eligibility.maxAmount > 0 ? `Hasta ${fmtMoney2(eligibility.maxAmount)} · ` : ''}plazo de hasta {monthsLabel(eligibility.maxTerm)} · {eligibility.interestRate}% al mes</p>
                        </div>
                        <ChevronRight className="h-5 w-5 text-[#7A5B12]" aria-hidden="true" />
                    </Card>
                </Link>
            )}

        </div>
    );
}

/** En el celular, como la app; en la PC, el diseño de escritorio de siempre. */
export default function MemberHomePage() {
    return <PhoneOrDesktop phone={<MemberHomePagePhone />} desktop={<GroupHomePageDesktop />} />;
}
