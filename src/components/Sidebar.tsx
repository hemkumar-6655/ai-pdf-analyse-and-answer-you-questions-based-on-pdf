import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  FileText,
  Loader2,
  Moon,
  Settings,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatFileSize } from '../api';
import type { DocumentRecord } from '../types';

interface SidebarProps {
  documents: DocumentRecord[];
  selectedIds: string[];
  onToggleSelect: (documentId: string) => void;
  onSelectAll: () => void;
  onUploadFiles: (files: File[]) => void;
  onDeleteDocument: (documentId: string) => Promise<void>;
  onPreviewDocument: (doc: DocumentRecord) => void;
  isUploading: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PROCESSING_STAGES = new Set(['uploading', 'extracting', 'chunking', 'embedding']);

export function Sidebar({
  documents,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onUploadFiles,
  onDeleteDocument,
  onPreviewDocument,
  isUploading,
  isDark,
  onToggleTheme,
  onOpenSettings,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const completedDocs = documents.filter((d) => d.status === 'completed');
  const allSelected =
    completedDocs.length > 0 &&
    (selectedIds.length === 0 || selectedIds.length === completedDocs.length);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) {
      onUploadFiles(list);
    }
    e.target.value = '';
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteDocument(id);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0F141F] dark:text-slate-100">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-700 text-white dark:bg-blue-600">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="truncate text-sm font-semibold tracking-tight whitespace-nowrap">
            PDF Intelligence
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Close document sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Upload control */}
      <div className="shrink-0 p-4 pb-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Upload PDF files"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500 dark:focus-visible:ring-offset-[#0F141F]"
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isUploading ? 'Uploading...' : 'Upload PDF'}</span>
        </button>
      </div>

      {/* Scope header */}
      <div className="flex shrink-0 items-center justify-between px-4 pb-2 pt-1">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Documents ({documents.length})
        </span>
        {completedDocs.length > 1 && (
          <button
            type="button"
            onClick={onSelectAll}
            className="text-xs font-medium text-blue-700 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded whitespace-nowrap dark:text-blue-400"
          >
            {allSelected ? 'Search all active' : 'Select all'}
          </button>
        )}
      </div>

      {/* Document list */}
      <div className="scroll-subtle flex-1 overflow-y-auto px-3 pb-4">
        {documents.length === 0 ? (
          <div className="mt-6 px-2 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No PDFs uploaded
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Upload one or more PDF files to index their contents for grounded Q&amp;A.
            </p>
          </div>
        ) : (
          <ul className="space-y-1" aria-label="Uploaded PDF documents">
            {documents.map((doc) => {
              const isCompleted = doc.status === 'completed';
              const isProcessing = PROCESSING_STAGES.has(doc.status);
              const isError = doc.status === 'error';
              const isChecked =
                isCompleted &&
                (selectedIds.length === 0 || selectedIds.includes(doc.id));
              const isConfirming = confirmDeleteId === doc.id;

              return (
                <li
                  key={doc.id}
                  className={`group rounded-lg border px-2.5 py-2.5 transition-colors ${
                    isChecked
                      ? 'border-blue-200 bg-white dark:border-blue-900/70 dark:bg-slate-900/80'
                      : 'border-transparent bg-transparent hover:border-slate-200 hover:bg-white/70 dark:hover:border-slate-800 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {isCompleted ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        aria-label={`Include ${doc.originalName} in search`}
                        onClick={() => onToggleSelect(doc.id)}
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isChecked
                            ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-500 dark:bg-blue-500'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                        }`}
                      >
                        {isChecked && <Check className="h-3 w-3 stroke-[2.5]" />}
                      </button>
                    ) : isProcessing ? (
                      <Loader2
                        className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-blue-600 dark:text-blue-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                        aria-hidden="true"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-[13px] font-medium leading-snug text-slate-900 dark:text-slate-100"
                        title={doc.originalName}
                      >
                        {doc.originalName}
                      </p>

                      {/* Clean unboxed metadata */}
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        <span>{formatFileSize(doc.sizeBytes)}</span>
                        {isCompleted && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {doc.chunkCount} {doc.chunkCount === 1 ? 'chunk' : 'chunks'}
                            </span>
                          </>
                        )}
                      </p>

                      {/* Real status label */}
                      {isProcessing && (
                        <p className="mt-1 text-[11px] font-medium text-blue-700 dark:text-blue-400">
                          {doc.statusLabel}
                        </p>
                      )}
                      {isCompleted && (
                        <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                          Indexing completed
                        </p>
                      )}
                      {isError && (
                        <p className="mt-1 text-[11px] leading-snug text-red-700 dark:text-red-400">
                          {doc.errorMessage ?? 'Processing failed'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Row actions */}
                  <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5 dark:border-slate-800/70">
                    {isConfirming ? (
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-600 dark:text-slate-400">
                          Remove PDF &amp; vectors?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === doc.id}
                            onClick={() => void handleConfirmDelete(doc.id)}
                            className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {deletingId === doc.id ? 'Removing...' : 'Remove'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {isCompleted && (
                          <button
                            type="button"
                            onClick={() => onPreviewDocument(doc)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-label={`View ${doc.originalName}`}
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>View</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                          aria-label={`Delete ${doc.originalName}`}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex shrink-0 items-center justify-between border-t border-slate-200 px-3 py-2.5 dark:border-slate-800/80">
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {isDark ? (
            <>
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dark</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className="hidden h-full w-[280px] shrink-0 border-r border-slate-200 lg:block dark:border-slate-800/80"
        aria-label="Document Library"
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            className="relative z-50 h-full w-[290px] max-w-[85vw] border-r border-slate-200 shadow-xl dark:border-slate-800"
            aria-label="Document Library"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
