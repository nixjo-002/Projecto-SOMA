import { NextRequest } from 'next/server';
import { proxyJsonToBackend, proxyToBackend } from '@/lib/backendFetch';

// Cambios de plazo y liquidaciones que piden los socios (backend loans/loan-changes).
// Mismo contrato que la Caja de la app: solo se reenvían id, action y received.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
    const { groupId } = await params;
    return proxyToBackend(`/loan-changes/manage/${encodeURIComponent(groupId)}`, { cache: 'no-store' });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
    const { groupId } = await params;
    const body = await req.json().catch(() => ({}));
    const decision: Record<string, unknown> = { id: body.id, action: body.action };
    if (body.received !== undefined) decision.received = Number(body.received);
    return proxyJsonToBackend(`/loan-changes/manage/${encodeURIComponent(groupId)}`, 'POST', decision);
}
