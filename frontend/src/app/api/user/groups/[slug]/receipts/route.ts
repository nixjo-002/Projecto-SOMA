import { NextRequest, NextResponse } from 'next/server';
import { proxyJsonToBackend, proxyToBackend } from '@/lib/backendFetch';
import { bodyErrorResponse, bodyLimitFor, readJsonLimited } from '@/lib/requestBody';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Comprobantes que el socio sube desde la web (los mismos que la app: `/member-receipts`).
// El backend toma al socio del JWT y comprueba que pertenece al grupo; aquí solo se
// valida el id y se reenvía exactamente `imageBase64` y, si eligió, `forUserIds`
// («¿Por quién pagas?»; el backend comprueba que sean de su familia en el grupo).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    return proxyToBackend(`/member-receipts/${slug}`, { cache: 'no-store' });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    let body: { imageBase64?: unknown; forUserIds?: unknown };
    try {
        body = ((await readJsonLimited(req, bodyLimitFor(req.nextUrl.pathname))) ?? {}) as typeof body;
    } catch (error) {
        const response = bodyErrorResponse(error);
        if (response) return response;
        throw error;
    }
    if (typeof body.imageBase64 !== 'string' || !body.imageBase64) {
        return NextResponse.json({ message: 'Elige una imagen del comprobante.' }, { status: 400 });
    }
    const forUserIds = Array.isArray(body.forUserIds)
        ? body.forUserIds.filter((id): id is string => typeof id === 'string' && UUID.test(id)).slice(0, 10)
        : [];
    return proxyJsonToBackend(`/member-receipts/${slug}`, 'POST', {
        imageBase64: body.imageBase64,
        ...(forUserIds.length ? { forUserIds } : {}),
    });
}
