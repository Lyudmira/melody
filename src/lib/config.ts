import { z } from 'zod';

const schema = z.object({
  LLM_GATEWAY_API_KEY: z.string().min(1),
  LLM_GATEWAY_BASE_URL: z.string().url(),
  MELODY_ALLOWED_GEMINI_MODELS: z.string().optional(),
  MELODY_ALLOWED_MODELS: z.string().optional(),
});

const htmlSchema = z.object({
  MELODY_ALLOWED_GEMINI_MODELS: z.string().optional(),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
  GOOGLE_GEMINI_BASE_URL: z.string().url(),
});

const jimmySchema = z.object({
  JIMMY_API_BASE_URL: z.string().url(),
  JIMMY_API_KEY: z.string().min(1),
  JIMMY_MODEL: z.string().optional(),
});

const parseAllowlist = (value: string) => [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];

export const getGatewayConfig = () => {
  const env = schema.parse(process.env);
  const allowedModels = parseAllowlist(env.MELODY_ALLOWED_MODELS || 'gpt-5.5,gpt-5.6-low,gpt-5.6-medium,gpt-5.6-xhigh');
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
    allowedModels: parseAllowlist(env.MELODY_ALLOWED_GEMINI_MODELS || env.GEMINI_MODEL),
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

export const getJimmyGatewayConfig = () => {
  const env = jimmySchema.parse(process.env);
  const root = env.JIMMY_API_BASE_URL.replace(/\/+$/, '').replace(/\/v1$/, '');
  return {
    apiKey: env.JIMMY_API_KEY,
    baseURL: `${root}/v1`,
    model: env.JIMMY_MODEL || 'llama3.1-8B',
  };
};
