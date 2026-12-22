import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend } from '@/lib/backendFetch';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Resultados del grupo para el socio (entradas del ciclo, préstamos, actividades): los
// mismos que ve en la app. El backend comprueba con el JWT que pertenece al grupo y no
// devuelve la conciliación de caja (`audit`), que es solo de la administración.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    if (!UUID.test(slug)) return NextResponse.json({ message: 'Grupo no válido.' }, { status: 400 });
    return proxyToBackend(`/capital/mine/${slug}/results`, { cache: 'no-store' });
}
