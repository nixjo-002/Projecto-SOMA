import type { Workshop } from '@/lib/business/model';

// «Mi negocio» del propio socio: todo pasa por `/api/user/business/*` (lista cerrada en
// lib/businessProxy.ts) y el backend resuelve el negocio con la sesión.

export type Dashboard = Workshop | { shop: null };

export const businessKey = (userId: string) => `business:${userId}`;

function messageOf(body: unknown, fallback: string) {
    const message = (body as { message?: unknown } | null)?.message;
    if (Array.isArray(message)) return String(message[0] ?? fallback);
    return typeof message === 'string' && message ? message : fallback;
}

async function call<T>(path: string, body?: object): Promise<T> {
    const res = await fetch('/api/user/business' + (path ? '/' + path : ''), body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }
        : { cache: 'no-store' });
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) throw new Error(messageOf(json, 'No pudimos completar la operación. Intenta de nuevo.'));
    return json as T;
}

export const fetchDashboard = () => call<Dashboard>('');
export const createBusiness = (name: string) => call<{ id: string; name: string }>('', { name });
export const changeStatus = (quote: string, status: 'ready' | 'delivered' | 'cancelled') => call<{ status: string }>('status', { quote, status });
export const recordCollection = (body: { quote: string; sequence: number; cents: number; method: 'cash' | 'transfer' }) =>
    call<{ sequence: number; repeated: boolean }>('collections', { quote: body.quote, sequence: body.sequence, cents: body.cents, method: body.method });
