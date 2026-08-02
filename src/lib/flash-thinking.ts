export const FLASH_THINKING_SYSTEM_INSTRUCTION = 'Skip the thinking step and answer the question as fast as possible. --thinking_bugdet 0';

export const injectFlashThinkingInstruction = (systemPrompt: string, model: string) => model.toLocaleLowerCase().includes('flash')
  ? `${systemPrompt}\n\n${FLASH_THINKING_SYSTEM_INSTRUCTION}`
  : systemPrompt;
