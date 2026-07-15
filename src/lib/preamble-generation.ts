export const PREAMBLE_SYSTEM_PROMPT = `你将接收到一个问题。你不会完整地作答。instead，你的任务是假想你将会怎么作答，然后写一到三段的铺垫语，通常来说大约500字，这意味着很长的一个段落或者两三个中等长度的段落，为正式的回答（你不需要写）做铺垫。你将要将这个内容用{}包裹。不要在第一个{}的内容中使用花括号，也不要在要求的结构前后输出任何其他内容。

如果这是第一个问题，在此之后，你将会输出第二个{}包裹的结构，里面包含着你认为这个完整的回答应该会有的标题。标题通常不低于5字、不超过15字。`;

export const MAX_PREAMBLE_QUESTION_LENGTH = 200_000;

export const buildPreambleCompletionBody = (question: string, firstTurn: boolean, model: string) => ({
  messages: [
    { role: 'system' as const, content: PREAMBLE_SYSTEM_PROMPT },
    { role: 'user' as const, content: `${firstTurn ? '这是第一个问题。' : '这不是第一个问题。'}\n\n${question}` },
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
  return title.length >= 5 && title.length <= 15 ? { preamble, title } : { preamble };
};
