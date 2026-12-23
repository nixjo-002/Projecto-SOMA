import type { SVGProps } from 'react';

/**
 * Íconos propios de la portada: trazo en `currentColor` (verde bosque por defecto) y un
 * acento dorado de la marca. Dibujados en una grilla de 32 px con trazo de 2 px.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number; accent?: string };

const GOLD = '#C9A24A';
// La vasija pequeña que va dentro del escudo y del teléfono.
const MINI_JAR = 'M14 10.5h4V12c1.9.8 3.2 2.7 3.2 4.9v1.4a2.7 2.7 0 0 1-2.7 2.7h-5a2.7 2.7 0 0 1-2.7-2.7v-1.4c0-2.2 1.3-4.1 3.2-4.9Z';
const MINI_JAR_FILL = 'M10.8 17h10.4v1.3a2.7 2.7 0 0 1-2.7 2.7h-5a2.7 2.7 0 0 1-2.7-2.7Z';

function Base({ size = 28, children, ...rest }: IconProps & { children: React.ReactNode }) {
    return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={2}
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
            {children}
        </svg>
    );
}

/** Recordatorio por WhatsApp: globo de chat con un reloj dorado. */
export function IconReminder({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M6 8h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-5 4v-4H6a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3Z" />
            <path d="M8 13h8M8 17h5" />
            <circle cx="24" cy="9" r="6" fill={accent} stroke="none" />
            <path d="M24 6.2V9l1.8 1.3" stroke="#fff" strokeWidth={1.6} />
        </Base>
    );
}

/** Comprobante registrado: recibo con un check dorado. */
export function IconReceipt({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M7 4h15v23l-2.5-1.8-2.5 1.8-2.5-1.8-2.5 1.8-2.5-1.8L7 27V4Z" />
            <path d="M11 10h7M11 14h4" />
            <circle cx="23" cy="22" r="6" fill={accent} stroke="none" />
            <path d="m20.6 22 1.7 1.7 3.2-3.4" stroke="#fff" strokeWidth={1.8} />
        </Base>
    );
}

/** El ahorro del grupo: la vasija de la marca con el nivel dorado. */
export function IconJar({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M8.6 19h14.8v3.4a4.6 4.6 0 0 1-4.6 4.6h-5.6a4.6 4.6 0 0 1-4.6-4.6Z" fill={accent} stroke="none" opacity={0.9} />
            <path d="M11 4h10M12.5 4v3.5C9 9 7 12.4 7 16.5v6A4.5 4.5 0 0 0 11.5 27h9a4.5 4.5 0 0 0 4.5-4.5v-6c0-4.1-2-7.5-5.5-9V4" />
        </Base>
    );
}

/** Cada socio ve su cuenta: tres personas con un check dorado. */
export function IconMembers({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <circle cx="12" cy="10" r="4" />
            <path d="M4 25v-1.5A6.5 6.5 0 0 1 10.5 17h3a6.5 6.5 0 0 1 4.7 2" />
            <circle cx="22" cy="8.5" r="3" />
            <path d="M20.5 14.2a5 5 0 0 1 5.5 1.3" />
            <circle cx="23" cy="23" r="6" fill={accent} stroke="none" />
            <path d="m20.6 23 1.7 1.7 3.2-3.4" stroke="#fff" strokeWidth={1.8} />
        </Base>
    );
}

/** Préstamo entre socios: una mano que entrega una moneda dorada. */
export function IconLoan({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <circle cx="20" cy="9" r="5.5" fill={accent} stroke="none" />
            <circle cx="20" cy="9" r="2.8" stroke="#fff" strokeWidth={1.5} />
            <path d="M3 20h4l5 1.8h4.5a1.8 1.8 0 0 1 0 3.6H12" />
            <path d="m16.5 25.4 7.2-3.6a2 2 0 0 1 2.3 3.2L19 29H7l-4-2" />
        </Base>
    );
}

/** Reparto al cierre del año: un círculo dividido con una porción dorada. */
export function IconShare({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M16 16V4.5a11.5 11.5 0 0 1 10.9 7.8Z" fill={accent} stroke="none" />
            <circle cx="16" cy="16" r="11.5" />
            <path d="M16 16 6.6 22.6M16 16l9.4 6.6M16 4.5V16" />
        </Base>
    );
}

/** Finanzas personales: billetera con una moneda dorada. */
export function IconWallet({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M5 10a3 3 0 0 1 3-3h14a2 2 0 0 1 2 2v2" />
            <path d="M5 10v13a3 3 0 0 0 3 3h17a2 2 0 0 0 2-2V13a2 2 0 0 0-2-2H8a3 3 0 0 1-3-1Z" />
            <circle cx="21.5" cy="18.5" r="2.6" fill={accent} stroke="none" />
        </Base>
    );
}

/** Metas de ahorro: bandera dorada en la cima. */
export function IconGoal({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="m3 27 8.5-13 4.5 6 3.5-4.5L29 27Z" />
            <path d="M16 20V5" />
            <path d="M16 5h8l-2 3 2 3h-8Z" fill={accent} stroke={accent} />
        </Base>
    );
}

/** Planificación: calendario con el día marcado en dorado. */
export function IconPlan({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <rect x="4" y="6" width="24" height="21" rx="3" />
            <path d="M4 12h24M10 3.5v5M22 3.5v5" />
            <rect x="17.5" y="17" width="6" height="5.5" rx="1.4" fill={accent} stroke="none" />
            <path d="M9 17h4M9 21.5h4" />
        </Base>
    );
}

/** SOMA no guarda el dinero: escudo con la vasija. */
export function IconShield({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M16 3.5 26 7v8.2c0 6-4.2 10.8-10 13.3C10.2 26 6 21.2 6 15.2V7Z" />
            <path d={MINI_JAR_FILL} fill={accent} stroke="none" />
            <path d={MINI_JAR} strokeWidth={1.6} />
        </Base>
    );
}

/** Instalar en el celular: teléfono con la vasija dorada en pantalla. */
export function IconPhone({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <rect x="8" y="3" width="16" height="26" rx="3.5" />
            <path d="M14 25.5h4" />
            <path d={MINI_JAR_FILL} fill={accent} stroke="none" transform="translate(0 -1)" />
            <path d={MINI_JAR} strokeWidth={1.6} transform="translate(0 -1)" />
        </Base>
    );
}

/** Mensaje de chat: globo con tres puntos (genérico, no el logo de WhatsApp). */
export function IconChat({ accent = GOLD, ...p }: IconProps) {
    return (
        <Base {...p}>
            <path d="M16 5c6.6 0 12 4.4 12 9.8s-5.4 9.8-12 9.8c-1.3 0-2.6-.2-3.8-.5L6 27l1.4-5.1C5.3 20.2 4 17.6 4 14.8 4 9.4 9.4 5 16 5Z" />
            <circle cx="11" cy="15" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="16" cy="15" r="1.6" fill={accent} stroke="none" />
            <circle cx="21" cy="15" r="1.6" fill="currentColor" stroke="none" />
        </Base>
    );
}
