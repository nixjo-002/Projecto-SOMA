"use client";

import { useSyncExternalStore, type ReactNode } from 'react';

// En el celular la web se ve como la app; en la PC conserva su diseño de escritorio
// (decisión del usuario, 2026-12-24). El corte es el mismo `lg` (1024 px) en el que aparece
// la barra lateral y desaparece la barra de abajo.
const PHONE_QUERY = '(max-width: 1023.98px)';

// Sin `matchMedia` (pruebas en jsdom) se toma la vista de PC.
const phoneMedia = () => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null);

function subscribe(onChange: () => void) {
    const media = phoneMedia();
    if (!media) return () => {};
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
}

/** `true` en el celular, `false` en la PC y `null` mientras no se sabe (en el servidor). */
export function usePhoneView(): boolean | null {
    return useSyncExternalStore(subscribe, () => phoneMedia()?.matches ?? false, () => null);
}

/** Muestra solo una de las dos vistas, así no se piden los datos dos veces. */
export default function PhoneOrDesktop({ phone, desktop }: { phone: ReactNode; desktop: ReactNode }) {
    const isPhone = usePhoneView();
    if (isPhone === null) return null;
    return <>{isPhone ? phone : desktop}</>;
}
