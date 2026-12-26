"use client";

// Vista de escritorio (PC): el diseño que tenía la web antes de igualar el celular a la app.
// En el celular se usa la vista nueva; ver `components/user/PhoneOrDesktop.tsx`.

import { useState } from 'react';
import { SavedCopyNotice } from '@/components/user/panel/SavedCopyNotice';
import { useMemberFinance } from '@/app/(user)/groups/[slug]/useMemberFinance';
import { DueList, PaidList, YearClock } from './PaymentLists';
import HowToPay from '@/components/user/panel/HowToPay';
import { PageTitle, PanelError, PanelLoading } from '@/components/user/panel/ui';
import { fmtMoney2 } from '@/lib/memberFinance';
import AccountSwitcher from '@/components/user/panel/AccountSwitcher';
import { useMemberCloseout } from '@/app/(user)/groups/[slug]/useMemberCloseout';
import MemberReceipts from '@/components/user/panel/MemberReceipts';
import StatementDownload from '@/components/user/panel/StatementDownload';

type Tab = 'porPagar' | 'pagados';

/** La cuenta que recibe los pagos del grupo («Cuenta que recibe los pagos» en Configuración). */
function destinationOf(config: unknown): { account: string; name: string } | undefined {
    const receipts = (config as { receipts?: { destinationAccount?: string; destinationName?: string } } | null)?.receipts;
    return receipts?.destinationAccount ? { account: receipts.destinationAccount, name: receipts.destinationName || '' } : undefined;
}

// Pagos del socio: lo que debe (atrasado y por fecha), lo que ya pagó (con fecha) y su año
// mes a mes. Reemplaza "Lo que debo", "Próximos vencimientos" y la matriz anual del Resumen.
export default function MemberPaymentsPage() {
    const { slug, loading, error, savedAt, updateFailed, today, due, paidHistory, months, year, group, groupConfig, extraAccount, refresh } = useMemberFinance();
    // Con el cierre aprobado ya no se reciben comprobantes (el backend también lo rechaza).
    const closeoutData = useMemberCloseout(slug, extraAccount?.id ?? null);
    const [tab, setTab] = useState<Tab>('porPagar');
    const [howToPay, setHowToPay] = useState(false);

    if (loading) return <PanelLoading label="Cargando tus pagos…" />;
    if (error) return <PanelError message={error} />;

    const tabs: { key: Tab; label: string }[] = [{ key: 'porPagar', label: 'Por pagar' }, { key: 'pagados', label: 'Pagados' }];

    return (
        <div className="screen-enter mx-auto max-w-3xl space-y-3 p-4 md:space-y-4 md:p-8">
            <div className="hidden md:block"><PageTitle title="Pagos" subtitle="Lo que debes, lo que ya pagaste y tu año mes a mes." /></div>
            <SavedCopyNotice savedAt={savedAt} failed={updateFailed} />

            <AccountSwitcher slug={slug} />

            <YearClock months={months} year={year} />

            <div className="relative grid grid-cols-2 gap-1 rounded-2xl bg-[#EAE7DD] p-1" role="tablist" aria-label="Pagos">
                {/* Fondo blanco que se desliza a la pestaña elegida (solo transform). */}
                <span
                    aria-hidden="true"
                    className="absolute inset-y-1 left-1 w-[calc(50%-6px)] rounded-xl bg-white shadow-[0_1px_3px_rgba(19,37,26,0.12)] transition-transform duration-[var(--duration-base)] ease-out"
                    style={{ transform: tab === 'pagados' ? 'translateX(calc(100% + 4px))' : 'none' }}
                />
                {tabs.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.key}
                        onClick={() => setTab(t.key)}
                        className={`press relative min-h-11 rounded-xl text-sm font-extrabold ${tab === t.key ? 'text-[#13251A]' : 'text-[#4B5A50]'}`}
                    >
                        {t.label}{t.key === 'porPagar' && due.total > 0 ? ` · ${fmtMoney2(due.total)}` : ''}
                    </button>
                ))}
            </div>

            <div key={tab} className="tab-enter space-y-4">
                {tab === 'porPagar' ? (
                    <>
                        <DueList due={due} today={today} config={groupConfig} />
                        {due.total > 0 && (
                            <button type="button" onClick={() => setHowToPay(true)} className="press min-h-12 w-full rounded-2xl bg-[#EFEDE6] text-sm font-extrabold text-[#13251A]">
                                Cómo pagar
                            </button>
                        )}
                    </>
                ) : (
                    <PaidList history={paidHistory} today={today} />
                )}
            </div>

            <StatementDownload slug={slug} account={extraAccount?.id} />

            {/* Subir el comprobante desde la web, como en la app. Se envía con la cuenta de la
                sesión, así que no aparece mirando una cuenta adicional. */}
            {group?.id && !extraAccount && (
                <MemberReceipts
                    groupId={group.id}
                    groupName={group.name}
                    destination={destinationOf(groupConfig)}
                    onApplied={() => { void refresh(); }}
                    closed={closeoutData?.status === 'frozen'}
                />
            )}

            {howToPay && <HowToPay onClose={() => setHowToPay(false)} />}
        </div>
    );
}
