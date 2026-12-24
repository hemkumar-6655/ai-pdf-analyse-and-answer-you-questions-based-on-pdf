import fs from 'node:fs/promises';
import { CHUNK_OVERLAP_TOKENS, CHUNK_TARGET_TOKENS } from '../config.ts';
import { updateDocumentStatus } from '../database/db.ts';
import { chunkPages } from '../lib/chunker.ts';
import { generateEmbeddings } from './embeddings.ts';
import { extractPdfPages, PdfExtractionError } from './pdfProcessor.ts';
import { saveDocumentChunks } from './vectorStore.ts';

export async function processUploadedPdf(
  documentId: string,
  originalName: string,
  filePath: string
): Promise<void> {
  try {
    // Stage 1: Extracting text
    updateDocumentStatus(documentId, 'extracting', 'Extracting text');
    const fileBuffer = await fs.readFile(filePath);
    const extracted = await extractPdfPages(fileBuffer);

    // Stage 2: Creating chunks (~800 tokens, 150 overlap)
    updateDocumentStatus(documentId, 'chunking', 'Creating chunks', {
      pageCount: extracted.pageCount,
    });
    const chunks = chunkPages(
      extracted.pages,
      originalName,
      CHUNK_TARGET_TOKENS,
      CHUNK_OVERLAP_TOKENS
    );

    if (chunks.length === 0) {
      throw new PdfExtractionError(
        'No meaningful text chunks could be created from this PDF.'
      );
    }

    // Stage 3: Generating embeddings via Gemini
    updateDocumentStatus(documentId, 'embedding', `Generating embeddings (${chunks.length} chunks)`, {
      pageCount: extracted.pageCount,
    });
    const embeddings = await generateEmbeddings(chunks.map((c) => c.content));

    // Stage 4: Persist vectors and mark completed
    saveDocumentChunks(documentId, chunks, embeddings);
    updateDocumentStatus(documentId, 'completed', 'Indexing completed', {
      pageCount: extracted.pageCount,
      chunkCount: chunks.length,
      errorMessage: null,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'An unexpected error occurred while processing this PDF.';
    updateDocumentStatus(documentId, 'error', 'Processing failed', {
      errorMessage: message,
    });
  }
}
