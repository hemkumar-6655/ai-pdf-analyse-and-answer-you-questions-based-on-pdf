import { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { getDocumentFileUrl } from '../api';

interface PdfViewerModalProps {
  documentId: string;
  documentName: string;
  pageNumber?: number;
  onClose: () => void;
}

export function PdfViewerModal({
  documentId,
  documentName,
  pageNumber,
  onClose,
}: PdfViewerModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const viewerUrl = getDocumentFileUrl(documentId, pageNumber);
  const downloadUrl = getDocumentFileUrl(documentId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Preview: ${documentName}`}
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0F141F]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {documentName}
              {pageNumber ? (
                <span className="ml-2 font-normal text-slate-500 tabular-nums dark:text-slate-400">
                  · Page {pageNumber}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={downloadUrl}
              download={documentName}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Close PDF preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <iframe
          src={viewerUrl}
          title={documentName}
          className="h-full w-full flex-1 bg-slate-100 dark:bg-slate-950"
        />
      </div>
    </div>
  );
}
