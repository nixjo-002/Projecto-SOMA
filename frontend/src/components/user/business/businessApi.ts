import type { Outcome, Run } from '@/lib/business/inventory';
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

// Preparación con inventario (mobile/src/business/RunSheet.tsx). `version` es la del inventario
// que se leyó: si otro aparato lo cambió, el backend rechaza y hay que recargar.
type Stock = { quote: string; version: number };
export type Use = { recipe: string; offer: string; amount: number };
export type Yield = { recipe: string; produced: number; keep: number; active: number; extras: number };

export const previewRun = (b: Stock & { reuse: string[] }) =>
    call<Run>('preview', { quote: b.quote, version: b.version, reuse: b.reuse });
export const startRun = (b: Stock & { reuse: string[]; uses: Use[] }) =>
    call<unknown>('produce', { quote: b.quote, version: b.version, reuse: b.reuse, uses: b.uses.map((u) => ({ recipe: u.recipe, offer: u.offer, amount: u.amount })) });
export const finishRun = (b: Stock & { packaging: number; yields: Yield[]; confirm: boolean }) =>
    call<Outcome>('finish', {
        quote: b.quote, version: b.version, packaging: b.packaging, confirm: b.confirm,
        yields: b.yields.map((y) => ({ recipe: y.recipe, produced: y.produced, keep: y.keep, active: y.active, extras: y.extras })),
    });

// Venta de varios productos (mobile/src/business/SaleSheet.tsx): se cobra y se entrega entera.
// `sequence` y `payments` son lo que la pantalla vio: si otro aparato registró algo, el backend
// rechaza en vez de duplicar o cerrar con datos viejos.
export type SalePaymentInput = { cents: number; method: 'cash' | 'transfer'; reference: string; proof?: string };

export const salePayment = (cart: string, sequence: number, p: SalePaymentInput) =>
    call<unknown>('sale-payment', {
        cart, sequence,
        payment: { cents: p.cents, method: p.method, reference: p.reference, ...(p.proof ? { proof: p.proof } : {}) },
    });
export const saleStatus = (cart: string, status: 'delivered' | 'cancelled', payments: number) =>
    call<{ status: string }>('sale-status', { cart, status, payments });
export const saleProof = (cart: string, sequence: number) =>
    call<{ photo: string }>('sale-receipt', { cart, sequence });

// Inventario (mobile/src/business/InventoryPanel.tsx). Compra y baja llevan la versión del
// inventario que se leyó; el mínimo lleva el valor anterior: si cambió, el backend rechaza.
export const purchaseStock = (b: { version: number; offer: string; packs: number; cents: number; expiry?: string }) =>
    call<{ version: number }>('purchase', { version: b.version, offer: b.offer, packs: b.packs, cents: b.cents, ...(b.expiry ? { expiry: b.expiry } : {}) });
export const discardLot = (b: { version: number; lot: string; amount: number; reason: string }) =>
    call<{ version: number }>('discard', { version: b.version, lot: b.lot, amount: b.amount, reason: b.reason });
export const setMinimum = (b: { offer: string; previous: number; minimum: number }) =>
    call<unknown>('minimum', { offer: b.offer, previous: b.previous, minimum: b.minimum });
