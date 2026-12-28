"use client";

import { useState } from 'react';
import { Globe } from 'lucide-react';
import { lazyComponent } from '@/components/ui/lazyComponent';
import { Card, Eyebrow } from '@/components/user/panel/ui';
import type { Props } from './CatalogPanel';

// Tarjeta de Presencia digital en el tablero de Mi negocio. Solo aparece en el piloto local
// (`localCatalog`), así que el editor (CatalogPanel.tsx) se descarga al abrirlo, no con el tablero.
const loading = (
    <div role="status" className="fixed inset-0 z-[60] bg-[#F6F5F0]">
        <span className="sr-only">Abriendo tu página</span>
        <div aria-hidden="true" className="h-[68px] bg-[#1E4D2B]" />
        <div aria-hidden="true" className="mx-auto mt-5 max-w-6xl space-y-3 px-4 sm:px-8"><div className="skeleton h-14 rounded-[18px]" /><div className="skeleton h-64 rounded-[22px]" /></div>
    </div>
);
const CatalogStudio = lazyComponent(() => import('./CatalogPanel'), loading);

export function CatalogCard({ data, refresh }: Props) {
    const [open, setOpen] = useState(false);
    return (
        <Card>
            <Eyebrow>Presencia digital</Eyebrow>
            <button type="button" onClick={() => setOpen(true)} onPointerEnter={() => void CatalogStudio.preload()} className="press mt-3 flex min-h-[96px] w-full items-center gap-4 rounded-[20px] bg-[#1E4D2B] p-4 text-left text-white">
                <Globe className="h-7 w-7 shrink-0 text-[#C9A24A]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">Mi página</span>
                    <span className="block text-sm text-white/80">Diseña tu tienda, elige qué ofrecer y recibe solicitudes. Piloto local.</span>
                </span>
            </button>
            {open && <CatalogStudio data={data} refresh={refresh} close={() => setOpen(false)} />}
        </Card>
    );
}
