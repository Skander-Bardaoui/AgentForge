import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@renderer/lib/cn';

export type TerminalStream = 'stdout' | 'stderr' | 'system';

export interface TerminalLine {
  id?: string;
  text: string;
  stream?: TerminalStream;
  timestamp?: string;
}

export interface TerminalProps {
  lines: readonly TerminalLine[];
  title?: string;
  className?: string;
  autoScroll?: boolean;
}

type CopyState = 'idle' | 'copied' | 'failed';

const streamClasses: Record<TerminalStream, string> = {
  stdout: 'text-terminal-foreground',
  stderr: 'text-terminal-error',
  system: 'text-terminal-muted',
};

function fallbackCopy(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  textarea.remove();
  return copied;
}

export function Terminal({
  lines,
  title = 'Terminal',
  className,
  autoScroll = true,
}: TerminalProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');

  useEffect(() => {
    if (!autoScroll) {
      return;
    }

    const container = scrollRef.current;

    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [autoScroll, lines]);

  useEffect(() => {
    if (copyState === 'idle') {
      return;
    }

    const timer = window.setTimeout(() => setCopyState('idle'), 1600);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const copyOutput = async (): Promise<void> => {
    const text = lines.map((line) => line.text).join('\n');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!fallbackCopy(text)) {
        throw new Error('Clipboard is unavailable.');
      }

      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const copyLabel =
    copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Retry copy' : 'Copy';

  return (
    <section
      className={cn(
        'overflow-hidden rounded border border-terminal-border bg-terminal text-terminal-foreground shadow-card',
        className,
      )}
      aria-label={title}
    >
      <div className="flex h-11 items-center justify-between gap-3 border-b border-terminal-border px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-terminal-border" />
            <span className="h-2 w-2 rounded-full bg-terminal-border" />
            <span className="h-2 w-2 rounded-full bg-terminal-border" />
          </div>
          <span className="truncate text-mono-sm text-terminal-muted">{title}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-mono-sm text-terminal-muted sm:inline">
            {lines.length} lines
          </span>
          <button
            type="button"
            onClick={() => void copyOutput()}
            className="focus-ring inline-flex h-7 items-center gap-1.5 rounded-btn px-2 text-mono-sm text-terminal-muted transition-colors duration-120 hover:bg-white/5 hover:text-terminal-foreground"
          >
            {copyState === 'copied' ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            {copyLabel}
          </button>
        </div>
      </div>
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-label={`${title} output`}
        className="terminal-scrollbar h-64 overflow-y-auto p-4 font-mono text-mono-md"
      >
        {lines.length === 0 ? (
          <p className="text-terminal-muted">No output yet.</p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {lines.map((line, index) => (
              <div key={line.id ?? index} className="flex gap-3">
                {line.timestamp ? (
                  <span className="w-16 shrink-0 text-terminal-muted">{line.timestamp}</span>
                ) : null}
                <span
                  className={cn(
                    'min-w-0 whitespace-pre-wrap break-words',
                    streamClasses[line.stream ?? 'stdout'],
                  )}
                >
                  {line.text}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
