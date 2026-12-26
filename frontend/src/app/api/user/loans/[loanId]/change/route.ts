import { NextRequest, NextResponse } from 'next/server';
import { proxyJsonToBackend, proxyToBackend } from '@/lib/backendFetch';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Liquidar o ampliar el plazo de un préstamo (backend loans/loan-changes): el socio ve el
// estado de su última solicitud y envía una nueva. Montos en centavos enteros, como la app.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ loanId: string }> }) {
    const { loanId } = await params;
    if (!UUID.test(loanId)) return NextResponse.json({ message: 'Préstamo no válido.' }, { status: 400 });
    return proxyToBackend(`/loan-changes/member/${loanId}`, { cache: 'no-store' });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ loanId: string }> }) {
    const { loanId } = await params;
    if (!UUID.test(loanId)) return NextResponse.json({ message: 'Préstamo no válido.' }, { status: 400 });
    const body = await req.json().catch(() => ({}));
    const proposal = {
        months: Number(body.months),
        total: Number(body.total),
        interest: Number(body.interest),
        waived: Number(body.waived),
    };
    return proxyJsonToBackend(`/loan-changes/member/${loanId}`, 'POST', proposal);
}
