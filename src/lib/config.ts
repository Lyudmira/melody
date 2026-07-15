import { z } from 'zod';

const schema = z.object({
  LLM_GATEWAY_API_KEY: z.string().min(1),
  LLM_GATEWAY_BASE_URL: z.string().url(),
  MELODY_ALLOWED_MODELS: z.string().optional(),
});

const htmlSchema = z.object({
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
  GOOGLE_GEMINI_BASE_URL: z.string().url(),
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

export const getHtmlGatewayConfig = () => {
  const env = htmlSchema.parse(process.env);
  const root = env.GOOGLE_GEMINI_BASE_URL.replace(/\/+$/, '').replace(/\/v1$/, '');
  return {
    apiKey: env.GEMINI_API_KEY,
    baseURL: `${root}/v1`,
    model: env.GEMINI_MODEL,
  };
};

export const getPreambleGatewayConfig = () => {
  const env = htmlSchema.parse(process.env);
  const root = env.GOOGLE_GEMINI_BASE_URL.replace(/\/+$/, '').replace(/\/v1$/, '');
  return {
    apiKey: env.GEMINI_API_KEY,
    baseURL: `${root}/v1`,
    model: 'gpt-5.4-mini',
  };
};

export const getGeminiSourceGatewayConfig = () => getHtmlGatewayConfig();
