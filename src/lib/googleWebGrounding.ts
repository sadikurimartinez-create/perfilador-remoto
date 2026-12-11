export interface GoogleWebSource { id: string; title: string; url: string; }
export interface GoogleWebCitation { text: string; sourceIds: string[]; }

/** Provider references support attribution, not factual or geographic corroboration. */
export function normalizeGoogleWebGrounding(raw: any, query: string, acquiredAt = new Date().toISOString()) {
  const candidate = raw?.candidates?.[0];
  const metadata = candidate?.groundingMetadata ?? {};
  const text = (candidate?.content?.parts ?? []).filter((p: any) => p.thought !== true)
    .map((p: any) => typeof p.text === 'string' ? p.text : '').join('');
  const sources: GoogleWebSource[] = [];
  const indexIds = new Map<number, string>();
  const urls = new Map<string, string>();
  let invalidReferences = 0;
  const chunks = Array.isArray(metadata.groundingChunks) ? metadata.groundingChunks : [];
  chunks.forEach((chunk: any, index: number) => {
    try {
      const url = new URL(chunk?.web?.uri);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
      let id = urls.get(url.href);
      if (!id) {
        id = `G${sources.length + 1}`;
        urls.set(url.href, id);
        sources.push({ id, title: typeof chunk.web.title === 'string' ? chunk.web.title : url.hostname, url: url.href });
      }
      indexIds.set(index, id);
    } catch { invalidReferences++; }
  });
  const citations: GoogleWebCitation[] = [];
  for (const support of Array.isArray(metadata.groundingSupports) ? metadata.groundingSupports : []) {
    const indices = support?.groundingChunkIndices;
    if (typeof support?.segment?.text !== 'string' || !support.segment.text.trim() || !text.includes(support.segment.text)
      || !Array.isArray(indices) || !indices.length
      || indices.some((index: any) => !Number.isInteger(index) || !indexIds.has(index))) {
      invalidReferences++; continue;
    }
    citations.push({ text: support.segment.text, sourceIds: [...new Set<string>(indices.map((i: number) => indexIds.get(i)!))] });
  }
  const queries = Array.isArray(metadata.webSearchQueries)
    ? metadata.webSearchQueries.filter((q: unknown): q is string => typeof q === 'string' && !!q.trim()) : [];
  const referenced = new Set(citations.flatMap(c => c.sourceIds));
  const supportedSources = sources.filter(source => referenced.has(source.id));
  const complete = candidate?.finishReason === 'STOP';
  return {
    status: !queries.length || !citations.length || !supportedSources.length ? 'UNVERIFIED'
      : !complete || invalidReferences ? 'PARTIAL' : 'GROUNDED',
    query, acquiredAt, provider: 'VERTEX_AI_GOOGLE_SEARCH', modelVersion: raw?.modelVersion ?? null,
    finishReason: candidate?.finishReason ?? null, queries, sources: supportedSources, citations,
    synthesis: text, invalidReferences, acquisitionMode: 'AI_GENERATED', reviewStatus: 'PENDING_REVIEW',
    spatialStatus: 'TEXTUAL_CONTEXT_NOT_GEOLOCATED', publicationDatesVerified: false,
    searchEntryPoint: typeof metadata.searchEntryPoint?.renderedContent === 'string'
      ? metadata.searchEntryPoint.renderedContent : null,
    limitations: ['Las citas permiten rastrear la síntesis; no corroboran los hechos.',
      'Las menciones territoriales no acreditan ubicación dentro del círculo.',
      'La búsqueda no garantiza exhaustividad. Fechas y duplicados requieren revisión.'],
  };
}
