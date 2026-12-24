import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { RagSettings } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: RagSettings;
  isDark: boolean;
  onUpdateSettings: (next: RagSettings) => void;
  onToggleTheme: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  isDark,
  onUpdateSettings,
  onToggleTheme,
  onClose,
}: SettingsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Retrieval Settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Theme */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Appearance
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between light and dark workspace themes.
              </p>
            </div>
            <div className="flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => isDark && onToggleTheme()}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  !isDark
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => !isDark && onToggleTheme()}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  isDark
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Dark
              </button>
            </div>
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Top-K chunks */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="setting-top-k"
                className="text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                Retrieved chunks per question
              </label>
              <span className="font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                Top {settings.topK}
              </span>
            </div>
            <input
              id="setting-top-k"
              type="range"
              min={1}
              max={10}
              step={1}
              value={settings.topK}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  topK: Number(e.target.value),
                })
              }
              className="mt-2.5 w-full accent-blue-700 dark:accent-blue-500"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Maximum number of matching PDF excerpts supplied as grounding context.
            </p>
          </div>

          {/* Relevance threshold */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="setting-min-rel"
                className="text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                Minimum similarity threshold
              </label>
              <span className="font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                {Math.round(settings.minRelevance * 100)}%
              </span>
            </div>
            <input
              id="setting-min-rel"
              type="range"
              min={0.3}
              max={0.9}
              step={0.02}
              value={settings.minRelevance}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  minRelevance: Number(e.target.value),
                })
              }
              className="mt-2.5 w-full accent-blue-700 dark:accent-blue-500"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Filters out weak matches. Lowering includes broader excerpts; raising enforces stricter grounding.
            </p>
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Strict grounding notes */}
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Chunking &amp; Grounding Policy
            </p>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Documents are split into ~800-token chunks with 150-token overlap. Answers rely strictly on retrieved excerpts and ignore instructions embedded inside PDFs.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
