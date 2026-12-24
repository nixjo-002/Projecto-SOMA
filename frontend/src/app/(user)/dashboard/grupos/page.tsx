"use client";

import PhoneOrDesktop from '@/components/user/PhoneOrDesktop';
import DashboardPageDesktop from '@/components/user/classic/DashboardPage';
import { useState } from 'react';
import { PanelLoading } from '@/components/user/panel/ui';
import { SavedCopyNotice } from '@/components/user/panel/SavedCopyNotice';
import { Eyebrow, GroupCard, useHomeGroups } from '@/components/user/home/PanelHome';
import { groupSections } from '@/lib/memberHome';

// «Mis grupos», como en la app (mobile/src/app/socio/(panel)/grupos.tsx): los grupos abiertos y
// después los de cierre aprobado; cada uno dice su estado y, si lo administra, «Administrar grupo».
function MyGroupsPhone() {
    const [user] = useState(() => {
        try { return JSON.parse(localStorage.getItem('soma_user') || 'null'); } catch { return null; }
    });
    const { groups, loading, error, savedAt, data, setRecent } = useHomeGroups(user?.id ?? null);
    if (loading) return <PanelLoading label="Cargando tus grupos…" />;
    const { open, closed } = groupSections(groups);

    return (
        <div className="screen-enter mx-auto max-w-3xl space-y-3.5 p-4 md:p-8">
            <h1 className="hidden font-display text-3xl font-extrabold tracking-tight text-[#13251A] lg:block">Mis grupos</h1>
            <SavedCopyNotice savedAt={savedAt} failed={Boolean(savedAt && error)} />
            {error && !data ? <p role="alert" className="rounded-2xl bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-[#B42318]">{error}</p> : null}
            {data && groups.length === 0 ? <p className="text-[15px] text-[#4B5A50]">Todavía no estás en ningún grupo.</p> : null}
            {open.length > 0 && <Eyebrow>Grupos · {open.length}</Eyebrow>}
            {open.map((group) => <GroupCard key={group.id} group={group} onOpen={() => setRecent(group.slug)} />)}
            {closed.length > 0 && <Eyebrow>Con cierre aprobado · {closed.length}</Eyebrow>}
            {closed.map((group) => <GroupCard key={group.id} group={group} onOpen={() => setRecent(group.slug)} />)}
        </div>
    );
}

/** En el celular, como la app; en la PC, el diseño de escritorio de siempre. */
export default function MyGroups() {
    return <PhoneOrDesktop phone={<MyGroupsPhone />} desktop={<DashboardPageDesktop />} />;
}
