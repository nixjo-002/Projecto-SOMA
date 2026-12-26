'use client';

import { useMobileAdminShell } from '@/components/admin/MobileAdminShell';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { useAdminAccess } from '@/context/AdminAccessContext';

/**
 * Franja de la vista del administrador de un grupo (docs/admin-de-grupo.md): le recuerda
 * qué puede hacer aquí y qué queda en manos del administrador de SOMA. Solo en Miembros,
 * la primera pantalla, para no restarle espacio a Caja en el celular.
 */
export default function GroupAdminBanner() {
    const embedded = useMobileAdminShell();
    if (useAdminAccess().mode !== 'group') return null;
    if (embedded) return (
        <details data-role-help className="mb-3 border-b border-[#E4E1D6] text-[#1E4D2B]">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 font-bold">
                <ShieldCheck size={21} aria-hidden />
                <span className="flex-1">Permisos del grupo</span>
                <ChevronDown size={18} aria-hidden />
            </summary>
            <p className="pb-4 text-[15px] leading-6 text-[#4B5A50]">
                Puedes registrar cobros y gestionar préstamos, actividades, suspensiones y el cierre.
                El administrador de SOMA controla la configuración, los valores del año, el reloj y los avisos por WhatsApp.
            </p>
        </details>
    );
    return (
        <section aria-label="Vista de administrador del grupo" className="relative mb-4 overflow-hidden rounded-[26px] bg-[#1E4D2B] p-4 text-[#F6F5F0] sm:p-5">
            <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(#C9A24A_1px,transparent_1px)] [background-size:14px_14px]" />
            <div className="relative flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C9A24A] text-[#13251A]"><ShieldCheck className="h-6 w-6" aria-hidden /></span>
                <div className="min-w-0">
                    <p className="font-display text-lg font-extrabold leading-tight">Administras este grupo</p>
                    <p className="mt-1 text-sm text-[#CFE0D2]">
                        Cobras en Caja, manejas préstamos, actividades, suspensiones y el cierre. La configuración,
                        los valores del año, el reloj y los avisos por WhatsApp los maneja el administrador de SOMA.
                    </p>
                </div>
            </div>
        </section>
    );
}
