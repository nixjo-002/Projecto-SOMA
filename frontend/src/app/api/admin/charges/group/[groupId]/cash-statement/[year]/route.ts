import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/backendFetch';

export async function GET(_req: NextRequest, context: { params: Promise<{ groupId: string; year: string }> }) {
    const { groupId, year } = await context.params;
    const report = _req.nextUrl.searchParams.get("report") === "1" ? "?report=1" : "";
    return proxyToBackend(`/charges/group/${groupId}/cash-statement/${year}${report}`, { cache: "no-store" });
}
