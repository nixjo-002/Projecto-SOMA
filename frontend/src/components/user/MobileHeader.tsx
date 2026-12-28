"use client";

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useStoredUser } from './profile/MemberAvatar';
import { memberSections, isSectionActive, PANEL_SECTIONS, activePanelSection, panelTitle } from './memberNav';
import NavIndicator from '@/components/ui/NavIndicator';
import { recentGroupKey } from '@/lib/memberHome';

// Última pantalla fuera de un grupo (Inicio, Mis grupos…): «Volver» sale del grupo hacia ella,
// aunque dentro del grupo se haya pasado por varias pestañas.
let lastOutside: string | null = null;

/** Rutas del socio dentro de un grupo: `/groups/<slug>/…`. */
export function memberGroupSlug(pathname: string): string | null {
    return pathname.startsWith('/groups/') ? pathname.split('/')[2] || null : null;
}

/**
 * Celular, igual que la app: barra verde arriba con el título de la sección (o «Volver» dentro
 * de un grupo) y cuatro pestañas abajo, en la zona del pulgar. Fuera de un grupo son
 * Inicio · Grupos · Finanzas · Perfil; dentro, Inicio · Pagos · Préstamo · Grupo.
 */
export default function MobileHeader() {
    const pathname = usePathname();
    const router = useRouter();
    const groupSlug = memberGroupSlug(pathname);
    const user = useStoredUser();
    const panel = activePanelSection(pathname);
    useEffect(() => { if (!memberGroupSlug(pathname)) lastOutside = pathname; }, [pathname]);

    // «Último grupo consultado» del Inicio: se recuerda en este navegador, como en la app.
    useEffect(() => {
        if (!groupSlug || !user?.id) return;
        try { localStorage.setItem(recentGroupKey(user.id), groupSlug); } catch { /* sin espacio: no importa */ }
    }, [groupSlug, user?.id]);

    const tabs = groupSlug
        ? memberSections(groupSlug).map((section) => ({ key: section.key, name: section.name, path: section.path, icon: section.icon, active: isSectionActive(section, pathname) }))
        : PANEL_SECTIONS.map((section) => ({ key: section.key, name: section.name, path: section.path, icon: section.icon, active: section === panel }));

    const back = () => {
        // Como «Volver» en la app: a la pantalla desde la que entró; si abrió el grupo directo, al Inicio.
        router.push(lastOutside ?? '/dashboard');
    };

    return (
        <>
            <header className="sticky top-0 z-50 bg-[#1E4D2B] pt-[env(safe-area-inset-top)] text-white lg:hidden">
                <div className="flex h-14 items-center px-2">
                    {groupSlug ? (
                        <button
                            type="button"
                            onClick={back}
                            className="press flex min-h-11 items-center gap-0.5 rounded-xl pl-1 pr-3 text-[17px] font-bold text-white active:bg-white/10"
                        >
                            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                            Volver
                        </button>
                    ) : (
                        <p className="px-2 font-display text-[22px] font-extrabold leading-none tracking-tight">{panelTitle(pathname)}</p>
                    )}
                </div>
            </header>

            <nav
                aria-label={groupSlug ? 'Secciones del grupo' : 'Secciones de SOMA'}
                className="[--nav-pill:#F5ECD3] fixed inset-x-0 bottom-0 z-40 border-t border-[#E4E1D6] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
            >
                <div className="relative mx-auto flex max-w-lg">
                    <NavIndicator index={tabs.findIndex((t) => t.active)} count={tabs.length} textClass="text-[13px]" pillClass="h-[30px] w-14" gapClass="gap-1" />
                    {tabs.map(({ key, name, path, icon: Icon, active }) => (
                        <Link
                            key={key}
                            href={path}
                            aria-current={active ? 'page' : undefined}
                            className={`press relative flex min-h-[4.25rem] flex-1 flex-col items-center justify-center gap-1 text-[13px] font-bold ${active ? 'text-[#1E4D2B]' : 'text-[#6B776F]'}`}
                        >
                            <span className="flex h-[30px] w-14 items-center justify-center rounded-full"><Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} aria-hidden="true" /></span>
                            {name}
                        </Link>
                    ))}
                </div>
            </nav>
        </>
    );
}
