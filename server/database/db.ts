import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, ensureStorageDirs } from '../config.ts';

export type DocumentStatus =
  | 'uploading'
  | 'extracting'
  | 'chunking'
  | 'embedding'
  | 'completed'
  | 'error';

export interface DocumentRecord {
  id: string;
  storedFilename: string;
  originalName: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number;
  chunkCount: number;
  status: DocumentStatus;
  statusLabel: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CitationItem {
  marker: string;
  chunkId: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
  score: number;
  excerpt: string;
}

export interface ChatMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: CitationItem[];
  retrievedCount: number;
  notFound: boolean;
  createdAt: string;
}

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureStorageDirs();
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      stored_filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      page_count INTEGER NOT NULL DEFAULT 0,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      status_label TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_documents_sha256 ON documents(sha256);

    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      document_name TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      token_count INTEGER NOT NULL,
      embedding_json TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chunks_document_id ON chunks(document_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      citations_json TEXT NOT NULL DEFAULT '[]',
      retrieved_count INTEGER NOT NULL DEFAULT 0,
      not_found INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
  dbInstance = db;
  return db;
}

function mapDocumentRow(row: Record<string, unknown>): DocumentRecord {
  return {
    id: String(row.id),
    storedFilename: String(row.stored_filename),
    originalName: String(row.original_name),
    sizeBytes: Number(row.size_bytes),
    sha256: String(row.sha256),
    pageCount: Number(row.page_count),
    chunkCount: Number(row.chunk_count),
    status: String(row.status) as DocumentStatus,
    statusLabel: String(row.status_label),
    errorMessage: row.error_message === null || row.error_message === undefined ? null : String(row.error_message),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listDocuments(): DocumentRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM documents ORDER BY created_at DESC')
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapDocumentRow);
}

export function getDocumentById(id: string): DocumentRecord | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM documents WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapDocumentRow(row) : null;
}

export function findCompletedDocumentByHash(sha256: string): DocumentRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM documents WHERE sha256 = ? AND status = 'completed' LIMIT 1")
    .get(sha256) as Record<string, unknown> | undefined;
  return row ? mapDocumentRow(row) : null;
}

export function createDocumentRecord(doc: {
  id: string;
  storedFilename: string;
  originalName: string;
  sizeBytes: number;
  sha256: string;
  status: DocumentStatus;
  statusLabel: string;
}): DocumentRecord {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO documents (
      id, stored_filename, original_name, size_bytes, sha256,
      page_count, chunk_count, status, status_label, error_message,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, NULL, ?, ?)`
  ).run(
    doc.id,
    doc.storedFilename,
    doc.originalName,
    doc.sizeBytes,
    doc.sha256,
    doc.status,
    doc.statusLabel,
    now,
    now
  );
  return getDocumentById(doc.id)!;
}

export function updateDocumentStatus(
  id: string,
  status: DocumentStatus,
  statusLabel: string,
  extra?: { pageCount?: number; chunkCount?: number; errorMessage?: string | null }
): void {
  const db = getDb();
  const now = new Date().toISOString();
  if (extra?.pageCount !== undefined && extra?.chunkCount !== undefined) {
    db.prepare(
      `UPDATE documents
       SET status = ?, status_label = ?, page_count = ?, chunk_count = ?, error_message = ?, updated_at = ?
       WHERE id = ?`
    ).run(status, statusLabel, extra.pageCount, extra.chunkCount, extra.errorMessage ?? null, now, id);
  } else if (extra?.pageCount !== undefined) {
    db.prepare(
      `UPDATE documents
       SET status = ?, status_label = ?, page_count = ?, error_message = ?, updated_at = ?
       WHERE id = ?`
    ).run(status, statusLabel, extra.pageCount, extra.errorMessage ?? null, now, id);
  } else {
    db.prepare(
      `UPDATE documents
       SET status = ?, status_label = ?, error_message = ?, updated_at = ?
       WHERE id = ?`
    ).run(status, statusLabel, extra?.errorMessage ?? null, now, id);
  }
}

export function deleteDocumentRecord(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function listChatMessages(): ChatMessageRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM messages ORDER BY created_at ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((row) => {
    let citations: CitationItem[] = [];
    try {
      const parsed = JSON.parse(String(row.citations_json ?? '[]'));
      if (Array.isArray(parsed)) citations = parsed as CitationItem[];
    } catch {
      citations = [];
    }
    return {
      id: String(row.id),
      role: String(row.role) === 'user' ? 'user' : 'assistant',
      content: String(row.content),
      citations,
      retrievedCount: Number(row.retrieved_count ?? 0),
      notFound: Number(row.not_found ?? 0) === 1,
      createdAt: String(row.created_at),
    };
  });
}

export function insertChatMessage(msg: {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: CitationItem[];
  retrievedCount?: number;
  notFound?: boolean;
}): ChatMessageRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const citations = msg.citations ?? [];
  const retrievedCount = msg.retrievedCount ?? 0;
  const notFound = msg.notFound ?? false;
  db.prepare(
    `INSERT INTO messages (id, role, content, citations_json, retrieved_count, not_found, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    msg.id,
    msg.role,
    msg.content,
    JSON.stringify(citations),
    retrievedCount,
    notFound ? 1 : 0,
    now
  );
  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    citations,
    retrievedCount,
    notFound,
    createdAt: now,
  };
}

export function clearChatMessages(): void {
  const db = getDb();
  db.prepare('DELETE FROM messages').run();
}

export function deleteChatMessageById(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM messages WHERE id = ?').run(id);
}
