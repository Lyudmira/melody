import { auth } from '@/lib/auth';
import { getGatewayConfig } from '@/lib/config';

export const runtime = 'nodejs';

export const GET = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const config = getGatewayConfig();
  const response = await fetch(`${config.baseURL}/models`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${config.apiKey}` },
  });
  if (!response.ok) return Response.json({ error: await response.text() }, { status: response.status });
  const payload = (await response.json()) as { data?: Array<{ id: string }> };
  const available = new Set((payload.data || []).map(({ id }) => id));
  return Response.json(config.allowedModels.filter((id) => available.has(id)).map((id) => ({ id })));
});
