"use client";

import { useSyncExternalStore } from 'react';

// La mascota SOMA, la misma de la app (mobile/src/components/SomaMascot.tsx, arte de
// docs/marca/mascota-soma/remaster-v3): las imágenes van tal cual, nunca redibujadas.
// Cada pose acompaña un momento concreto; el texto siempre dice lo importante por sí solo,
// así que la imagen es decorativa (alt vacío) y el socio puede ocultarla desde su perfil.

const ART = {
    review: '03-revision-comprobante',
    rest: 'state-0',
    notebook: 'state-1',
    coffee: 'state-2',
    offline: 'state-3',
    hello: '01-bienvenida',
    privacy: 'pin',
    calendar: '04-recordatorio',
    saving: '05-ahorro-extra',
    success: '06-cierre-anual',
    ok: '07-pago-confirmado',
} as const;

export type MascotPose = keyof typeof ART;

export const MASCOT_SETTINGS = {
    show: 'Mostrar a SOMA',
    motion: 'Animaciones de SOMA',
} as const;
export type MascotSetting = keyof typeof MASCOT_SETTINGS;

const KEY = (setting: MascotSetting) => `soma-mascota:${setting}`;
const EVENT = 'soma-mascota';

function subscribe(callback: () => void) {
    window.addEventListener(EVENT, callback);
    window.addEventListener('storage', callback);
    return () => {
        window.removeEventListener(EVENT, callback);
        window.removeEventListener('storage', callback);
    };
}

function read(setting: MascotSetting): boolean {
    try { return window.localStorage.getItem(KEY(setting)) !== '0'; } catch { return true; }
}

/** Encendido salvo que el socio lo apague (como en la app). Se recuerda en este navegador. */
export function useMascotSetting(setting: MascotSetting) {
    return useSyncExternalStore(subscribe, () => read(setting), () => true);
}

export function setMascotSetting(setting: MascotSetting, enabled: boolean) {
    try {
        if (enabled) window.localStorage.removeItem(KEY(setting));
        else window.localStorage.setItem(KEY(setting), '0');
    } catch { /* modo privado: dura lo que la pestaña */ }
    window.dispatchEvent(new Event(EVENT));
}

export const mascotSrc = (pose: MascotPose) => `/mascota/${ART[pose]}.webp`;

export function SomaMascot({ pose, size, className = '', fallback = null }: {
    pose: MascotPose; size: number; className?: string; fallback?: React.ReactNode;
}) {
    const show = useMascotSetting('show');
    const motion = useMascotSetting('motion');
    if (!show) return <>{fallback}</>;
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={pose} src={mascotSrc(pose)} alt="" aria-hidden="true" width={size} height={size} decoding="async"
            className={`shrink-0 select-none object-contain ${motion && pose !== 'privacy' ? 'soma-hop' : ''} ${className}`}
            style={{ width: size, height: size }} draggable={false} />
    );
}
