import { NextResponse } from 'next/server';
import { getSessionToken } from '@/lib/backendFetch';
import { mobileGateway } from '@/lib/mobileGateway';

// Actividad del socio para la campana del panel web: el MISMO cálculo que usa la app
// (`member/panel` del gateway: vencimientos, atrasos, cierre, comprobantes y solicitudes de
// cada grupo), con la sesión de la cookie. El backend comprueba el JWT y que sea socio.
export async function GET(request: Request) {
    const token = await getSessionToken();
    if (!token) return NextResponse.json({ message: 'Inicia sesión.' }, { status: 401 });
    return mobileGateway(new Request(request.url, { headers: { authorization: `Bearer ${token}` } }), ['member', 'panel']);
}
