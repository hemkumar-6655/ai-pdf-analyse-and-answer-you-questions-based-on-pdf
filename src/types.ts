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

export interface UploadResultItem {
  filename: string;
  document?: DocumentRecord;
  duplicate?: boolean;
  error?: string;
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

export interface RagSettings {
  topK: number;
  minRelevance: number;
}

export interface HealthResponse {
  status: string;
  aiConfigured: boolean;
  documentCount: number;
  vectorCount: number;
}
