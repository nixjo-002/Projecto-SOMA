import { Home, Wallet, Landmark, Users, UserRound, type LucideIcon } from 'lucide-react';

export interface MemberSection {
    key: 'inicio' | 'pagos' | 'prestamo' | 'grupo';
    name: string;
    path: string;
    icon: LucideIcon;
}

/** Las 4 secciones del socio dentro de un grupo: una sola lista para la barra inferior y la lateral. */
export function memberSections(slug: string): MemberSection[] {
    const base = `/groups/${slug}`;
    return [
        { key: 'inicio', name: 'Inicio', path: base, icon: Home },
        { key: 'pagos', name: 'Pagos', path: `${base}/pagos`, icon: Wallet },
        { key: 'prestamo', name: 'Préstamo', path: `${base}/prestamo`, icon: Landmark },
        { key: 'grupo', name: 'Grupo', path: `${base}/miembros`, icon: Users },
    ];
}

export function isSectionActive(section: MemberSection, pathname: string): boolean {
    return section.key === 'inicio' ? pathname === section.path : pathname === section.path || pathname.startsWith(`${section.path}/`);
}

export interface PanelSection {
    key: 'inicio' | 'grupos' | 'finanzas' | 'perfil';
    name: string;
    /** Título de la barra superior en el celular, como en la app. */
    title: string;
    path: string;
    icon: LucideIcon;
}

/** Las 4 pestañas del panel fuera de un grupo, las mismas de la app: Inicio · Grupos · Finanzas · Perfil. */
export const PANEL_SECTIONS: PanelSection[] = [
    { key: 'inicio', name: 'Inicio', title: 'SOMA', path: '/dashboard', icon: Home },
    { key: 'grupos', name: 'Grupos', title: 'Mis grupos', path: '/dashboard/grupos', icon: Users },
    { key: 'finanzas', name: 'Finanzas', title: 'Mis finanzas', path: '/dashboard/personal', icon: Wallet },
    { key: 'perfil', name: 'Perfil', title: 'Mi perfil', path: '/dashboard/perfil', icon: UserRound },
];

/** «Mi negocio» se abre desde Perfil, como en la app: deja Perfil marcado abajo. */
export const BUSINESS_PATH = '/dashboard/negocio';
const inBusiness = (pathname: string) => pathname === BUSINESS_PATH || pathname.startsWith(`${BUSINESS_PATH}/`);

export function activePanelSection(pathname: string): PanelSection | null {
    if (inBusiness(pathname)) return PANEL_SECTIONS.find((s) => s.key === 'perfil') ?? null;
    return PANEL_SECTIONS.find((s) => s.key === 'inicio' ? pathname === s.path : pathname === s.path || pathname.startsWith(`${s.path}/`)) ?? null;
}

/** Título de la barra superior del celular fuera de un grupo. */
export function panelTitle(pathname: string): string {
    return inBusiness(pathname) ? 'Mi negocio' : activePanelSection(pathname)?.title ?? 'SOMA';
}
