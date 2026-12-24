import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import {
  DEFAULT_MIN_RELEVANCE,
  DEFAULT_TOP_K,
  MAX_QUESTION_LENGTH,
  NOT_FOUND_MESSAGE,
} from '../config.ts';
import {
  clearChatMessages,
  deleteChatMessageById,
  insertChatMessage,
  listChatMessages,
  listDocuments,
} from '../database/db.ts';
import { sanitizeDocumentIds, validateChatQuestion } from '../lib/validation.ts';
import { generateRagAnswer } from '../services/llmService.ts';
import { retrieveRelevantChunks } from '../services/retriever.ts';

const router = express.Router();

router.get('/history', (_req: Request, res: Response): void => {
  try {
    const messages = listChatMessages();
    res.json({ messages });
  } catch {
    res.status(500).json({ error: 'Failed to load chat history.' });
  }
});

router.delete('/history', (_req: Request, res: Response): void => {
  try {
    clearChatMessages();
    res.json({ cleared: true });
  } catch {
    res.status(500).json({ error: 'Failed to clear chat history.' });
  }
});

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const validation = validateChatQuestion(body.question, MAX_QUESTION_LENGTH);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const question = validation.question;
  const documentIds = sanitizeDocumentIds(body.documentIds);
  const rawMinRel = Number(body.minRelevance);
  const minRelevance =
    Number.isFinite(rawMinRel) && rawMinRel >= 0 && rawMinRel <= 0.95
      ? rawMinRel
      : DEFAULT_MIN_RELEVANCE;
  const rawTopK = Number(body.topK);
  const topK =
    Number.isFinite(rawTopK) && rawTopK >= 1 && rawTopK <= 12
      ? Math.floor(rawTopK)
      : DEFAULT_TOP_K;

  const completedDocs = listDocuments().filter((d) => d.status === 'completed');
  if (completedDocs.length === 0) {
    res.status(400).json({
      error: 'Please upload and finish indexing at least one PDF document before asking questions.',
    });
    return;
  }

  const history = listChatMessages();
  const userMessage = insertChatMessage({
    id: crypto.randomUUID(),
    role: 'user',
    content: question,
  });

  try {
    const retrieval = await retrieveRelevantChunks({
      query: question,
      documentIds,
      topK,
      minRelevance,
    });

    if (retrieval.chunks.length === 0) {
      const assistantMessage = insertChatMessage({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: NOT_FOUND_MESSAGE,
        citations: [],
        retrievedCount: 0,
        notFound: true,
      });
      res.json({
        userMessage,
        assistantMessage,
        totalSearchedChunks: retrieval.totalSearchedChunks,
      });
      return;
    }

    const generated = await generateRagAnswer({
      question,
      chunks: retrieval.chunks,
      history,
    });

    const assistantMessage = insertChatMessage({
      id: crypto.randomUUID(),
      role: 'assistant',
      content: generated.answer,
      citations: generated.citations,
      retrievedCount: retrieval.chunks.length,
      notFound: generated.notFound,
    });

    res.json({
      userMessage,
      assistantMessage,
      totalSearchedChunks: retrieval.totalSearchedChunks,
    });
  } catch (err) {
    const safeMessage =
      err instanceof Error
        ? err.message
        : 'Unable to generate an answer right now. Please try again.';
    deleteChatMessageById(userMessage.id);
    res.status(502).json({
      error: safeMessage,
    });
  }
});

export default router;
