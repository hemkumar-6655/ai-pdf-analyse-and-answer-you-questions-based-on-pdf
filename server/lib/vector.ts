export interface IndexedChunk {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  embedding: number[];
}

export interface RankedChunk {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenCount: number;
  score: number;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function rankChunksBySimilarity(
  queryEmbedding: number[],
  candidates: IndexedChunk[],
  topK = 5,
  minRelevance = 0.28
): RankedChunk[] {
  const safeTopK = Math.max(1, Math.min(20, Math.floor(topK)));
  const scored: RankedChunk[] = [];

  for (const chunk of candidates) {
    const score = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (score >= minRelevance) {
      scored.push({
        id: chunk.id,
        documentId: chunk.documentId,
        documentName: chunk.documentName,
        pageNumber: chunk.pageNumber,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        tokenCount: chunk.tokenCount,
        score: Number(score.toFixed(4)),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, safeTopK);
}

/**
 * Extracts only the [S1], [S2], ... citation markers actually referenced by the LLM answer
 * so we never display unused chunks as citations.
 */
export function extractCitedMarkers(answerText: string, maxIndex: number): number[] {
  const regex = /\[S(\d+)\]/gi;
  const used = new Set<number>();
  let match: RegExpExecArray | null = regex.exec(answerText);
  while (match !== null) {
    const idx = Number.parseInt(match[1], 10);
    if (Number.isFinite(idx) && idx >= 1 && idx <= maxIndex) {
      used.add(idx);
    }
    match = regex.exec(answerText);
  }
  return Array.from(used).sort((a, b) => a - b);
}

export function escapeXmlContent(value: string): string {
  return value.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
