import 'server-only';
import { getGatewayConfig, getHtmlGatewayConfig } from '@/lib/config';
import { resolveCatalogModel, type ModelProvider, type ModelStage, type ServerModelCatalogEntry } from './model-catalog';

export interface ModelGatewayConfig {
  allowedModels: readonly string[];
  apiKey: string;
  baseURL: string;
}

export const gatewayConfigForProvider = (provider: ModelProvider): ModelGatewayConfig => provider === 'chat'
  ? getGatewayConfig()
  : getHtmlGatewayConfig();

export const resolveConfiguredModel = (id: string, stage: ModelStage): ServerModelCatalogEntry | undefined => {
  const model = resolveCatalogModel(id, stage);
  if (!model) return undefined;
  return gatewayConfigForProvider(model.provider).allowedModels.includes(model.id) ? model : undefined;
};

export const requireConfiguredModel = (id: string, stage: ModelStage): ServerModelCatalogEntry => {
  const model = resolveConfiguredModel(id, stage);
  if (!model) throw new Error(`Unsupported ${stage} model: ${id}`);
  return model;
};
