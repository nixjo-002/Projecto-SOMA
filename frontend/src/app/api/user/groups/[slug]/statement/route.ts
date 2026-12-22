import { NextRequest } from 'next/server';
import { backendFetch } from '@/lib/backendFetch';

// Estado de cuenta del socio en PDF (docs/estado-de-cuenta.md). El backend lo identifica por el JWT.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    // `cuenta`: el dueño pidiendo el de su cuenta adicional; el backend comprueba que es suya.
    const account = req.nextUrl.searchParams.get('cuenta');
    const response = await backendFetch(`/charges/statement/mine/group/${encodeURIComponent(slug)}${account ? `?cuenta=${encodeURIComponent(account)}` : ''}`);
    if (!response.ok) {
        return new Response(JSON.stringify({ error: 'No se pudo generar el estado de cuenta' }), {
            status: response.status,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
        });
    }
    return new Response(response.body, {
        status: 200,
        headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': response.headers.get('Content-Disposition') || 'attachment; filename="estado-de-cuenta.pdf"',
            'Cache-Control': 'private, no-store',
        },
    });
}
