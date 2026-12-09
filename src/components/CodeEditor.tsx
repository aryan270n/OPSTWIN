import React, { useRef } from 'react';
import { Check, Copy, Upload } from 'lucide-react';
import type { Language } from '../types/opstwin';

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: Language;
  onLanguageDetected?: (lang: Language, fileName: string) => void;
  highlightedLines?: number[];
  showLineNumbers?: boolean;
  tabSize?: 2 | 4;
  readOnly?: boolean;
  heightClass?: string;
  placeholder?: string;
  label?: string;
  allowUpload?: boolean;
}

const EXT_TO_LANG: Record<string, Language> = {
  '.py': 'python',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.jsx': 'javascript',
  '.java': 'java',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.hpp': 'cpp',
  '.h': 'cpp',
};

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  language,
  onLanguageDetected,
  highlightedLines = [],
  showLineNumbers = true,
  tabSize = 2,
  readOnly = false,
  heightClass = 'h-[360px]',
  placeholder = 'Paste or write source code here...',
  label,
  allowUpload = false,
}) => {
  const [copied, setCopied] = React.useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = value.split('\n');
  const highlightSet = new Set(highlightedLines);

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const spaces = ' '.repeat(tabSize);
      const next = value.substring(0, start) + spaces + value.substring(end);
      onChange(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + spaces.length;
          textareaRef.current.selectionEnd = start + spaces.length;
        }
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onChange(content);
      const dot = file.name.lastIndexOf('.');
      if (dot !== -1 && onLanguageDetected) {
        const ext = file.name.slice(dot).toLowerCase();
        const detected = EXT_TO_LANG[ext] ?? language;
        onLanguageDetected(detected, file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-code)]">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-primary)]">{label ?? 'Source Editor'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono uppercase">{language}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{lines.length} lines</span>
        </div>
        <div className="flex items-center gap-2">
          {allowUpload && !readOnly && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".py,.js,.mjs,.jsx,.java,.cpp,.cc,.h,.hpp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload File
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className={`relative flex ${heightClass} font-mono text-[13px] leading-6`}>
        {showLineNumbers && (
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="select-none overflow-hidden py-3 px-3 text-right border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 text-[var(--text-muted)] tabular-nums shrink-0 min-w-[3.25rem]"
          >
            {lines.map((_, idx) => {
              const lineNum = idx + 1;
              const isHighlighted = highlightSet.has(lineNum);
              return (
                <div
                  key={lineNum}
                  className={
                    isHighlighted
                      ? 'text-rose-400 font-semibold'
                      : undefined
                  }
                >
                  {lineNum}
                </div>
              );
            })}
          </div>
        )}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          placeholder={placeholder}
          aria-label={label ?? 'Code editor'}
          className="w-full h-full resize-none bg-transparent py-3 px-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none overflow-auto whitespace-pre"
        />
      </div>
    </div>
  );
};
