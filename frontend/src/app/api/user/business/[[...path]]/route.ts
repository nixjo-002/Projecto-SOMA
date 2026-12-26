import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendFetch';
import { backendBusinessPath, businessBodyAllowed } from '@/lib/businessProxy';

// «Mi negocio» del propio socio: lista cerrada en backendBusinessPath; el backend usa el `sub` del JWT.
async function forward(request: NextRequest, params: Promise<{ path?: string[] }>, method: string) {
  const { path } = await params;
  const target = backendBusinessPath(method, path);
  if (!target) return Response.json({ message: 'Operación no disponible.' }, { status: 404 });
  const body = method === 'GET' ? undefined : await request.text();
  if (body !== undefined && !businessBodyAllowed(path, body)) return Response.json({ message: 'Operación no disponible.' }, { status: 404 });
  return proxyToBackend(target, { method, body: body || undefined, cache: 'no-store' });
}

type Ctx = { params: Promise<{ path?: string[] }> };
export const GET = (request: NextRequest, { params }: Ctx) => forward(request, params, 'GET');
export const POST = (request: NextRequest, { params }: Ctx) => forward(request, params, 'POST');
