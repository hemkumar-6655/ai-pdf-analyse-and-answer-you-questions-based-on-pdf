import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import {
  MAX_FILES_PER_UPLOAD,
  MAX_FILE_SIZE_BYTES,
  UPLOADS_DIR,
  ensureStorageDirs,
} from '../config.ts';
import {
  createDocumentRecord,
  deleteDocumentRecord,
  findCompletedDocumentByHash,
  getDocumentById,
  listDocuments,
  type DocumentRecord,
} from '../database/db.ts';
import {
  hasPdfMagicBytes,
  isPdfExtension,
  resolveConfinedPath,
  sanitizeDisplayFilename,
} from '../lib/validation.ts';
import { processUploadedPdf } from '../services/ingestion.ts';
import { deleteChunksByDocumentId } from '../services/vectorStore.ts';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_UPLOAD,
  },
});

const uploadMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  upload.array('files', MAX_FILES_PER_UPLOAD)(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: `File exceeds the maximum allowed size of ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB.`,
        });
        return;
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        res.status(400).json({
          error: `You can upload up to ${MAX_FILES_PER_UPLOAD} PDF files at a time.`,
        });
        return;
      }
      res.status(400).json({ error: 'Invalid upload request.' });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Could not process the uploaded file.' });
      return;
    }
    next();
  });
};

interface UploadOutcome {
  document?: DocumentRecord;
  duplicate?: boolean;
  filename: string;
  error?: string;
}

router.post('/upload', uploadMiddleware, async (req: Request, res: Response): Promise<void> => {
  ensureStorageDirs();
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  if (files.length === 0) {
    res.status(400).json({ error: 'Please select at least one PDF file to upload.' });
    return;
  }

  const outcomes: UploadOutcome[] = [];

  for (const file of files) {
    const safeDisplayName = sanitizeDisplayFilename(file.originalname);

    if (!isPdfExtension(safeDisplayName)) {
      outcomes.push({
        filename: safeDisplayName,
        error: 'Unsupported file type. Only PDF documents (.pdf) are accepted.',
      });
      continue;
    }

    if (!file.buffer || file.buffer.length === 0) {
      outcomes.push({
        filename: safeDisplayName,
        error: 'The uploaded PDF file is empty (0 bytes).',
      });
      continue;
    }

    if (!hasPdfMagicBytes(file.buffer)) {
      outcomes.push({
        filename: safeDisplayName,
        error: 'Invalid PDF file header. The file may be corrupted or not a real PDF.',
      });
      continue;
    }

    const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const existing = findCompletedDocumentByHash(sha256);
    if (existing) {
      outcomes.push({
        filename: safeDisplayName,
        document: existing,
        duplicate: true,
      });
      continue;
    }

    const docId = crypto.randomUUID();
    const storedFilename = `${docId}.pdf`;
    const filePath = resolveConfinedPath(UPLOADS_DIR, storedFilename);

    try {
      await fs.writeFile(filePath, file.buffer);
      const record = createDocumentRecord({
        id: docId,
        storedFilename,
        originalName: safeDisplayName,
        sizeBytes: file.size,
        sha256,
        status: 'uploading',
        statusLabel: 'Uploading',
      });

      // Kick off real background ingestion pipeline.
      void processUploadedPdf(docId, safeDisplayName, filePath);

      outcomes.push({
        filename: safeDisplayName,
        document: record,
        duplicate: false,
      });
    } catch {
      try {
        await fs.unlink(filePath);
      } catch {
        // Ignore cleanup failure.
      }
      outcomes.push({
        filename: safeDisplayName,
        error: 'Failed to store the uploaded PDF on the server.',
      });
    }
  }

  const anySucceeded = outcomes.some((o) => Boolean(o.document));
  const statusCode = anySucceeded ? 201 : 400;
  res.status(statusCode).json({
    results: outcomes,
    documents: outcomes.filter((o) => o.document).map((o) => o.document!),
  });
});

router.get('/', (_req: Request, res: Response): void => {
  try {
    const docs = listDocuments();
    res.json({ documents: docs });
  } catch {
    res.status(500).json({ error: 'Failed to load documents.' });
  }
});

router.get('/:documentId/status', (req: Request, res: Response): void => {
  const documentId = String(req.params.documentId ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(documentId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const doc = getDocumentById(documentId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.json({
    id: doc.id,
    status: doc.status,
    statusLabel: doc.statusLabel,
    pageCount: doc.pageCount,
    chunkCount: doc.chunkCount,
    errorMessage: doc.errorMessage,
    updatedAt: doc.updatedAt,
  });
});

router.get('/:documentId/file', async (req: Request, res: Response): Promise<void> => {
  const documentId = String(req.params.documentId ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(documentId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const doc = getDocumentById(documentId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  try {
    const filePath = resolveConfinedPath(UPLOADS_DIR, doc.storedFilename);
    await fs.access(filePath);
    const asciiSafeName = doc.originalName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${asciiSafeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  } catch {
    res.status(404).json({ error: 'PDF file is no longer available on disk.' });
  }
});

router.delete('/:documentId', async (req: Request, res: Response): Promise<void> => {
  const documentId = String(req.params.documentId ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(documentId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  const doc = getDocumentById(documentId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  try {
    const removedVectors = deleteChunksByDocumentId(documentId);
    deleteDocumentRecord(documentId);

    try {
      const filePath = resolveConfinedPath(UPLOADS_DIR, doc.storedFilename);
      await fs.unlink(filePath);
    } catch {
      // File may already be missing; ignore.
    }

    res.json({
      deleted: true,
      id: documentId,
      removedVectors,
    });
  } catch {
    res.status(500).json({ error: 'Failed to delete the document and its indexed data.' });
  }
});

export default router;
