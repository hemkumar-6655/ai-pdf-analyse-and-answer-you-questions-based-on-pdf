import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageText } from '../lib/chunker.ts';

export class PdfExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfExtractionError';
  }
}

export interface ExtractedPdfResult {
  pageCount: number;
  pages: PageText[];
  totalCharacters: number;
}

interface TextItemLike {
  str?: string;
  hasEOL?: boolean;
}

export async function extractPdfPages(buffer: Uint8Array): Promise<ExtractedPdfResult> {
  if (!buffer || buffer.length === 0) {
    throw new PdfExtractionError('The uploaded PDF file is empty.');
  }

  let loadingTask: ReturnType<typeof getDocument> | null = null;
  try {
    loadingTask = getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });

    const pdfDoc = await loadingTask.promise;
    const pageCount = pdfDoc.numPages;

    if (!pageCount || pageCount < 1) {
      throw new PdfExtractionError('The PDF document contains no readable pages.');
    }

    const pages: PageText[] = [];
    let totalCharacters = 0;

    for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const parts: string[] = [];

      for (const rawItem of textContent.items as TextItemLike[]) {
        if (typeof rawItem.str !== 'string') continue;
        parts.push(rawItem.str);
        parts.push(rawItem.hasEOL ? '\n' : ' ');
      }

      const text = parts.join('').replace(/[ \t]+\n/g, '\n').trim();
      totalCharacters += text.length;
      if (text.length > 0) {
        pages.push({ pageNumber: pageNum, text });
      }
      page.cleanup();
    }

    await loadingTask.destroy();
    loadingTask = null;

    if (pages.length === 0 || totalCharacters < 10) {
      throw new PdfExtractionError(
        'No extractable text was found in this PDF. It may be empty or contain only scanned images.'
      );
    }

    return {
      pageCount,
      pages,
      totalCharacters,
    };
  } catch (err) {
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {
        // Ignore cleanup errors on failed documents.
      }
    }
    if (err instanceof PdfExtractionError) {
      throw err;
    }

    const name = err instanceof Error ? err.name : '';
    const message = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();

    if (name === 'PasswordException' || message.includes('password') || message.includes('encrypted')) {
      throw new PdfExtractionError(
        'This PDF is password-protected or encrypted. Please upload an unlocked PDF.'
      );
    }
    if (
      name === 'InvalidPDFException' ||
      message.includes('invalid pdf') ||
      message.includes('corrupt') ||
      message.includes('xref') ||
      message.includes('bad end offset') ||
      message.includes('unexpected end')
    ) {
      throw new PdfExtractionError(
        'This PDF appears to be corrupted or unreadable. Please verify the file and upload it again.'
      );
    }
    throw new PdfExtractionError(
      'Unable to read this PDF document. Ensure it is a valid, unencrypted PDF containing selectable text.'
    );
  }
}
