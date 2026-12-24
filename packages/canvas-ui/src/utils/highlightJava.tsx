import type { ReactNode } from 'react';

const JAVA_KEYWORDS = new Set([
  'abstract',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extends',
  'false',
  'final',
  'finally',
  'float',
  'for',
  'if',
  'implements',
  'import',
  'instanceof',
  'int',
  'interface',
  'long',
  'new',
  'null',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'short',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'throws',
  'true',
  'try',
  'void',
  'while',
]);

// Matches comments, string literals, annotations, words, or numbers.
const JAVA_TOKEN_PATTERN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[A-Za-z_]\w*|\b[A-Za-z_]\w*\b|\b\d+(?:\.\d+)?[lLfFdD]?\b)/g;

/**
 * Lightweight, read-only React JSX syntax highlighter tuned for FolioIDE's
 * warm parchment surface (`#FBF6EA`). Live CodeMirror 6 editing arrives in Phase 6.
 */
export function highlightJava(code: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;

  for (const match of code.matchAll(JAVA_TOKEN_PATTERN)) {
    const token = match[0];
    const start = match.index ?? 0;

    if (start > lastIndex) {
      nodes.push(code.slice(lastIndex, start));
    }

    let className: string | undefined;
    if (token.startsWith('//') || token.startsWith('/*')) {
      className = 'text-outline-variant italic';
    } else if (token.startsWith('"') || token.startsWith("'")) {
      className = 'text-secondary font-medium';
    } else if (token.startsWith('@')) {
      className = 'text-tertiary font-semibold';
    } else if (JAVA_KEYWORDS.has(token)) {
      className = 'text-primary font-semibold';
    } else if (/^\d/.test(token)) {
      className = 'text-tertiary';
    } else if (/^[A-Z]/.test(token)) {
      className = 'text-[#1E40AF] font-medium';
    }

    if (className) {
      nodes.push(
        <span key={matchIndex} className={className}>
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = start + token.length;
    matchIndex += 1;
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex));
  }

  return nodes;
}
