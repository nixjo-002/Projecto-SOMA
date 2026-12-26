import { proxyToBackend, proxyJsonToBackend } from '@/lib/backendFetch';

export function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('proof');
  if (id && !/^[a-f0-9-]{36}$/i.test(id)) return new Response(null, { status: 400 });
  return proxyToBackend(id ? '/subscriptions/proof/' + id : '/subscriptions', { cache: 'no-store' });
}

export async function POST(request: Request) {
  const edit = new URL(request.url).searchParams.get('edit');
  const path = edit === 'plan' || edit === 'review' ? '/subscriptions/' + edit : '/subscriptions';
  return proxyJsonToBackend(path, 'POST', await request.json());
}
