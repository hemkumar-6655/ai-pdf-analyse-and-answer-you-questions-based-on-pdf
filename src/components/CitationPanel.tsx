import { ExternalLink, FileText, X } from 'lucide-react';
import type { CitationItem } from '../types';

interface CitationPanelProps {
  open: boolean;
  citations: CitationItem[];
  activeChunkId: string | null;
  onSelectChunk: (chunkId: string) => void;
  onOpenPdfPage: (documentId: string, documentName: string, pageNumber: number) => void;
  onClose: () => void;
}

export function CitationPanel({
  open,
  citations,
  activeChunkId,
  onSelectChunk,
  onOpenPdfPage,
  onClose,
}: CitationPanelProps) {
  if (!open) return null;

  const panelBody = (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0F141F] dark:text-slate-100">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800/80">
        <h2 className="text-sm font-semibold tracking-tight">Source Citations</h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Close source citations panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="scroll-subtle flex-1 overflow-y-auto p-4">
        {citations.length === 0 ? (
          <div className="mt-8 text-center">
            <FileText
              className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
              No citation selected
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Click a citation marker in an answer to inspect the exact retrieved PDF excerpt and page number.
            </p>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Cited PDF excerpts">
            {citations.map((cite) => {
              const isActive = cite.chunkId === activeChunkId;
              return (
                <li
                  key={cite.chunkId}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectChunk(cite.chunkId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectChunk(cite.chunkId);
                    }
                  }}
                  className={`cursor-pointer rounded-lg border p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'border-blue-500 bg-white dark:border-blue-500 dark:bg-slate-900'
                      : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-blue-700 dark:text-blue-400">
                          [{cite.marker}]
                        </span>
                        <span className="truncate" title={cite.documentName}>
                          {cite.documentName}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        Page {cite.pageNumber}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        Similarity {Math.round(cite.score * 100)}%
                      </p>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    “{cite.excerpt}”
                  </p>

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPdfPage(cite.documentId, cite.documentName, cite.pageNumber);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-blue-400 dark:hover:bg-blue-950/60"
                    >
                      <span>Open page {cite.pageNumber}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="hidden h-full w-[340px] shrink-0 border-l border-slate-200 xl:block dark:border-slate-800/80"
        aria-label="Source Citations"
      >
        {panelBody}
      </aside>
      <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
        <div
          className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside
          className="relative z-50 h-full w-[360px] max-w-[92vw] border-l border-slate-200 shadow-xl dark:border-slate-800"
          aria-label="Source Citations"
        >
          {panelBody}
        </aside>
      </div>
    </>
  );
}
