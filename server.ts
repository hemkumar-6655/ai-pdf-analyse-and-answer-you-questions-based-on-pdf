import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import { ensureStorageDirs } from './server/config.ts';
import { getDb, listDocuments } from './server/database/db.ts';
import documentsRouter from './server/routes/documents.ts';
import chatRouter from './server/routes/chat.ts';
import { isGeminiConfigured } from './server/services/geminiClient.ts';
import { countTotalVectors } from './server/services/vectorStore.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  ensureStorageDirs();
  getDb();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    try {
      const docs = listDocuments();
      res.json({
        status: 'ok',
        aiConfigured: isGeminiConfigured(),
        documentCount: docs.filter((d) => d.status === 'completed').length,
        vectorCount: countTotalVectors(),
      });
    } catch {
      res.status(500).json({ status: 'error' });
    }
  });

  app.use('/api/documents', documentsRouter);
  app.use('/api/chat', chatRouter);

  // Return clean JSON for unknown /api routes.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global error handler — never expose internal stack traces or secrets.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const isJsonSyntaxError =
      err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400;
    if (isJsonSyntaxError) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('[server] unhandled error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDF Intelligence server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[server] failed to start:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
