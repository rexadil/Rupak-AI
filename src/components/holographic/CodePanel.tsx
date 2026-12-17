/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Terminal, Check, Copy } from 'lucide-react';

interface CodePanelProps {
  content: string;
  language?: string;
  onCopy?: () => void;
  isCopied?: boolean;
}

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'class', 'interface', 'type', 'enum',
  'import', 'export', 'from', 'return', 'default', 'async', 'await',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
  'try', 'catch', 'finally', 'throw', 'new', 'this', 'super', 'extends', 'implements',
  'public', 'private', 'protected', 'static', 'readonly', 'typeof', 'instanceof', 'void',
  'def', 'self', 'lambda', 'yield', 'pass', 'with', 'as', 'in', 'is', 'not', 'and', 'or',
  'True', 'False', 'None', 'true', 'false', 'null', 'undefined',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'JOIN', 'GROUP', 'ORDER', 'BY',
]);

interface Token {
  text: string;
  type: 'keyword' | 'string' | 'comment' | 'number' | 'function' | 'type' | 'operator' | 'plain';
}

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = line.length;

  while (i < n) {
    // 1. Single line comment
    if (line.slice(i, i + 2) === '//' || line[i] === '#') {
      tokens.push({ text: line.slice(i), type: 'comment' });
      break;
    }
    // Block comment
    if (line.slice(i, i + 2) === '/*') {
      const end = line.indexOf('*/', i + 2);
      if (end !== -1) {
        tokens.push({ text: line.slice(i, end + 2), type: 'comment' });
        i = end + 2;
        continue;
      } else {
        tokens.push({ text: line.slice(i), type: 'comment' });
        break;
      }
    }

    // 2. Strings ('...', "...", `...`)
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      let escaped = false;
      while (j < n) {
        if (!escaped && line[j] === quote) {
          j++;
          break;
        }
        escaped = !escaped && line[j] === '\\';
        j++;
      }
      tokens.push({ text: line.slice(i, j), type: 'string' });
      i = j;
      continue;
    }

    // 3. Numbers
    if (/\d/.test(line[i]) && (i === 0 || /[\s\(\[\{,\+\-\*\/\=\<\>\:\;]/.test(line[i - 1]))) {
      let j = i;
      while (j < n && /[\d\.xXa-fA-F_]/.test(line[j])) {
        j++;
      }
      tokens.push({ text: line.slice(i, j), type: 'number' });
      i = j;
      continue;
    }

    // 4. Identifiers & Keywords
    if (/[a-zA-Z_$]/.test(line[i])) {
      let j = i;
      while (j < n && /[a-zA-Z0-9_$]/.test(line[j])) {
        j++;
      }
      const word = line.slice(i, j);

      if (KEYWORDS.has(word)) {
        tokens.push({ text: word, type: 'keyword' });
      } else if (/^\s*\(/.test(line.slice(j))) {
        tokens.push({ text: word, type: 'function' });
      } else if (/^[A-Z][a-zA-Z0-9_]*$/.test(word)) {
        tokens.push({ text: word, type: 'type' });
      } else {
        tokens.push({ text: word, type: 'plain' });
      }
      i = j;
      continue;
    }

    // 5. Operators & punctuation
    if (/[\=\+\-\*\/\%\&\|\^\!\<\>\?\:\;\,\.\(\)\[\]\{\}]/.test(line[i])) {
      let j = i;
      while (j < n && /[\=\+\-\*\/\%\&\|\^\!\<\>\?\:\;\,\.\(\)\[\]\{\}]/.test(line[j])) {
        j++;
      }
      tokens.push({ text: line.slice(i, j), type: 'operator' });
      i = j;
      continue;
    }

    // 6. Whitespace
    let j = i;
    while (j < n && /\s/.test(line[j])) {
      j++;
    }
    if (j === i) j++;
    tokens.push({ text: line.slice(i, j), type: 'plain' });
    i = j;
  }

  return tokens;
}

export const CodePanel: React.FC<CodePanelProps> = ({
  content,
  language = 'typescript',
  onCopy,
  isCopied,
}) => {
  const safeContent = content || '// RUPAK OPTICAL CODE BUFFER // NO_CONTENT_RECORDED';
  const lines = safeContent.split('\n');

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full bg-[#030712]/90 rounded-lg border border-[#00f0ff]/20 overflow-hidden font-mono text-xs">
      {/* Code Header Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#09111e]/90 border-b border-[#00f0ff]/20 text-[11px] gap-2 shrink-0">
        <div className="flex items-center gap-2 text-cyan-400 min-w-0 truncate">
          <Terminal className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold uppercase tracking-wider truncate">
            {language} // BUFFER_STREAM
          </span>
          <span className="text-[10px] text-slate-500 hidden xs:inline shrink-0">
            ({lines.length} lines)
          </span>
        </div>

        {onCopy && (
          <button
            onClick={onCopy}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] transition-all cursor-pointer shrink-0 ${
              isCopied
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                : 'bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-cyan-300 border border-[#00f0ff]/30'
            }`}
            title="কোড কপি করুন"
            aria-label="কোড কপি করুন"
          >
            {isCopied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-300 font-semibold">কপি হয়েছে</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>কোড কপি</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Code Body with Line Numbers & Syntax Highlighting */}
      <div className="flex-1 overflow-x-auto overflow-y-auto p-2 sm:p-3 text-slate-200 select-text max-h-[360px] sm:max-h-[460px] scrollbar-thin">
        <div className="table min-w-full w-max sm:w-full">
          {lines.map((line, idx) => (
            <div key={idx} className="table-row hover:bg-cyan-500/5 group">
              <span className="table-cell pr-2 sm:pr-3 text-right text-slate-600 select-none w-7 sm:w-9 text-[10px] sm:text-[11px] group-hover:text-cyan-400/80 border-r border-slate-800/80 font-mono">
                {idx + 1}
              </span>
              <span className="table-cell pl-2.5 sm:pl-3 whitespace-pre text-slate-200 leading-relaxed font-mono text-[11px] sm:text-xs">
                {renderSyntaxHighlightedLine(line)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Render tokenized syntax-highlighted code line
 */
function renderSyntaxHighlightedLine(line: string): React.ReactNode {
  if (!line) return <span>&nbsp;</span>;

  const tokens = tokenizeLine(line);
  return (
    <>
      {tokens.map((token, i) => {
        let className = 'text-slate-200';
        switch (token.type) {
          case 'keyword':
            className = 'text-[#00f0ff] font-semibold';
            break;
          case 'string':
            className = 'text-emerald-300';
            break;
          case 'comment':
            className = 'text-slate-500 italic';
            break;
          case 'number':
            className = 'text-amber-300';
            break;
          case 'function':
            className = 'text-sky-300 font-medium';
            break;
          case 'type':
            className = 'text-teal-200 font-medium';
            break;
          case 'operator':
            className = 'text-slate-400';
            break;
          default:
            className = 'text-slate-200';
        }
        return (
          <span key={i} className={className}>
            {token.text}
          </span>
        );
      })}
    </>
  );
}

