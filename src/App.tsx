import { useCallback, useEffect, useState } from 'react';
import { FileUp } from 'lucide-react';
import {
  clearChatHistory,
  deleteDocument,
  fetchChatHistory,
  fetchDocuments,
  sendChatQuestion,
  uploadPdfFiles,
} from './api';
import { ChatArea } from './components/ChatArea';
import { CitationPanel } from './components/CitationPanel';
import { PdfViewerModal } from './components/PdfViewerModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import type {
  ChatMessageRecord,
  CitationItem,
  DocumentRecord,
  RagSettings,
} from './types';

const PROCESSING_STAGES = new Set(['uploading', 'extracting', 'chunking', 'embedding']);
const DEFAULT_SETTINGS: RagSettings = { topK: 5, minRelevance: 0.55 };

function loadStoredSettings(): RagSettings {
  try {
    const raw = localStorage.getItem('pdf-intel-settings');
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RagSettings>;
    const topK =
      typeof parsed.topK === 'number' && parsed.topK >= 1 && parsed.topK <= 10
        ? Math.round(parsed.topK)
        : DEFAULT_SETTINGS.topK;
    const minRelevance =
      typeof parsed.minRelevance === 'number' &&
      parsed.minRelevance >= 0.3 &&
      parsed.minRelevance <= 0.9
        ? parsed.minRelevance
        : DEFAULT_SETTINGS.minRelevance;
    return { topK, minRelevance };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<RagSettings>(loadStoredSettings);
  const [citationPanelOpen, setCitationPanelOpen] = useState(false);
  const [panelCitations, setPanelCitations] = useState<CitationItem[]>([]);
  const [activeChunkId, setActiveChunkId] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{
    documentId: string;
    documentName: string;
    pageNumber?: number;
  } | null>(null);
  const [dragDepth, setDragDepth] = useState(0);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('pdf-intel-theme', next ? 'dark' : 'light');
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const handleUpdateSettings = useCallback((next: RagSettings) => {
    setSettings(next);
    try {
      localStorage.setItem('pdf-intel-settings', JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    const docs = await fetchDocuments();
    setDocuments(docs);
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(docs.filter((d) => d.status === 'completed').map((d) => d.id));
      return prev.filter((id) => validIds.has(id));
    });
  }, []);

  // Initial data load from SQLite backend.
  useEffect(() => {
    void (async () => {
      try {
        const [docs, history] = await Promise.all([
          fetchDocuments(),
          fetchChatHistory(),
        ]);
        setDocuments(docs);
        setMessages(history);
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Unable to connect to the backend.'
        );
      }
    })();
  }, []);

  // Poll while any document is actively processing through extraction/chunking/embedding.
  const hasProcessingDocs = documents.some((d) => PROCESSING_STAGES.has(d.status));
  useEffect(() => {
    if (!hasProcessingDocs) return;
    const timer = window.setInterval(() => {
      void refreshDocuments().catch(() => {
        // Keep polling gracefully on transient failures.
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [hasProcessingDocs, refreshDocuments]);

  const handleUploadFiles = useCallback(
    async (files: File[]) => {
      setErrorBanner(null);
      setStatusBanner(null);
      setIsUploading(true);
      try {
        const results = await uploadPdfFiles(files);
        const errors: string[] = [];
        let duplicateCount = 0;
        let startedCount = 0;

        for (const item of results) {
          if (item.error) {
            errors.push(`${item.filename}: ${item.error}`);
          } else if (item.duplicate) {
            duplicateCount += 1;
          } else if (item.document) {
            startedCount += 1;
          }
        }

        await refreshDocuments();

        if (errors.length > 0) {
          setErrorBanner(errors.join(' '));
        }
        if (duplicateCount > 0 && startedCount === 0) {
          setStatusBanner(
            duplicateCount === 1
              ? 'This PDF is already indexed with identical content. Skipped reprocessing.'
              : `${duplicateCount} PDFs are already indexed with identical content. Skipped reprocessing.`
          );
        } else if (duplicateCount > 0 && startedCount > 0) {
          setStatusBanner(
            `Started indexing ${startedCount} new PDF${startedCount === 1 ? '' : 's'}. Skipped ${duplicateCount} unchanged duplicate${duplicateCount === 1 ? '' : 's'}.`
          );
        } else if (startedCount > 0) {
          setStatusBanner(
            `Processing ${startedCount} PDF${startedCount === 1 ? '' : 's'} — extracting text, chunking, and generating embeddings.`
          );
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Upload failed. Please try again.'
        );
      } finally {
        setIsUploading(false);
        setMobileSidebarOpen(false);
      }
    },
    [refreshDocuments]
  );

  const handleDeleteDocument = useCallback(
    async (documentId: string) => {
      setErrorBanner(null);
      try {
        await deleteDocument(documentId);
        await refreshDocuments();
        setPanelCitations((prev) => prev.filter((c) => c.documentId !== documentId));
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Failed to delete document.'
        );
      }
    },
    [refreshDocuments]
  );

  const handleToggleSelect = useCallback(
    (documentId: string) => {
      const completedIds = documents
        .filter((d) => d.status === 'completed')
        .map((d) => d.id);
      setSelectedIds((prev) => {
        // When empty, all documents are implicitly selected; unchecking one selects all others.
        const current = prev.length === 0 ? completedIds : prev;
        if (current.includes(documentId)) {
          const next = current.filter((id) => id !== documentId);
          return next.length === 0 ? current : next;
        }
        const next = [...current, documentId];
        return next.length === completedIds.length ? [] : next;
      });
    },
    [documents]
  );

  const handleSelectAll = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const handleSendQuestion = useCallback(
    async (question: string) => {
      setErrorBanner(null);
      setIsSending(true);
      try {
        const scopedIds = selectedIds.length > 0 ? selectedIds : undefined;
        const { userMessage, assistantMessage } = await sendChatQuestion(
          question,
          scopedIds,
          settings
        );
        setMessages((prev) => [...prev, userMessage, assistantMessage]);
        if (assistantMessage.citations.length > 0) {
          setPanelCitations(assistantMessage.citations);
          setActiveChunkId(assistantMessage.citations[0].chunkId);
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Failed to generate an answer.'
        );
      } finally {
        setIsSending(false);
      }
    },
    [selectedIds, settings]
  );

  const handleClearHistory = useCallback(async () => {
    setErrorBanner(null);
    try {
      await clearChatHistory();
      setMessages([]);
      setPanelCitations([]);
      setActiveChunkId(null);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to clear conversation.'
      );
    }
  }, []);

  const handleSelectCitation = useCallback(
    (citation: CitationItem, messageCitations: CitationItem[]) => {
      setPanelCitations(messageCitations);
      setActiveChunkId(citation.chunkId);
      setCitationPanelOpen(true);
    },
    []
  );

  // Global drag-and-drop PDF upload overlay
  const onDragEnter = (e: React.DragEvent) => {
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      setDragDepth((d) => d + 1);
    }
  };
  const onDragOver = (e: React.DragEvent) => {
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
    }
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      setDragDepth((d) => Math.max(0, d - 1));
    }
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragDepth(0);
    const list = Array.from(e.dataTransfer.files);
    if (list.length > 0) {
      void handleUploadFiles(list);
    }
  };

  return (
    <div
      className="relative flex h-full w-full overflow-hidden bg-white text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <Sidebar
        documents={documents}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onSelectAll={handleSelectAll}
        onUploadFiles={(files) => void handleUploadFiles(files)}
        onDeleteDocument={handleDeleteDocument}
        onPreviewDocument={(doc) =>
          setPdfPreview({
            documentId: doc.id,
            documentName: doc.originalName,
            pageNumber: 1,
          })
        }
        isUploading={isUploading}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <ChatArea
        documents={documents}
        selectedIds={selectedIds}
        messages={messages}
        isSending={isSending}
        isUploading={isUploading}
        errorBanner={errorBanner}
        statusBanner={statusBanner}
        citationPanelOpen={citationPanelOpen}
        onDismissError={() => setErrorBanner(null)}
        onDismissStatus={() => setStatusBanner(null)}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        onToggleCitationPanel={() => setCitationPanelOpen((o) => !o)}
        onUploadFiles={(files) => void handleUploadFiles(files)}
        onSendQuestion={handleSendQuestion}
        onClearHistory={handleClearHistory}
        onSelectCitation={handleSelectCitation}
      />

      <CitationPanel
        open={citationPanelOpen}
        citations={panelCitations}
        activeChunkId={activeChunkId}
        onSelectChunk={setActiveChunkId}
        onOpenPdfPage={(documentId, documentName, pageNumber) =>
          setPdfPreview({ documentId, documentName, pageNumber })
        }
        onClose={() => setCitationPanelOpen(false)}
      />

      {/* Global drag overlay */}
      {dragDepth > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-950/25 p-6 backdrop-blur-[2px]"
          aria-hidden="true"
        >
          <div className="rounded-xl border-2 border-dashed border-blue-600 bg-white/95 px-10 py-8 text-center shadow-xl dark:border-blue-400 dark:bg-[#0F141F]/95">
            <FileUp className="mx-auto h-8 w-8 text-blue-700 dark:text-blue-400" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Drop PDF files to upload and index
            </p>
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        isDark={isDark}
        onUpdateSettings={handleUpdateSettings}
        onToggleTheme={toggleTheme}
        onClose={() => setSettingsOpen(false)}
      />

      {pdfPreview && (
        <PdfViewerModal
          documentId={pdfPreview.documentId}
          documentName={pdfPreview.documentName}
          pageNumber={pdfPreview.pageNumber}
          onClose={() => setPdfPreview(null)}
        />
      )}
    </div>
  );
}
