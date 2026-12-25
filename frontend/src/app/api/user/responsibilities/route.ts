import { NextResponse } from 'next/server';
import { getSessionToken } from '@/lib/backendFetch';
import { mobileGateway } from '@/lib/mobileGateway';

// «A mi cargo»: las cuentas de las que el socio es responsable (jefe de familia activo), cada
// una con su tarjeta ya calculada, con el MISMO cálculo que usa la app (`member/responsibilities`
// del gateway). Solo consulta; el backend comprueba el JWT y la responsabilidad en cada lectura.
export async function GET(request: Request) {
    const token = await getSessionToken();
    if (!token) return NextResponse.json({ message: 'Inicia sesión.' }, { status: 401 });
    return mobileGateway(new Request(request.url, { headers: { authorization: `Bearer ${token}` } }), ['member', 'responsibilities']);
}
