import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendFetch';

/** A quién le llega cada WhatsApp de la bienvenida, agrupado por teléfono (no envía nada). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    return proxyToBackend(`/groups/${encodeURIComponent(slug)}/welcome/recipients`, { cache: 'no-store' });
}
