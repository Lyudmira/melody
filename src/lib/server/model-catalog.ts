import 'server-only';

export type ModelProvider = 'chat' | 'gemini';
export type ModelStage = 'direct' | 'html' | 'source';

export interface ServerModelCatalogEntry {
  capabilities: readonly ModelStage[];
  id: string;
  name: string;
  provider: ModelProvider;
}

const ALL_STAGES = ['source', 'html', 'direct'] as const;

export const SERVER_MODEL_CATALOG = [
  { capabilities: ALL_STAGES, id: 'gpt-5.5', name: 'GPT-5.5', provider: 'chat' },
  { capabilities: ALL_STAGES, id: 'gpt-5.6-low', name: 'GPT-5.6 Sol Min', provider: 'chat' },
  { capabilities: ALL_STAGES, id: 'gpt-5.6-medium', name: 'GPT-5.6 Sol', provider: 'chat' },
  { capabilities: ALL_STAGES, id: 'gpt-5.6-xhigh', name: 'GPT-5.6 Sol Max', provider: 'chat' },
  { capabilities: ALL_STAGES, id: 'gemini-3.5-flash-extra-low', name: 'Gemini 3.5 Flash', provider: 'gemini' },
] as const satisfies readonly ServerModelCatalogEntry[];

const catalogById = new Map<string, ServerModelCatalogEntry>(SERVER_MODEL_CATALOG.map((model) => [model.id, model]));

export const resolveCatalogModel = (id: string, stage?: ModelStage): ServerModelCatalogEntry | undefined => {
  const model = catalogById.get(id);
  return model && (!stage || model.capabilities.includes(stage)) ? model : undefined;
};

export const requireCatalogModel = (id: string, stage?: ModelStage): ServerModelCatalogEntry => {
  const model = resolveCatalogModel(id, stage);
  if (!model) throw new Error(`Unsupported ${stage ? `${stage} ` : ''}model: ${id}`);
  return model;
};

export const configuredModelCatalog = (allowlists: Record<ModelProvider, readonly string[]>) => {
  const allowed = new Set(Object.entries(allowlists).flatMap(([provider, ids]) => ids.map((id) => `${provider}:${id}`)));
  return SERVER_MODEL_CATALOG.filter((model) => allowed.has(`${model.provider}:${model.id}`));
};

export const publicModelCard = ({ capabilities, id, name }: ServerModelCatalogEntry) => ({ capabilities: [...capabilities], id, name });
