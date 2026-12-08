import { type ReactNode } from 'react';
import { cn } from '@renderer/lib/cn';

export interface MarkdownPreviewProps {
  content: string;
  className?: string;
}

type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'code'; language: string; code: string }
  | { type: 'quote'; text: string };

type CodeTokenType = 'plain' | 'comment' | 'keyword' | 'string' | 'number';

interface CodeToken {
  value: string;
  type: CodeTokenType;
}

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
const INLINE_PATTERN = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
const CODE_TOKEN_PATTERN =
  /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/[^\n]*|#[^\n]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;

const KEYWORDS = new Set([
  'abstract',
  'async',
  'await',
  'boolean',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'constructor',
  'continue',
  'default',
  'delete',
  'do',
  'echo',
  'else',
  'enum',
  'export',
  'extends',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'interface',
  'let',
  'new',
  'of',
  'package',
  'private',
  'protected',
  'public',
  'readonly',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'try',
  'type',
  'typeof',
  'var',
  'void',
  'while',
  'yield',
]);

const HEADING_CLASSES: Record<number, string> = {
  1: 'text-headline-lg text-foreground',
  2: 'text-headline-md text-foreground',
  3: 'text-headline-sm text-foreground',
  4: 'text-label-lg font-semibold text-foreground',
  5: 'text-label-md font-semibold text-foreground',
  6: 'text-label-sm uppercase tracking-[0.08em] text-muted',
};

const TOKEN_CLASSES: Record<CodeTokenType, string> = {
  plain: '',
  comment: 'italic text-muted',
  keyword: 'font-medium text-accent',
  string: 'italic',
  number: 'text-accent-hover',
};

const LIST_PATTERN = /^\s*[-*]\s+/;
const ORDERED_LIST_PATTERN = /^\s*\d+\.\s+/;
const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;
const QUOTE_PATTERN = /^\s*>\s?/;

function stripFrontmatter(source: string): string {
  return source.replace(FRONTMATTER, '');
}

function isBlockBoundary(line: string): boolean {
  return (
    line.trim().length === 0 ||
    HEADING_PATTERN.test(line) ||
    line.startsWith('```') ||
    LIST_PATTERN.test(line) ||
    ORDERED_LIST_PATTERN.test(line) ||
    QUOTE_PATTERN.test(line)
  );
}

function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = stripFrontmatter(source).replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (line.trim().length === 0) {
      index += 1;
      continue;
    }

    const fence = /^```([A-Za-z0-9-]*)\s*$/.exec(line);

    if (fence) {
      const language = fence[1] ?? '';
      const code: string[] = [];
      index += 1;

      while (index < lines.length && !/^```\s*$/.test(lines[index] ?? '')) {
        code.push(lines[index] ?? '');
        index += 1;
      }

      if (index < lines.length) {
        index += 1;
      }

      blocks.push({ type: 'code', language, code: code.join('\n') });
      continue;
    }

    const heading = HEADING_PATTERN.exec(line);

    if (heading) {
      blocks.push({
        type: 'heading',
        level: (heading[1] ?? '#').length,
        text: heading[2] ?? '',
      });
      index += 1;
      continue;
    }

    if (QUOTE_PATTERN.test(line)) {
      const text: string[] = [];

      while (index < lines.length && QUOTE_PATTERN.test(lines[index] ?? '')) {
        text.push((lines[index] ?? '').replace(QUOTE_PATTERN, ''));
        index += 1;
      }

      blocks.push({ type: 'quote', text: text.join(' ') });
      continue;
    }

    const ordered = ORDERED_LIST_PATTERN.test(line);
    const listPattern = ordered ? ORDERED_LIST_PATTERN : LIST_PATTERN;

    if (listPattern.test(line)) {
      const items: string[] = [];

      while (index < lines.length && listPattern.test(lines[index] ?? '')) {
        items.push((lines[index] ?? '').replace(listPattern, ''));
        index += 1;
      }

      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    const paragraph: string[] = [line.trim()];
    index += 1;

    while (index < lines.length && !isBlockBoundary(lines[index] ?? '')) {
      paragraph.push((lines[index] ?? '').trim());
      index += 1;
    }

    blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
  }

  return blocks;
}

function tokenizeCode(code: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let lastIndex = 0;

  for (const match of code.matchAll(CODE_TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    const value = match[0];

    if (index > lastIndex) {
      tokens.push({ value: code.slice(lastIndex, index), type: 'plain' });
    }

    let type: CodeTokenType = 'plain';

    if (value.startsWith('//') || value.startsWith('#')) {
      type = 'comment';
    } else if (value.startsWith('"') || value.startsWith("'") || value.startsWith('`')) {
      type = 'string';
    } else if (/^\d/.test(value)) {
      type = 'number';
    } else if (KEYWORDS.has(value)) {
      type = 'keyword';
    }

    tokens.push({ value, type });
    lastIndex = index + value.length;
  }

  if (lastIndex < code.length) {
    tokens.push({ value: code.slice(lastIndex), type: 'plain' });
  }

  return tokens;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;

    if (index > lastIndex) {
      nodes.push(text.slice(lastIndex, index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-inline-${key}`;
    key += 1;

    if (token.startsWith('`')) {
      nodes.push(
        <code
          key={tokenKey}
          className="rounded-sm bg-surface-muted px-1.5 py-0.5 font-mono text-mono-sm text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={tokenKey} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      const label = link?.[1] ?? token;
      const href = link?.[2] ?? '';

      nodes.push(
        /^https?:\/\//.test(href) ? (
          <a
            key={tokenKey}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            {label}
          </a>
        ) : (
          label
        ),
      );
    } else {
      nodes.push(<em key={tokenKey}>{token.slice(1, -1)}</em>);
    }

    lastIndex = index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlock({ code }: { code: string }) {
  const tokens = tokenizeCode(code);

  return (
    <pre className="overflow-x-auto rounded border border-line bg-surface-muted p-3 font-mono text-mono-sm leading-relaxed text-foreground">
      <code>
        {tokens.map((token, index) =>
          token.type === 'plain' ? (
            token.value
          ) : (
            <span key={`code-${index}`} className={TOKEN_CLASSES[token.type]}>
              {token.value}
            </span>
          ),
        )}
      </code>
    </pre>
  );
}

export function MarkdownPreview({ content, className }: MarkdownPreviewProps) {
  const blocks = parseMarkdown(content);

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {blocks.map((block, index) => {
        const key = `block-${index}`;

        switch (block.type) {
          case 'heading': {
            const level = Math.min(Math.max(block.level, 1), 6);
            const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

            return (
              <Tag key={key} className={HEADING_CLASSES[level]}>
                {renderInline(block.text, key)}
              </Tag>
            );
          }
          case 'paragraph':
            return (
              <p key={key} className="text-body-sm text-muted">
                {renderInline(block.text, key)}
              </p>
            );
          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';

            return (
              <ListTag
                key={key}
                className={cn(
                  'flex flex-col gap-1 pl-5 text-body-sm text-muted',
                  block.ordered ? 'list-decimal' : 'list-disc',
                )}
              >
                {block.items.map((item, itemIndex) => (
                  <li key={`${key}-item-${itemIndex}`}>
                    {renderInline(item, `${key}-${itemIndex}`)}
                  </li>
                ))}
              </ListTag>
            );
          }
          case 'code':
            return <CodeBlock key={key} code={block.code} />;
          case 'quote':
            return (
              <blockquote
                key={key}
                className="border-l-2 border-line pl-3 text-body-sm italic text-muted"
              >
                {renderInline(block.text, key)}
              </blockquote>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
