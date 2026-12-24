import { Children, cloneElement, isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, FileText } from 'lucide-react';
import type { ChatMessageRecord, CitationItem } from '../types';

interface MessageBubbleProps {
  message: ChatMessageRecord;
  onSelectCitation: (citation: CitationItem, messageCitations: CitationItem[]) => void;
}

function renderWithCitationLinks(
  node: ReactNode,
  citationMap: Map<string, CitationItem>,
  allCitations: CitationItem[],
  onSelectCitation: (citation: CitationItem, messageCitations: CitationItem[]) => void
): ReactNode {
  return Children.map(node, (child) => {
    if (typeof child === 'string') {
      const parts = child.split(/(\s*\[S\d+\])/gi);
      if (parts.length === 1) return child;
      return parts.map((part, idx) => {
        const match = /^\s*\[S(\d+)\]$/i.exec(part);
        if (!match) return part;
        const marker = `S${match[1]}`;
        const cite = citationMap.get(marker);
        if (!cite) return part;
        return (
          <button
            key={`${marker}-${idx}`}
            type="button"
            onClick={() => onSelectCitation(cite, allCitations)}
            className="ml-1 mr-0.5 inline-flex items-center align-baseline rounded bg-blue-50 px-1.5 py-0 text-[11px] font-mono font-medium leading-[1.45] text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:bg-blue-950/70 dark:text-blue-300 dark:hover:bg-blue-900/70"
            title={`${cite.documentName} — Page ${cite.pageNumber}`}
          >
            {cite.marker}
          </button>
        );
      });
    }
    if (isValidElement<{ children?: ReactNode }>(child) && child.props.children) {
      return cloneElement(
        child,
        undefined,
        renderWithCitationLinks(child.props.children, citationMap, allCitations, onSelectCitation)
      );
    }
    return child;
  });
}

function CodeBlock({ className, children }: { className?: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const codeText = String(children ?? '').replace(/\n$/, '');
  const language = /language-(\w+)/.exec(className ?? '')?.[1];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0B0F17]">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="font-mono">{language ?? 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Copy code block"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-[13px] leading-relaxed font-mono text-slate-800 dark:text-slate-200">
        <code>{codeText}</code>
      </pre>
    </div>
  );
}

export function MessageBubble({ message, onSelectCitation }: MessageBubbleProps) {
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  const handleCopyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedAnswer(true);
      setTimeout(() => setCopiedAnswer(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-4 py-2.5 text-[15px] leading-relaxed text-white sm:max-w-[75%] dark:bg-blue-700 dark:text-white">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  const citationMap = new Map<string, CitationItem>();
  for (const cite of message.citations) {
    citationMap.set(cite.marker, cite);
  }

  return (
    <article className="flex justify-start">
      <div className="w-full max-w-[92%] space-y-2.5 sm:max-w-[84%]">
        <div className="rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3.5 text-[15px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-100">
          <div className="prose-custom space-y-2.5 break-words">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => (
                  <p className="leading-[1.65]">
                    {renderWithCitationLinks(children, citationMap, message.citations, onSelectCitation)}
                  </p>
                ),
                ul: ({ children }) => (
                  <ul className="list-disc space-y-1 pl-5">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal space-y-1 pl-5">{children}</ol>
                ),
                li: ({ children }) => (
                  <li className="leading-[1.6]">
                    {renderWithCitationLinks(children, citationMap, message.citations, onSelectCitation)}
                  </li>
                ),
                h1: ({ children }) => (
                  <h3 className="pt-1 text-base font-semibold text-slate-900 dark:text-slate-50">
                    {children}
                  </h3>
                ),
                h2: ({ children }) => (
                  <h3 className="pt-1 text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                    {children}
                  </h3>
                ),
                h3: ({ children }) => (
                  <h4 className="pt-1 text-[14px] font-semibold text-slate-900 dark:text-slate-50">
                    {children}
                  </h4>
                ),
                strong: ({ children }) => (
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {children}
                  </strong>
                ),
                blockquote: ({ children }) => (
                  <blockquote className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                    {children}
                  </blockquote>
                ),
                a: ({ href, children }) => {
                  const safeHref =
                    href && (href.startsWith('https://') || href.startsWith('http://'))
                      ? href
                      : undefined;
                  if (!safeHref) return <span>{children}</span>;
                  return (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 underline underline-offset-2 hover:text-blue-800 dark:text-blue-400"
                    >
                      {children}
                    </a>
                  );
                },
                code: ({ className, children }) => {
                  const isBlock = Boolean(className) || String(children ?? '').includes('\n');
                  if (isBlock) {
                    return <CodeBlock className={className}>{children}</CodeBlock>;
                  }
                  return (
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      {children}
                    </code>
                  );
                },
                table: ({ children }) => (
                  <div className="my-2 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      {children}
                    </table>
                  </div>
                ),
                th: ({ children }) => (
                  <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                    {children}
                  </th>
                ),
                td: ({ children }) => (
                  <td className="border-b border-slate-100 px-3 py-2 text-slate-700 last:border-b-0 dark:border-slate-800/60 dark:text-slate-300">
                    {renderWithCitationLinks(children, citationMap, message.citations, onSelectCitation)}
                  </td>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>

          {/* Sources section (only when citations were genuinely used) */}
          {message.citations.length > 0 && (
            <div className="mt-3.5 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
              <p className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Sources
              </p>
              <div className="flex flex-wrap gap-1.5">
                {message.citations.map((cite) => (
                  <button
                    key={cite.chunkId}
                    type="button"
                    onClick={() => onSelectCitation(cite, message.citations)}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-left text-xs text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-blue-700 dark:hover:bg-blue-950/50 dark:hover:text-blue-200"
                  >
                    <FileText className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="font-mono text-[11px] font-medium text-blue-700 dark:text-blue-400">
                      [{cite.marker}]
                    </span>
                    <span className="max-w-[180px] truncate">{cite.documentName}</span>
                    <span className="text-slate-400" aria-hidden="true">
                      —
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                      Page {cite.pageNumber}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={() => void handleCopyAnswer()}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded dark:text-slate-400 dark:hover:text-slate-100"
            aria-label="Copy answer"
          >
            {copiedAnswer ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedAnswer ? 'Copied' : 'Copy answer'}</span>
          </button>
          {message.citations.length > 0 && (
            <span className="text-xs text-slate-400 tabular-nums dark:text-slate-500">
              {message.citations.length} {message.citations.length === 1 ? 'citation' : 'citations'}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
