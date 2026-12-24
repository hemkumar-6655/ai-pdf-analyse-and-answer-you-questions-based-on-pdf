import crypto from 'node:crypto';
import { getDb } from '../database/db.ts';
import type { TextChunk } from '../lib/chunker.ts';
import type { IndexedChunk } from '../lib/vector.ts';

export function saveDocumentChunks(
  documentId: string,
  chunks: TextChunk[],
  embeddings: number[][]
): void {
  if (chunks.length !== embeddings.length) {
    throw new Error('Chunk count and embedding count do not match.');
  }

  const db = getDb();
  const deleteStmt = db.prepare('DELETE FROM chunks WHERE document_id = ?');
  const insertStmt = db.prepare(
    `INSERT INTO chunks (
      id, document_id, document_name, page_number, chunk_index, content, token_count, embedding_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  db.exec('BEGIN TRANSACTION;');
  try {
    deleteStmt.run(documentId);
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      insertStmt.run(
        crypto.randomUUID(),
        documentId,
        chunk.documentName,
        chunk.pageNumber,
        chunk.chunkIndex,
        chunk.content,
        chunk.tokenCount,
        JSON.stringify(embeddings[i])
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function loadIndexedChunks(documentIds?: string[]): IndexedChunk[] {
  const db = getDb();
  let rows: Array<Record<string, unknown>>;

  if (documentIds && documentIds.length > 0) {
    const placeholders = documentIds.map(() => '?').join(', ');
    rows = db
      .prepare(
        `SELECT c.id, c.document_id, c.document_name, c.page_number, c.chunk_index, c.content, c.token_count, c.embedding_json
         FROM chunks c
         INNER JOIN documents d ON d.id = c.document_id
         WHERE d.status = 'completed' AND c.document_id IN (${placeholders})`
      )
      .all(...documentIds) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare(
        `SELECT c.id, c.document_id, c.document_name, c.page_number, c.chunk_index, c.content, c.token_count, c.embedding_json
         FROM chunks c
         INNER JOIN documents d ON d.id = c.document_id
         WHERE d.status = 'completed'`
      )
      .all() as Array<Record<string, unknown>>;
  }

  const results: IndexedChunk[] = [];
  for (const row of rows) {
    try {
      const embedding = JSON.parse(String(row.embedding_json));
      if (!Array.isArray(embedding) || embedding.length === 0) continue;
      results.push({
        id: String(row.id),
        documentId: String(row.document_id),
        documentName: String(row.document_name),
        pageNumber: Number(row.page_number),
        chunkIndex: Number(row.chunk_index),
        content: String(row.content),
        tokenCount: Number(row.token_count),
        embedding: embedding as number[],
      });
    } catch {
      // Skip any corrupted vector row.
    }
  }
  return results;
}

export function deleteChunksByDocumentId(documentId: string): number {
  const db = getDb();
  const res = db.prepare('DELETE FROM chunks WHERE document_id = ?').run(documentId);
  return Number(res.changes);
}

export function countVectorsForDocument(documentId: string): number {
  const db = getDb();
  const row = db
    .prepare('SELECT COUNT(*) as total FROM chunks WHERE document_id = ?')
    .get(documentId) as { total: number } | undefined;
  return Number(row?.total ?? 0);
}

export function countTotalVectors(): number {
  const db = getDb();
  const row = db
    .prepare('SELECT COUNT(*) as total FROM chunks')
    .get() as { total: number } | undefined;
  return Number(row?.total ?? 0);
}
