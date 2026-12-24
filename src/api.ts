import type {
  ChatMessageRecord,
  DocumentRecord,
  HealthResponse,
  RagSettings,
  UploadResultItem,
} from './types';

async function readJsonSafe<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    throw new Error('Server returned an empty response.');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Server returned an unexpected response format.');
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Could not reach the backend service.');
  return readJsonSafe<HealthResponse>(res);
}

export async function fetchDocuments(): Promise<DocumentRecord[]> {
  const res = await fetch('/api/documents');
  const data = await readJsonSafe<{ documents?: DocumentRecord[]; error?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? 'Failed to load documents.');
  return data.documents ?? [];
}

export async function uploadPdfFiles(files: File[]): Promise<UploadResultItem[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  const res = await fetch('/api/documents/upload', {
    method: 'POST',
    body: formData,
  });
  const data = await readJsonSafe<{ results?: UploadResultItem[]; error?: string }>(res);
  if (!res.ok && !data.results) {
    throw new Error(data.error ?? 'Failed to upload PDF files.');
  }
  return data.results ?? [];
}

export async function deleteDocument(documentId: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
  });
  const data = await readJsonSafe<{ error?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? 'Failed to delete document.');
}

export async function fetchChatHistory(): Promise<ChatMessageRecord[]> {
  const res = await fetch('/api/chat/history');
  const data = await readJsonSafe<{ messages?: ChatMessageRecord[]; error?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? 'Failed to load chat history.');
  return data.messages ?? [];
}

export async function clearChatHistory(): Promise<void> {
  const res = await fetch('/api/chat/history', {
    method: 'DELETE',
  });
  const data = await readJsonSafe<{ error?: string }>(res);
  if (!res.ok) throw new Error(data.error ?? 'Failed to clear conversation.');
}

export async function sendChatQuestion(
  question: string,
  documentIds: string[] | undefined,
  settings: RagSettings
): Promise<{ userMessage: ChatMessageRecord; assistantMessage: ChatMessageRecord }> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      documentIds,
      topK: settings.topK,
      minRelevance: settings.minRelevance,
    }),
  });
  const data = await readJsonSafe<{
    userMessage?: ChatMessageRecord;
    assistantMessage?: ChatMessageRecord;
    error?: string;
  }>(res);
  if (!res.ok || !data.assistantMessage || !data.userMessage) {
    throw new Error(data.error ?? 'Could not generate an answer. Please try again.');
  }
  return {
    userMessage: data.userMessage,
    assistantMessage: data.assistantMessage,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getDocumentFileUrl(documentId: string, pageNumber?: number): string {
  const base = `/api/documents/${encodeURIComponent(documentId)}/file`;
  return pageNumber && pageNumber > 0 ? `${base}#page=${pageNumber}` : base;
}
