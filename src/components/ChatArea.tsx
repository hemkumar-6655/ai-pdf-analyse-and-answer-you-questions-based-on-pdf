import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  FileUp,
  Loader2,
  Menu,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessageRecord, CitationItem, DocumentRecord } from '../types';
import { MessageBubble } from './MessageBubble';

interface ChatAreaProps {
  documents: DocumentRecord[];
  selectedIds: string[];
  messages: ChatMessageRecord[];
  isSending: boolean;
  isUploading: boolean;
  errorBanner: string | null;
  statusBanner: string | null;
  citationPanelOpen: boolean;
  onDismissError: () => void;
  onDismissStatus: () => void;
  onOpenMobileSidebar: () => void;
  onToggleCitationPanel: () => void;
  onUploadFiles: (files: File[]) => void;
  onSendQuestion: (question: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onSelectCitation: (citation: CitationItem, messageCitations: CitationItem[]) => void;
}

const SUGGESTED_QUESTIONS = [
  'Summarize the key findings across the uploaded documents.',
  'What definitions, rules, or core concepts are explained in these PDFs?',
  'List any numbers, dates, or specific requirements mentioned in the text.',
  'Are there any conflicting statements or missing details across the documents?',
];

export function ChatArea({
  documents,
  selectedIds,
  messages,
  isSending,
  isUploading,
  errorBanner,
  statusBanner,
  citationPanelOpen,
  onDismissError,
  onDismissStatus,
  onOpenMobileSidebar,
  onToggleCitationPanel,
  onUploadFiles,
  onSendQuestion,
  onClearHistory,
  onSelectCitation,
}: ChatAreaProps) {
  const [draft, setDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [isDraggingInline, setIsDraggingInline] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const completedDocs = documents.filter((d) => d.status === 'completed');
  const activeDocs =
    selectedIds.length > 0
      ? completedDocs.filter((d) => selectedIds.includes(d.id))
      : completedDocs;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending || completedDocs.length === 0) return;
    setDraft('');
    await onSendQuestion(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) onUploadFiles(list);
    e.target.value = '';
  };

  const handleDropInline = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingInline(false);
    const list = Array.from(e.dataTransfer.files);
    if (list.length > 0) onUploadFiles(list);
  };

  const scopeLabel =
    completedDocs.length === 0
      ? 'No indexed documents'
      : selectedIds.length === 0 || selectedIds.length === completedDocs.length
      ? `Searching all ${completedDocs.length} ${completedDocs.length === 1 ? 'document' : 'documents'}`
      : activeDocs.length === 1
      ? `Searching ${activeDocs[0].originalName}`
      : `Searching ${activeDocs.length} selected documents`;

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col bg-white dark:bg-[#0B0F17]">
      {/* Minimalist top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-4 sm:px-6 dark:border-slate-800/80">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Open document sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              Grounded Assistant
            </h1>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {scopeLabel}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {messages.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Clear chat?
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    void onClearHistory();
                  }}
                  className="rounded bg-red-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-red-700"
                >
                  Yes
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Clear conversation"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Clear chat</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onToggleCitationPanel}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 ${
              citationPanelOpen
                ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
            aria-label="Toggle source citations panel"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Citations</span>
          </button>
        </div>
      </header>

      {/* Banners */}
      {errorBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800 sm:px-6 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <p className="leading-relaxed">{errorBanner}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="shrink-0 rounded p-0.5 text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50"
            aria-label="Dismiss error message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {statusBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900 sm:px-6 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200"
        >
          <p>{statusBanner}</p>
          <button
            type="button"
            onClick={onDismissStatus}
            className="shrink-0 rounded p-0.5 text-blue-700 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/50"
            aria-label="Dismiss status notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Message stream / Welcome empty state */}
      <div className="scroll-subtle flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col justify-center px-4 py-10 sm:px-6">
            <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              Ask questions grounded in your PDFs.
            </h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              Every answer is generated strictly from retrieved document excerpts with verifiable page citations. If an answer is not present in your files, the assistant says so directly.
            </p>

            {completedDocs.length === 0 ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingInline(true);
                }}
                onDragLeave={() => setIsDraggingInline(false)}
                onDrop={handleDropInline}
                className={`mt-8 rounded-xl border border-dashed p-8 text-center transition-colors ${
                  isDraggingInline
                    ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                    : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-[#0F141F]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label="Browse PDF files"
                />
                <FileUp
                  className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                  Drag and drop PDF files here
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  PDF only · Up to 25 MB per file · Multiple documents supported
                </p>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 dark:focus-visible:ring-offset-[#0F141F]"
                >
                  {isUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>{isUploading ? 'Uploading...' : 'Browse Files'}</span>
                </button>
              </div>
            ) : (
              <div className="mt-8">
                <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Suggested questions
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isSending}
                      onClick={() => void onSendQuestion(q)}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left text-[13px] leading-snug text-slate-700 transition-colors hover:border-blue-300 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300 dark:hover:border-blue-700 dark:hover:text-slate-100"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onSelectCitation={onSelectCitation}
              />
            ))}

            {isSending && (
              <div
                className="flex items-center gap-2.5 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 w-fit dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300"
                role="status"
                aria-live="polite"
              >
                <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                <span>Searching PDFs and generating grounded answer...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800/80 dark:bg-[#0B0F17]">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-slate-300 bg-white p-2 transition-colors focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600 dark:border-slate-700 dark:bg-[#111827] dark:focus-within:border-blue-500 dark:focus-within:ring-blue-500"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={completedDocs.length === 0 || isSending}
            placeholder={
              completedDocs.length === 0
                ? 'Upload a PDF to begin...'
                : 'Ask about your PDFs...'
            }
            aria-label="Ask a question about your uploaded PDFs"
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={completedDocs.length === 0 || isSending || !draft.trim()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-blue-600 dark:hover:bg-blue-500"
            aria-label="Send message"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-slate-400 dark:text-slate-500">
          Answers are grounded strictly in retrieved PDF chunks. Press Enter to send, Shift+Enter for a new line.
        </p>
      </div>
    </main>
  );
}
