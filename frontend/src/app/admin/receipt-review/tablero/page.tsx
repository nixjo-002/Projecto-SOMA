"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import AdminSidebar from '@/components/admin/Sidebar';
import ReceiptDashboard from '@/components/admin/receipt-review/ReceiptDashboard';
import type { ReceiptDashboardData } from '@/lib/receiptDashboard';

const PERIODS = [
    { weeks: 4, label: '1 mes' },
    { weeks: 12, label: '3 meses' },
    { weeks: 26, label: '6 meses' },
] as const;

// Tablero de comprobantes (docs/tablero-de-comprobantes.md): cuánto se registra solo, por qué
// no, cuánto tarda cada camino y cómo va cada grupo.
export default function ReceiptDashboardPage() {
    const [collapsed, setCollapsed] = useState(false);
    const [weeks, setWeeks] = useState<number>(12);
    const [data, setData] = useState<ReceiptDashboardData | null>(null);
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async (span: number) => {
        setLoading(true);
        setError(false);
        try {
            const res = await fetch(`/api/admin/receipt-review/dashboard?weeks=${span}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(String(res.status));
            setData(await res.json());
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(weeks); }, [load, weeks]);

    return (
        <div className="flex min-h-screen bg-[#F6F5F0] font-sans">
            <AdminSidebar collapsed={collapsed} setCollapsed={setCollapsed} mobileTitle="Tablero de comprobantes" mobileSubtitle="Pagos recibidos por WhatsApp" />
            <main data-management-content className={`min-w-0 flex-1 pt-14 pb-[calc(4.5rem+env(safe-area-inset-bottom))] transition-all duration-300 lg:pt-0 lg:pb-0 ${collapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
                <div className="screen-enter mx-auto max-w-6xl space-y-4 px-4 py-4 sm:px-6 sm:py-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <Link href="/admin/receipt-review" className="press inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#1E4D2B]">
                                <ArrowLeft className="h-4 w-4" /> Revisar comprobantes
                            </Link>
                            <h1 className="hidden font-display text-3xl font-extrabold text-[#13251A] sm:block">Tablero de comprobantes</h1>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex rounded-2xl bg-[#EAE7DD] p-1" role="group" aria-label="Periodo">
                                {PERIODS.map((p) => (
                                    <button
                                        key={p.weeks}
                                        type="button"
                                        aria-pressed={weeks === p.weeks}
                                        onClick={() => setWeeks(p.weeks)}
                                        className={`press min-h-10 whitespace-nowrap rounded-xl px-3 text-sm font-extrabold ${weeks === p.weeks ? 'bg-white text-[#13251A] shadow-[0_1px_3px_rgba(19,37,26,0.12)]' : 'text-[#4B5A50]'}`}
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                            <button type="button" onClick={() => void load(weeks)} aria-label="Actualizar" className="press grid h-11 w-11 place-items-center rounded-2xl bg-white text-[#1E4D2B] shadow-sm">
                                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                            </button>
                        </div>
                    </div>

                    {error && !data && (
                        <p role="alert" className="rounded-2xl bg-[#FDF0EE] p-4 text-sm font-semibold text-[#B42318]">No se pudo cargar el tablero. Inténtalo de nuevo.</p>
                    )}
                    {!data && !error && (
                        <div className="space-y-4" aria-busy="true">
                            <div className="skeleton h-44 rounded-[26px]" />
                            <div className="skeleton h-72 rounded-[26px]" />
                        </div>
                    )}
                    {data && <div className={loading ? 'opacity-60 transition-opacity' : ''}><ReceiptDashboard data={data} /></div>}
                </div>
            </main>
        </div>
    );
}
