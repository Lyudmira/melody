import 'server-only';
import { getGeminiSourceGatewayConfig, getHtmlGatewayConfig, getPreambleGatewayConfig } from '@/lib/config';

export interface GenerationConfig {
  geminiSourceModel: string;
  htmlModel: string;
  preambleModel: string;
}

export type GenerationConfigResolver = () => GenerationConfig;

export const resolveGenerationConfig: GenerationConfigResolver = () => ({
  geminiSourceModel: getGeminiSourceGatewayConfig().model,
  htmlModel: getHtmlGatewayConfig().model,
  preambleModel: getPreambleGatewayConfig().model,
});
