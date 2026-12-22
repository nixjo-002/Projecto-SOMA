import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend } from '@/lib/backendFetch';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// «¿Por quién pagas?»: familia del socio en el grupo a la que puede cubrir con un comprobante.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    return proxyToBackend(`/member-receipts/${slug}/people`, { cache: 'no-store' });
}
