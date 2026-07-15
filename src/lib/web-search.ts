export interface SearchResult {
  snippet: string;
  title: string;
  url: string;
}

const decodeHtml = (value: string) => value
  .replaceAll('&amp;', '&')
  .replaceAll('&quot;', '"')
  .replaceAll('&#x27;', "'")
  .replaceAll('&lt;', '<')
  .replaceAll('&gt;', '>');

const stripHtml = (value: string) => decodeHtml(value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

export const searchWeb = async (query: string, signal?: AbortSignal): Promise<SearchResult[]> => {
  const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Melody/0.1; +https://github.com/Lyudmira/melody_early)' },
    signal,
  });
  if (!response.ok) throw new Error(`Web search failed with ${response.status}`);
  const html = await response.text();
  const blocks = html.split('result__body').slice(1, 7);
  return blocks.flatMap((block) => {
    const link = block.match(/result__a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) return [];
    const snippet = block.match(/result__snippet[^>]*>([\s\S]*?)<\/a>|result__snippet[^>]*>([\s\S]*?)<\/div>/);
    let url = decodeHtml(link[1]);
    try {
      const redirect = new URL(url, 'https://duckduckgo.com');
      url = redirect.searchParams.get('uddg') || redirect.href;
    } catch {
      // Keep the original result URL.
    }
    return [{ snippet: stripHtml(snippet?.[1] || snippet?.[2] || ''), title: stripHtml(link[2]), url }];
  });
};

export const searchContext = (query: string, results: SearchResult[]) => [
  `Current web search results for: ${query}`,
  'Use these results as external context. Cite source URLs in a Markdown Sources section. Do not claim access beyond the supplied snippets.',
  ...results.map((result, index) => `${index + 1}. ${result.title}\nURL: ${result.url}\nSnippet: ${result.snippet}`),
].join('\n\n');
