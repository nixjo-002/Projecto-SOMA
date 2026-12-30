'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search, Wallet } from 'lucide-react';
import AdminSidebar from '@/components/admin/Sidebar';
import { formatMemberName } from '@/lib/memberName';

type User = { id: string; first_name: string; last_name: string; second_last_name?: string; telefono?: string };
type Profile = User & { opening_balance: string; opening_balance_date: string; balance: string };
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });

export default function PersonalManagementPage() {
    const [collapsed, setCollapsed] = useState(false);
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [search, setSearch] = useState('');

    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const load = async (signal?: AbortSignal) => {
        setLoading(true);
        setLoadFailed(false);
        try {
            const response = await fetch('/api/admin/personal', { cache: 'no-store', signal });
            if (!response.ok) throw new Error();
            const nextProfiles = await response.json();
            if (signal?.aborted) return;
            setProfiles(nextProfiles);
        } catch {
            if (!signal?.aborted) setLoadFailed(true);
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    };
    useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, []);
    const filtered = useMemo(() => profiles.filter(p => formatMemberName(p).toLowerCase().includes(search.toLowerCase())).sort((a, b) => formatMemberName(a).localeCompare(formatMemberName(b), 'es')), [profiles, search]);

    return <div className="min-h-screen bg-[#f8fafc] flex font-sans">
        <AdminSidebar collapsed={collapsed} setCollapsed={setCollapsed} />
        <main data-management-content className={`min-w-0 flex-1 pt-14 pb-[calc(4.5rem+env(safe-area-inset-bottom))] transition-all duration-300 lg:pt-0 lg:pb-0 ${collapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
            <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 2xl:px-12">
                <div className="mb-8 flex flex-wrap gap-4 items-end justify-between">
                    <div><h1 className="text-3xl font-bold text-slate-800">Gestión personal</h1><p className="mt-1 text-slate-500">Registra y consulta la economía individual de cada usuario.</p></div>
                </div>
                <div className="relative mb-6 max-w-md"><Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar persona" className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 outline-none focus:ring-2 focus:ring-emerald-500" /></div>
                {loading ? <p role="status">Consultando perfiles…</p> : loadFailed ? <p role="alert">No se pudieron cargar los perfiles. <button className="min-h-11 font-bold underline" onClick={() => void load()}>Reintentar</button></p> : filtered.length ? <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">{filtered.map(p => <Link href={`/admin/personal/${p.id}`} key={p.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between"><div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">{p.first_name[0]}{p.last_name?.[0]}</div><ArrowRight className="w-5 h-5 text-emerald-600" /></div>
                    <h2 className="mt-4 text-lg font-bold text-slate-800 capitalize">{formatMemberName(p).toLowerCase()}</h2><p className="text-sm text-slate-500">Saldo registrado</p><p className="text-2xl font-bold text-slate-900 mt-1">{money.format(Number(p.balance))}</p>
                </Link>)}</div> : search ? <p>Sin coincidencias. <button className="min-h-11 font-bold underline" onClick={() => setSearch('')}>Limpiar búsqueda</button></p> : <div className="bg-white border border-slate-200 rounded-2xl py-20 text-center"><Wallet className="w-10 h-10 text-slate-300 mx-auto mb-3" /><h2 className="font-bold text-slate-800">No hay gestiones personales activas</h2><p className="text-slate-500 text-sm mt-1">Asigna Finanzas personales desde Servicios.</p></div>}
            </div>
        </main>
    </div>;
}
