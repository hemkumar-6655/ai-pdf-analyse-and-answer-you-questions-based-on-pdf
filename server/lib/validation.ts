import path from 'node:path';

export function hasPdfMagicBytes(buffer: Uint8Array): boolean {
  if (buffer.length < 5) return false;
  // Standard PDF files begin with "%PDF-" (0x25 0x50 0x44 0x46 0x2D),
  // occasionally preceded by whitespace or a BOM within the first 1024 bytes.
  const limit = Math.min(buffer.length - 4, 1024);
  for (let i = 0; i <= limit; i += 1) {
    if (
      buffer[i] === 0x25 &&
      buffer[i + 1] === 0x50 &&
      buffer[i + 2] === 0x44 &&
      buffer[i + 3] === 0x46 &&
      buffer[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

export function isPdfExtension(filename: string): boolean {
  return filename.trim().toLowerCase().endsWith('.pdf');
}

export function sanitizeDisplayFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? 'document.pdf';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"|?*]/g, '_')
    .trim();
  if (!cleaned) return 'document.pdf';
  return cleaned.length > 180 ? `${cleaned.slice(0, 176)}.pdf` : cleaned;
}

export function resolveConfinedPath(baseDir: string, fileName: string): string {
  const safeBase = path.resolve(baseDir);
  if (!fileName || fileName.includes('\0') || fileName.includes('/') || fileName.includes('\\')) {
    throw new Error('Invalid file identifier.');
  }
  const resolved = path.resolve(safeBase, fileName);
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Path traversal rejected.');
  }
  return resolved;
}

export function validateChatQuestion(input: unknown, maxLength = 2000): { ok: true; question: string } | { ok: false; error: string } {
  if (typeof input !== 'string') {
    return { ok: false, error: 'Question must be a text string.' };
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a question.' };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `Question must be ${maxLength} characters or fewer.` };
  }
  return { ok: true, question: trimmed };
}

export function sanitizeDocumentIds(input: unknown): string[] | undefined {
  if (input === undefined || input === null) return undefined;
  if (!Array.isArray(input)) return undefined;
  const ids = input
    .filter((id): id is string => typeof id === 'string')
    .map((id) => id.trim())
    .filter((id) => /^[a-zA-Z0-9_-]{8,80}$/.test(id));
  return ids.length > 0 ? Array.from(new Set(ids)) : undefined;
}
