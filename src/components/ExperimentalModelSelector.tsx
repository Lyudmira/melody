import type { ModelCard, ModelStage } from '@/types';

export const DEFAULT_EXPERIMENTAL_MODEL = 'gemini-3.5-flash-extra-low';

export const FALLBACK_MODEL_CATALOG: ModelCard[] = [{ id: DEFAULT_EXPERIMENTAL_MODEL, label: 'Gemini 3.5 Flash', stages: ['direct', 'html', 'source'] }];

export const modelStages = (model: ModelCard): readonly ModelStage[] => model.stages ?? model.capabilities ?? [];
export const modelLabel = (model: ModelCard) => model.label || model.name || model.id;
export const normalizeModelCatalog = (models: ModelCard[]) => models.map((model) => ({ ...model, label: modelLabel(model), stages: [...modelStages(model)] }));
export const modelsForStage = (models: ModelCard[], stage: ModelStage) => models.filter((model) => modelStages(model).includes(stage));

export const resolveModelId = (models: ModelCard[], stage: ModelStage, selected: string | undefined, fallback: string) => {
  const choices = modelsForStage(models, stage);
  if (selected && choices.some((model) => model.id === selected)) return selected;
  if (choices.some((model) => model.id === fallback)) return fallback;
  return choices[0]?.id || fallback;
};

const StageSelect = ({ disabled, label, models, onChange, value }: { disabled: boolean; label: string; models: ModelCard[]; onChange: (value: string) => void; value: string }) => (
  <label className="modelStage">
    <span>{label}</span>
    <select aria-label={`${label} model`} disabled={disabled || !models.length} onChange={(event) => onChange(event.target.value)} value={value}>
      {!models.length && <option value={value}>Unavailable</option>}
      {models.map((model) => <option key={model.id} value={model.id}>{modelLabel(model)}</option>)}
    </select>
  </label>
);

export default function ExperimentalModelSelector({ direct, disabled, htmlModel, models, onHtmlModelChange, onSourceModelChange, sourceModel }: {
  direct: boolean;
  disabled: boolean;
  htmlModel: string;
  models: ModelCard[];
  onHtmlModelChange: (value: string) => void;
  onSourceModelChange: (value: string) => void;
  sourceModel: string;
}) {
  return <div aria-label="Generation models" className={`experimentalModelSelector ${direct ? 'direct' : ''}`} role="group">
    {!direct && <StageSelect disabled={disabled} label="Source" models={modelsForStage(models, 'source')} onChange={onSourceModelChange} value={sourceModel}/>} 
    <StageSelect disabled={disabled} label="HTML" models={modelsForStage(models, direct ? 'direct' : 'html')} onChange={onHtmlModelChange} value={htmlModel}/>
  </div>;
}
