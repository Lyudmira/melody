import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { assessWordsKnown } from '@/lib/word-knowledge';
import { tokenizeWords } from '@/lib/tokenize';
import { getJimmyGatewayConfig } from '@/lib/config';
import { buildFimBatches, buildFimCompletionBody, FIM_MAX_TEXT_LENGTH, isBatchCorrectable, parseFimReplacements, type FimSpan } from '@/lib/fim-correction';

export const runtime = 'nodejs';

interface CorrectBody { knownLanguages?: unknown; language?: unknown; text?: unknown }

/**
 * Post-generation vocabulary correction. Checking whether a word is known is an exact-match
 * lookup, not a semantic retrieval problem: the word-state table is keyed by (account, language,
 * word), so a plain SQL IN-clause batch query is the correct tool for that step. No embedding
 * index or reranker is warranted here — there is no corpus to search semantically, only the set
 * of tokens in this specific document checked for membership in a per-account known-word set,
 * augmented with an A1 baseline and CJK cross-script transfer (see word-knowledge.ts) so a
 * brand-new account is not treated as knowing literally nothing.
 *
 * A full generated answer easily runs to a thousand words or more (see MAX_HTML_SOURCE_LENGTH in
 * html-generation.ts), and for a beginner-level learner a meaningful fraction of those words can
 * be unfamiliar — this is not a handful of spans. Every flagged span is corrected, none are
 * silently dropped; spans are only split into fixed-size batches (FIM_BATCH_SIZE) dispatched in
 * parallel, because asking one model call to track and fill an unbounded number of blanks in a
 * single response degrades reliably, not because spans beyond some count are unimportant. A
 * batch where too high a fraction of its own words are flagged is skipped rather than sent
 * (isBatchCorrectable) — fill-in-the-middle needs surrounding known-vocabulary context to infer
 * from, and a batch with too little of that context left has no well-defined answer to give.
 */
export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: CorrectBody;
  try { body = (await request.json()) as CorrectBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.text !== 'string' || !body.text.trim()) return Response.json({ error: 'text is required' }, { status: 400 });
  if (body.text.length > FIM_MAX_TEXT_LENGTH) return Response.json({ error: 'text is too large' }, { status: 413 });
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (body.knownLanguages !== undefined && (!Array.isArray(body.knownLanguages) || !body.knownLanguages.every((item) => typeof item === 'string'))) return Response.json({ error: 'knownLanguages must be a string array' }, { status: 400 });

  const text = body.text;
  const accountKey = accessIdentity(request.auth).accountKey;
  const words = tokenizeWords(text, body.language);
  const known = await assessWordsKnown(accountKey, body.language, words, (body.knownLanguages as string[] | undefined) || []);

  const flagged = new Set<string>();
  for (const raw of words) {
    const key = raw.trim().toLocaleLowerCase();
    if (!known[raw]) flagged.add(key);
  }
  if (!flagged.size) return Response.json({ corrected: text, flaggedCount: 0 });

  const spans: FimSpan[] = [];
  let cursor = 0;
  for (const raw of words) {
    const key = raw.trim().toLocaleLowerCase();
    const index = text.indexOf(raw, cursor);
    if (index < 0) continue;
    if (flagged.has(key)) spans.push({ end: index + raw.length, start: index, word: raw });
    cursor = index + raw.length;
  }
  if (!spans.length) return Response.json({ corrected: text, flaggedCount: 0 });

  const config = getJimmyGatewayConfig();
  const batches = buildFimBatches(spans);
  let skippedCount = 0;
  const results = await Promise.all(batches.map(async (batch) => {
    if (!isBatchCorrectable(batch.length, words.length)) { skippedCount += batch.length; return batch.map((span) => span.word); }
    const upstream = await fetch(`${config.baseURL}/chat/completions`, {
      body: JSON.stringify(buildFimCompletionBody(text, batch, config.model)),
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      method: 'POST',
      signal: request.signal,
    });
    if (!upstream.ok) return batch.map((span) => span.word);
    const payload = await upstream.json() as { choices?: Array<{ message?: { content?: string } }> };
    const replacements = parseFimReplacements(payload.choices?.[0]?.message?.content || '', batch.length);
    return batch.map((span, index) => replacements[index] || span.word);
  }));
  const replacementByStart = new Map<number, string>();
  batches.forEach((batch, batchIndex) => batch.forEach((span, index) => replacementByStart.set(span.start, results[batchIndex][index])));

  let corrected = '';
  let lastEnd = 0;
  for (const span of spans) {
    corrected += text.slice(lastEnd, span.start);
    corrected += replacementByStart.get(span.start) ?? span.word;
    lastEnd = span.end;
  }
  corrected += text.slice(lastEnd);

  return Response.json({ corrected, flaggedCount: spans.length, skippedCount });
});
