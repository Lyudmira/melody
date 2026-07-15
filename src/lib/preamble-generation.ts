const PREAMBLE_PROMPT_BASE = `你将要收到一个问题。另一个模型正在就这个问题展开详细的解读。你的任务很简单：为一个很长的回答写一到三段的铺垫语，通常来说大约500字，这意味着很长的一个段落或者两三个中等长度的段落，为那个模型的回答做铺垫。不要透露那个模型会做什么，也不要试图约束那个模型，说出“如果要详细的xxx的话那么应该xxx”的话。输出里面就好像你的唯一的任务是写一个优雅的引入给你的观众，或者一个短短的序章。`;

export const PREAMBLE_SYSTEM_PROMPT = `${PREAMBLE_PROMPT_BASE}

将铺垫语放在一个{}中。不要在{}的内容中使用花括号。`;

export const FIRST_TURN_PREAMBLE_SYSTEM_PROMPT = `${PREAMBLE_PROMPT_BASE}

将铺垫语放在第一个{}中。不要在第一个{}的内容中使用花括号。在此之后，输出第二个{}，其中是你认为那个完整回答应该使用的标题。`;

export const MAX_PREAMBLE_QUESTION_LENGTH = 200_000;

export const buildPreambleCompletionBody = (question: string, firstTurn: boolean, model: string) => ({
  messages: [
    { role: 'system' as const, content: firstTurn ? FIRST_TURN_PREAMBLE_SYSTEM_PROMPT : PREAMBLE_SYSTEM_PROMPT },
    { role: 'user' as const, content: question },
  ],
  model,
  reasoning_effort: 'none',
  store: false,
  stream: true,
});

export interface PreambleEnvelope { preamble: string; title?: string }

export const parsePreambleEnvelope = (content: string, firstTurn: boolean): PreambleEnvelope => {
  const firstOpen = content.indexOf('{');
  if (firstOpen < 0) return { preamble: '' };
  const firstClose = content.indexOf('}', firstOpen + 1);
  const preamble = content.slice(firstOpen + 1, firstClose < 0 ? undefined : firstClose).trim();
  if (!firstTurn || firstClose < 0) return { preamble };
  const secondOpen = content.indexOf('{', firstClose + 1);
  if (secondOpen < 0) return { preamble };
  const secondClose = content.indexOf('}', secondOpen + 1);
  if (secondClose < 0) return { preamble };
  const title = content.slice(secondOpen + 1, secondClose).replace(/\s+/g, ' ').trim();
  return title ? { preamble, title } : { preamble };
};
