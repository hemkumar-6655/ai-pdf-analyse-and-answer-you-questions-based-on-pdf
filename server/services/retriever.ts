import { DEFAULT_MIN_RELEVANCE, DEFAULT_TOP_K } from '../config.ts';
import { rankChunksBySimilarity, type RankedChunk } from '../lib/vector.ts';
import { generateQueryEmbedding } from './embeddings.ts';
import { loadIndexedChunks } from './vectorStore.ts';

export interface RetrieveOptions {
  query: string;
  documentIds?: string[];
  topK?: number;
  minRelevance?: number;
}

export interface RetrieveResult {
  chunks: RankedChunk[];
  totalSearchedChunks: number;
  highestScore: number;
}

export async function retrieveRelevantChunks(options: RetrieveOptions): Promise<RetrieveResult> {
  const candidates = loadIndexedChunks(options.documentIds);
  if (candidates.length === 0) {
    return {
      chunks: [],
      totalSearchedChunks: 0,
      highestScore: 0,
    };
  }

  const queryEmbedding = await generateQueryEmbedding(options.query);
  const topK = options.topK ?? DEFAULT_TOP_K;
  const minRelevance = options.minRelevance ?? DEFAULT_MIN_RELEVANCE;

  // Measure highest overall similarity for diagnostics without altering threshold behavior.
  const allTop = rankChunksBySimilarity(queryEmbedding, candidates, 1, -1);
  const highestScore = allTop[0]?.score ?? 0;

  const filtered = rankChunksBySimilarity(queryEmbedding, candidates, topK, minRelevance);

  return {
    chunks: filtered,
    totalSearchedChunks: candidates.length,
    highestScore,
  };
}
