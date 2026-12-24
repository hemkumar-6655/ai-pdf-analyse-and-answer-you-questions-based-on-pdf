export interface PageText {
  pageNumber: number;
  text: string;
}

export interface TextChunk {
  chunkIndex: number;
  documentName: string;
  pageNumber: number;
  content: string;
  tokenCount: number;
}

/**
 * Cleans extracted PDF text by removing null bytes, normalizing line endings,
 * collapsing excessive whitespace, and joining broken hyphenated line breaks.
 */
export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/(\p{L})-\n(\p{L})/gu, '$1$2')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Fast, deterministic token estimate aligned with English prose (~1.3 tokens per word
 * or ~4 characters per token, whichever is more conservative for dense technical text).
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const words = trimmed.split(/\s+/).length;
  const byChars = Math.ceil(trimmed.length / 4);
  const byWords = Math.ceil(words * 1.3);
  return Math.max(byWords, Math.round((byChars + byWords) / 2));
}

function splitIntoUnits(text: string): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const para of paragraphs) {
    if (estimateTokens(para) <= 320) {
      units.push(para);
      continue;
    }
    // Split oversized paragraphs on sentence boundaries.
    const sentences = para.match(/[^.!?\n]+[.!?\n]+|[^.!?\n]+$/g) ?? [para];
    for (const sentence of sentences) {
      const cleaned = sentence.trim();
      if (!cleaned) continue;
      if (estimateTokens(cleaned) <= 320) {
        units.push(cleaned);
      } else {
        // Hard-wrap very long unbroken lines by word window.
        const words = cleaned.split(/\s+/);
        let slice: string[] = [];
        for (const word of words) {
          slice.push(word);
          if (estimateTokens(slice.join(' ')) >= 220) {
            units.push(slice.join(' '));
            slice = [];
          }
        }
        if (slice.length > 0) units.push(slice.join(' '));
      }
    }
  }
  return units;
}

/**
 * Splits per-page PDF text into ~targetTokens chunks with overlapTokens overlap,
 * strictly preserving documentName and exact pageNumber metadata for accurate citations.
 */
export function chunkPages(
  pages: PageText[],
  documentName: string,
  targetTokens = 800,
  overlapTokens = 150
): TextChunk[] {
  const safeTarget = Math.max(120, targetTokens);
  const safeOverlap = Math.min(Math.max(0, overlapTokens), Math.floor(safeTarget / 2));

  const chunks: TextChunk[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const cleaned = cleanExtractedText(page.text);
    if (!cleaned) continue;

    const units = splitIntoUnits(cleaned);
    let currentUnits: string[] = [];
    let currentTokens = 0;

    const flush = (): void => {
      const content = currentUnits.join('\n\n').trim();
      if (!content) return;
      chunks.push({
        chunkIndex,
        documentName,
        pageNumber: page.pageNumber,
        content,
        tokenCount: estimateTokens(content),
      });
      chunkIndex += 1;
    };

    for (const unit of units) {
      const unitTokens = estimateTokens(unit);

      if (currentUnits.length > 0 && currentTokens + unitTokens > safeTarget) {
        flush();

        // Build overlap tail from the end of the previous chunk on this page.
        const overlapUnits: string[] = [];
        let overlapCount = 0;
        for (let i = currentUnits.length - 1; i >= 0; i -= 1) {
          const candidate = currentUnits[i];
          const cTokens = estimateTokens(candidate);
          if (overlapCount > 0 && overlapCount + cTokens > safeOverlap) break;
          overlapUnits.unshift(candidate);
          overlapCount += cTokens;
          if (overlapCount >= safeOverlap) break;
        }

        // If the single overlap unit itself exceeds target space alongside next unit, drop overlap.
        if (overlapCount + unitTokens <= safeTarget) {
          currentUnits = overlapUnits;
          currentTokens = overlapCount;
        } else {
          currentUnits = [];
          currentTokens = 0;
        }
      }

      currentUnits.push(unit);
      currentTokens += unitTokens;
    }

    if (currentUnits.length > 0) {
      // Avoid emitting a tiny orphan chunk that is purely redundant overlap from the prior chunk.
      const lastChunk = chunks[chunks.length - 1];
      const joined = currentUnits.join('\n\n').trim();
      const isSamePageRedundant =
        lastChunk &&
        lastChunk.pageNumber === page.pageNumber &&
        lastChunk.content.endsWith(joined);
      if (!isSamePageRedundant && joined) {
        flush();
      }
    }
  }

  return chunks;
}
