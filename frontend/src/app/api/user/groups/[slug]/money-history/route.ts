import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend } from '@/lib/backendFetch';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Historial día a día del dinero del socio en el grupo (aportes, salidas a préstamos y
// actividades y lo que volvió), como «Mis movimientos» de la app. Solo los suyos (JWT).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    return proxyToBackend(`/capital/mine/${slug}/history`, { cache: 'no-store' });
}
