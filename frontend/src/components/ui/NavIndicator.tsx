"use client";

/**
 * Píldora de la sección activa en una barra inferior de celdas iguales: se desliza de una
 * a otra con transform (sin medir el DOM). La usan la barra del socio y la del admin.
 */
export default function NavIndicator({ index, count, textClass, pillClass = 'h-7 w-12', gapClass = 'gap-0.5' }: { index: number; count: number; textClass: string; pillClass?: string; gapClass?: string }) {
    if (count <= 0) return null;
    return (
        <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 flex flex-col items-center justify-center ${gapClass} transition-[transform,opacity] duration-[var(--duration-base)] ease-out ${index < 0 ? 'opacity-0' : 'opacity-100'}`}
            style={{ width: `${100 / count}%`, transform: `translateX(${Math.max(index, 0) * 100}%)` }}
        >
            <span className={`${pillClass} rounded-full bg-[var(--nav-pill,#d1fae5)]`} />
            <span className={`invisible font-bold leading-tight ${textClass}`}>·</span>
        </span>
    );
}
