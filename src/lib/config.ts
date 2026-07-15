import { z } from 'zod';

const schema = z.object({
  LLM_GATEWAY_API_KEY: z.string().min(1),
  LLM_GATEWAY_BASE_URL: z.string().url(),
  MELODY_ALLOWED_MODELS: z.string().optional(),
});

export const getGatewayConfig = () => {
  const env = schema.parse(process.env);
  const allowedModels = (env.MELODY_ALLOWED_MODELS || 'gpt-5.5')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    allowedModels,
    apiKey: env.LLM_GATEWAY_API_KEY,
    baseURL: `${env.LLM_GATEWAY_BASE_URL.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1`,
  };
};
