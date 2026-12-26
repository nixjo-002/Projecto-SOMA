import { proxyToBackend, proxyJsonToBackend } from '@/lib/backendFetch';

export function GET() {
  return proxyToBackend('/subscriptions', { cache: 'no-store' });
}

export async function POST(request: Request) {
  const plan = new URL(request.url).searchParams.get('edit') === 'plan';
  return proxyJsonToBackend(plan ? '/subscriptions/plan' : '/subscriptions', 'POST', await request.json());
}
