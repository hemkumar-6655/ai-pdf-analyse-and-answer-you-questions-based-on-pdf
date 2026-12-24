import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets and try again.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function formatGeminiError(err: unknown, context: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('gemini_api_key is not configured')) {
    return raw;
  }
  if (lower.includes('api_key_invalid') || lower.includes('invalid api key') || lower.includes('permission_denied') || lower.includes('403')) {
    return `${context} failed due to an invalid or unauthorized API key. Please verify GEMINI_API_KEY in Settings > Secrets.`;
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return `${context} hit the API rate limit or quota. Please wait a moment and try again.`;
  }
  if (lower.includes('timeout') || lower.includes('econnreset') || lower.includes('fetch failed')) {
    return `${context} timed out while contacting the AI service. Please try again.`;
  }
  return `${context} failed. Please try again.`;
}
