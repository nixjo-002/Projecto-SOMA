"use client";

// Vista del celular, como la app. En la PC se usa `components/user/classic`; ver `PhoneOrDesktop.tsx`.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ActivityBell from '@/components/user/ActivityBell';
import { InstallBanner } from '@/components/pwa/InstallApp';
import { PanelLoading } from '@/components/user/panel/ui';
import { SavedCopyNotice } from '@/components/user/panel/SavedCopyNotice';
import { Eyebrow, GroupRow, GroupSummary, useHomeGroups } from '@/components/user/home/PanelHome';
import { ManagedAccounts } from '@/components/user/home/ManagedAccounts';
import { greetingOf } from '@/lib/loginResponse';
import { panelGroups, weekdayLong } from '@/lib/memberHome';
import { prefetchMemberSummaries } from '@/lib/memberSummary';
import { ecuadorToday } from '@/components/admin/personal/format';
import { BusinessEntry } from '@/components/user/business/BusinessEntry';

// Inicio del socio, el mismo de la app (mobile/src/app/socio/(panel)/index.tsx): el saludo con
// la campana, el grupo que más importa hoy (el atraso más antiguo o el pago más próximo), los
// otros pagos, los grupos con préstamo y el último grupo que abrió.
export default function MemberHomePhone() {
    // El layout del socio solo dibuja esto después de confirmar `soma_user`: aquí ya existe.
    const [user] = useState(() => {
        try { return JSON.parse(localStorage.getItem('soma_user') || 'null'); } catch { return null; }
    });
    const userId: string | null = user?.id ?? null;
    const name = greetingOf(user);
    const { groups, loading, error, savedAt, recent, setRecent, data } = useHomeGroups(userId);
    const { featured, payments, loans, previous } = useMemo(() => panelGroups(groups, recent), [groups, recent]);

    // Mientras mira el Inicio, se adelanta el resumen de cada grupo: al tocarlo ya está.
    const slugsKey = groups.map((group) => group.slug).join(',');
    useEffect(() => {
        if (!userId || !slugsKey) return;
        return prefetchMemberSummaries(slugsKey.split(','), userId);
    }, [userId, slugsKey]);

    if (loading) return <PanelLoading label="Cargando tu inicio…" />;

    return (
        <div className="screen-enter mx-auto max-w-3xl space-y-3.5 p-4 md:p-8">
            <div className="flex items-center gap-2.5">
                <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-[#4B5A50]">{weekdayLong(ecuadorToday())}</p>
                    <h1 className="font-display text-[30px] font-extrabold leading-tight tracking-tight text-[#13251A]">{name ? `Hola, ${name}` : 'Hola'}</h1>
                </div>
                <ActivityBell userId={userId} variant="home" />
            </div>

            <SavedCopyNotice savedAt={savedAt} failed={Boolean(savedAt && error)} />
            {error && !data ? <p role="alert" className="rounded-2xl bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-[#B42318]">{error}</p> : null}
            {data && groups.length === 0 ? <p className="text-[15px] text-[#4B5A50]">Todavía no estás en ningún grupo.</p> : null}

            {featured && <GroupSummary group={featured} onOpen={() => setRecent(featured.slug)} />}

            <BusinessEntry home expanded={Boolean(data) && groups.length === 0} />

            <ManagedAccounts userId={userId} />

            {payments.length > 0 && <Eyebrow>Otros pagos · {payments.length}</Eyebrow>}
            {payments.slice(0, 2).map((group) => <GroupRow key={group.id} group={group} mode="payment" onOpen={() => setRecent(group.slug)} />)}

            {loans.length > 0 && <Eyebrow>Grupos con préstamos · {loans.length}</Eyebrow>}
            {loans.slice(0, 1).map((group) => <GroupRow key={group.id} group={group} mode="loan" onOpen={() => setRecent(group.slug)} />)}

            {previous && <Eyebrow>Último grupo consultado</Eyebrow>}
            {previous && <GroupRow group={previous} onOpen={() => setRecent(previous.slug)} />}

            {groups.length > 1 && (
                <Link href="/dashboard/grupos" className="press block py-4 text-center text-base font-semibold text-[#13251A]">
                    Ver todos mis grupos ({groups.length})
                </Link>
            )}

            {/* Si el navegador ofrece instalar SOMA como app (PWA), un aviso corto que se puede cerrar. */}
            <InstallBanner />
        </div>
    );
}
