"use client";

import { useSyncExternalStore, type ComponentType } from 'react';
import { lazyComponent } from '@/components/ui/lazyComponent';

// En el celular la web se ve como la app; en la PC conserva su diseño de escritorio
// (decisión del usuario, 2026-12-24). El corte es el mismo `lg` (1024 px) en el que aparece
// la barra lateral y desaparece la barra de abajo.
const PHONE_QUERY = '(max-width: 1023.98px)';

// Sin `matchMedia` (servidor, pruebas en jsdom) se toma la vista de PC.
const phoneMedia = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null);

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

type Loader = () => Promise<{ default: ComponentType }>;

/**
 * Una página con dos vistas que se descargan por separado: el presupuesto de JavaScript por
 * página (scripts/perf/budgets.json) no admite las dos juntas. La que toca se pide apenas se
 * evalúa la página, en paralelo con la hidratación, y no después de pintar.
 */
export function phoneOrDesktop(loadPhone: Loader, loadDesktop: Loader) {
    const Phone = lazyComponent(loadPhone);
    const Desktop = lazyComponent(loadDesktop);
    if (typeof window !== 'undefined') (phoneMedia()?.matches ? Phone : Desktop).preload().catch(() => {});
    return function PhoneOrDesktopView() {
        const isPhone = usePhoneView();
        if (isPhone === null) return null;
        return isPhone ? <Phone /> : <Desktop />;
    };
}
