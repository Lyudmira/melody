import { auth } from '@/lib/auth';
import { getGatewayConfig, getHtmlGatewayConfig } from '@/lib/config';
import { configuredModelCatalog, publicModelCard } from '@/lib/server/model-catalog';

export const runtime = 'nodejs';

export const GET = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const chat = getGatewayConfig();
  const gemini = getHtmlGatewayConfig();
  const configured = configuredModelCatalog({ chat: chat.allowedModels, gemini: gemini.allowedModels });
  const response = await fetch(`${chat.baseURL}/models`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${chat.apiKey}` },
  });
  if (!response.ok) return Response.json({ error: await response.text() }, { status: response.status });
  const payload = (await response.json()) as { data?: Array<{ id: string }> };
  const availableChatModels = new Set((payload.data || []).map(({ id }) => id));
  return Response.json(configured
    .filter((model) => model.provider === 'gemini' || availableChatModels.has(model.id))
    .map(publicModelCard));
});
