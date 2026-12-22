import { backendFetch } from '@/lib/backendFetch';

// Estado de cuenta en PDF de un socio, desde su ficha (docs/estado-de-cuenta.md).
export async function GET(_req: Request, { params }: { params: Promise<{ groupId: string; userId: string }> }) {
    const { groupId, userId } = await params;
    const response = await backendFetch(`/charges/group/${encodeURIComponent(groupId)}/member/${encodeURIComponent(userId)}/statement`);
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
