import { EMBEDDING_MODEL } from '../config.ts';
import { formatGeminiError, getGeminiClient } from './geminiClient.ts';

const EMBED_CONCURRENCY = 5;
const MAX_RETRIES = 3;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function embedSingleWithRetry(text: string): Promise<number[]> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const result = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
      });

      const values = result.embeddings?.[0]?.values;
      if (!Array.isArray(values) || values.length === 0) {
        throw new Error('Embedding service returned an empty vector.');
      }
      return values;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const nonRetryable =
        msg.includes('api_key_invalid') ||
        msg.includes('permission_denied') ||
        msg.includes('not configured') ||
        msg.includes('400') ||
        msg.includes('403');
      if (nonRetryable || attempt === MAX_RETRIES) break;
      await delay(500 * Math.pow(2, attempt - 1));
    }
  }

  throw new Error(formatGeminiError(lastError, 'Embedding generation'));
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const results = new Array<number[]>(texts.length);

  for (let i = 0; i < texts.length; i += EMBED_CONCURRENCY) {
    const slice = texts.slice(i, i + EMBED_CONCURRENCY);
    const batchVectors = await Promise.all(slice.map((t) => embedSingleWithRetry(t)));
    for (let j = 0; j < batchVectors.length; j += 1) {
      results[i + j] = batchVectors[j];
    }
  }

  return results;
}

export async function generateQueryEmbedding(query: string): Promise<number[]> {
  return embedSingleWithRetry(query);
}
