import { NextRequest, NextResponse } from 'next/server';
import { proxyJsonToBackend, proxyToBackend } from '@/lib/backendFetch';
import { bodyErrorResponse, readJsonLimited } from '@/lib/requestBody';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Cierre estimado del socio (lo que podría recibir en diciembre) y, con POST, cómo cambia si
// pide un préstamo de `amount` a `termMonths`. Igual que la app; el backend toma al socio
// del JWT y solo devuelve sus propios números (backend loan-suggestions/member-closing.ts).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    return proxyToBackend(`/loan-suggestions/mine/closing/${slug}`, { cache: 'no-store' });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    let body: { amount?: unknown; termMonths?: unknown };
    try {
        body = ((await readJsonLimited(req)) ?? {}) as typeof body;
    } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return response;
        throw error;
    }
    return proxyJsonToBackend(`/loan-suggestions/mine/closing/${slug}/preview`, 'POST', { amount: body.amount, termMonths: body.termMonths });
}
