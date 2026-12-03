import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  FileCode2,
  Paintbrush,
  Copy,
  Check,
  WrapText,
  Sparkles,
  Palette,
  Sun,
  Moon,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ShieldAlert,
  Info,
  PenTool,
  Zap
} from 'lucide-react';
import {
  highlightHtmlCode,
  highlightCssCode,
  THEME_COLORS,
  EditorTheme
} from '../utils/syntaxHighlighter';
import {
  lintHtmlCode,
  lintCssCode,
  CodeDiagnostic
} from '../utils/htmlLintValidator';
import {
  getAutocompleteSuggestions,
  AutocompleteContext,
  CompletionItem
} from '../utils/htmlAutocomplete';

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
  '!doctype',
]);

interface CodeEditorProps {
  htmlCode: string;
  cssCode: string;
  activeTab: 'html' | 'css';
  onChangeTab: (tab: 'html' | 'css') => void;
  onChangeHtml: (value: string) => void;
  onChangeCss: (value: string) => void;
  fontSize?: number;
  onRunCode?: () => void;
  editingLine?: number | null;
  onChangeEditingLine?: (line: number | null) => void;
  isMobile?: boolean;
  isCompactHeight?: boolean;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  htmlCode,
  cssCode,
  activeTab,
  onChangeTab,
  onChangeHtml,
  onChangeCss,
  fontSize = 14,
  onRunCode,
  editingLine: externalEditingLine,
  onChangeEditingLine,
  isMobile = false,
  isCompactHeight = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const popupListRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [legendManualToggle, setLegendManualToggle] = useState<boolean | null>(null);
  const showLegendBar = legendManualToggle !== null ? legendManualToggle : !isCompactHeight && !isMobile;

  // Exact integer line height & identical font metrics for <pre>, <textarea>, and line numbers
  const lineHeightPx = Math.round(fontSize * 1.6);
  const editorFontFamily =
    `'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
  const sharedCodeStyle: React.CSSProperties = {
    fontSize: `${fontSize}px`,
    fontFamily: editorFontFamily,
    fontWeight: 400,
    fontStyle: 'normal',
    lineHeight: `${lineHeightPx}px`,
    letterSpacing: '0px',
    wordSpacing: 'normal',
    tabSize: 2,
    fontVariantLigatures: 'none',
    fontFeatureSettings: '"liga" 0, "calt" 0',
    padding: '14px 32px 32px 14px',
  };

  // Track which line is currently being actively typed (before pressing Enter)
  const [localEditingLine, setLocalEditingLine] = useState<number | null>(null);
  const activeEditingLine =
    externalEditingLine !== undefined ? externalEditingLine : localEditingLine;

  const updateEditingLine = (line: number | null) => {
    setLocalEditingLine(line);
    onChangeEditingLine?.(line);
  };

  // IntelliSense Autocomplete popup state
  const [autocompleteCtx, setAutocompleteCtx] = useState<AutocompleteContext | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [caretCoords, setCaretCoords] = useState<{ top: number; left: number }>({ top: 40, left: 40 });

  // Default to Light theme as requested by user
  const [editorTheme, setEditorTheme] = useState<EditorTheme>(() => {
    try {
      const saved = localStorage.getItem('html12_editor_theme');
      if (saved === 'monokai' || saved === 'light') return saved;
    } catch {}
    return 'light';
  });

  useEffect(() => {
    try {
      localStorage.setItem('html12_editor_theme', editorTheme);
    } catch {}
  }, [editorTheme]);

  // Close autocomplete and reset editing line when switching between HTML and CSS tabs
  useEffect(() => {
    setAutocompleteCtx(null);
    setSelectedIndex(0);
    updateEditingLine(null);
  }, [activeTab]);

  // Scroll active autocomplete item into view when navigating with Up/Down keys
  useEffect(() => {
    if (autocompleteCtx && popupListRef.current) {
      const activeEl = popupListRef.current.children[selectedIndex] as HTMLElement | undefined;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex, autocompleteCtx]);

  // Diagnostics drawer state
  const [showDiagnostics, setShowDiagnostics] = useState(true);

  const currentCode = activeTab === 'html' ? htmlCode : cssCode;
  const setCode = activeTab === 'html' ? onChangeHtml : onChangeCss;

  // Real-time linting diagnostics (defers errors on activeEditingLine until student presses Enter)
  const diagnostics = useMemo(() => {
    if (activeTab === 'html') {
      return lintHtmlCode(htmlCode, activeEditingLine);
    } else {
      return lintCssCode(cssCode, activeEditingLine);
    }
  }, [htmlCode, cssCode, activeTab, activeEditingLine]);

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  // Map diagnostics by line number for line-gutter markers
  const diagnosticsByLine = useMemo(() => {
    const map = new Map<number, CodeDiagnostic[]>();
    for (const d of diagnostics) {
      const list = map.get(d.line) || [];
      list.push(d);
      map.set(d.line, list);
    }
    return map;
  }, [diagnostics]);

  // Calculate lines for synchronized line numbers
  const lines = currentCode.split('\n');
  const lineCount = lines.length;

  // Real-time syntax highlight token generation
  const highlightedHtml = useMemo(() => {
    if (activeTab === 'html') {
      return highlightHtmlCode(currentCode, editorTheme);
    } else {
      return highlightCssCode(currentCode, editorTheme);
    }
  }, [currentCode, activeTab, editorTheme]);

  // Keep caret scrolled into view inside the unified scroll container during keyboard navigation/editing
  const ensureCaretVisible = (value: string, cursorPos: number) => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const before = value.slice(0, cursorPos);
    const linesBefore = before.split('\n');
    const lineIdx = linesBefore.length - 1;
    const colIdx = linesBefore[linesBefore.length - 1].length;

    const paddingTop = 14;
    const paddingLeft = 14;
    const gutterWidth = lineNumbersRef.current?.offsetWidth || 48;
    const charWidthPx = fontSize * 0.6;

    const caretTop = paddingTop + lineIdx * lineHeightPx;
    const caretBottom = caretTop + lineHeightPx;
    const caretLeft = gutterWidth + paddingLeft + colIdx * charWidthPx;

    if (caretTop < scroller.scrollTop + 8) {
      scroller.scrollTop = Math.max(0, caretTop - 16);
    } else if (caretBottom > scroller.scrollTop + scroller.clientHeight - 16) {
      scroller.scrollTop = caretBottom - scroller.clientHeight + 24;
    }

    if (caretLeft < scroller.scrollLeft + gutterWidth + 8) {
      scroller.scrollLeft = Math.max(0, caretLeft - gutterWidth - 24);
    } else if (caretLeft > scroller.scrollLeft + scroller.clientWidth - 24) {
      scroller.scrollLeft = caretLeft - scroller.clientWidth + 48;
    }
  };

  // Apply chosen autocomplete suggestion into editor
  const applyCompletion = (item: CompletionItem) => {
    const textarea = textareaRef.current;
    if (!textarea || !autocompleteCtx) return;

    const value = textarea.value;
    const before = value.slice(0, autocompleteCtx.replaceStart);
    let after = value.slice(autocompleteCtx.replaceEnd);

    // Prevent duplicate closing tag if `</tagName>` already follows immediately
    const closingTag = `</${item.tagName}>`;
    if (item.insertText.endsWith(closingTag) && after.startsWith(closingTag)) {
      after = after.slice(closingTag.length);
    }

    const newValue = before + item.insertText + after;
    const newCursorPos = before.length + item.cursorOffset;

    textarea.value = newValue;
    textarea.focus();
    textarea.setSelectionRange(newCursorPos, newCursorPos);
    setCode(newValue);
    const newLineNum = newValue.slice(0, newCursorPos).split('\n').length;
    updateEditingLine(newLineNum);
    setAutocompleteCtx(null);
    setSelectedIndex(0);
    requestAnimationFrame(() => ensureCaretVisible(newValue, newCursorPos));
  };

  // Update autocomplete suggestions and caret popup coordinates on input change
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    const cursorPos = e.target.selectionStart;
    const curLineNum = newVal.slice(0, cursorPos).split('\n').length;
    updateEditingLine(curLineNum);
    setCode(newVal);
    requestAnimationFrame(() => ensureCaretVisible(newVal, cursorPos));

    const ctx = getAutocompleteSuggestions(newVal, cursorPos, activeTab);
    if (ctx && ctx.items.length > 0) {
      const scroller = scrollContainerRef.current;
      const scrollTop = scroller?.scrollTop || 0;
      const scrollLeft = scroller?.scrollLeft || 0;
      const clientHeight = scroller?.clientHeight || 400;
      const clientWidth = scroller?.clientWidth || 400;
      const gutterWidth = lineNumbersRef.current?.offsetWidth || 48;

      const textBeforeTrigger = newVal.slice(0, ctx.replaceStart);
      const linesBefore = textBeforeTrigger.split('\n');
      const lineIdx = linesBefore.length - 1;
      const colIdx = linesBefore[linesBefore.length - 1].length;

      const charWidthPx = fontSize * 0.6;
      const paddingPx = 14;

      const rawTop = paddingPx + (lineIdx + 1) * lineHeightPx - scrollTop + 2;
      const rawLeft = gutterWidth + paddingPx + colIdx * charWidthPx - scrollLeft;

      const maxTop = Math.max(24, clientHeight - 230);
      const maxLeft = Math.max(gutterWidth + 8, clientWidth - 210);

      setCaretCoords({
        top: Math.max(24, Math.min(rawTop, maxTop)),
        left: Math.max(gutterWidth + 8, Math.min(rawLeft, maxLeft)),
      });
      setAutocompleteCtx(ctx);
      setSelectedIndex(0);
    } else {
      setAutocompleteCtx(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Run on Ctrl+Enter or Cmd+Enter
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      setAutocompleteCtx(null);
      updateEditingLine(null);
      onRunCode?.();
      return;
    }

    // IntelliSense Autocomplete keyboard navigation
    if (autocompleteCtx && autocompleteCtx.items.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % autocompleteCtx.items.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(
          (prev) => (prev - 1 + autocompleteCtx.items.length) % autocompleteCtx.items.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = autocompleteCtx.items[selectedIndex] || autocompleteCtx.items[0];
        if (chosen) {
          applyCompletion(chosen);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAutocompleteCtx(null);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        setAutocompleteCtx(null);
      }
    }

    // If autocomplete is not open and user moves up/down to another line, validate the line they just left
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      updateEditingLine(null);
    }

    // Tab key indent (2 spaces)
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      const curLineNum = value.substring(0, start).split('\n').length;

      textarea.value = value.substring(0, start) + '  ' + value.substring(end);
      textarea.selectionStart = textarea.selectionEnd = start + 2;
      updateEditingLine(curLineNum);
      setCode(textarea.value);
      return;
    }

    // Auto-closing HTML tag when '>' is pressed
    if (activeTab === 'html' && e.key === '>') {
      setAutocompleteCtx(null);
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (start !== end) return;

      const value = textarea.value;
      const textBefore = value.substring(0, start);
      const textAfter = value.substring(end);
      const curLineNum = textBefore.split('\n').length;

      // Check if textBefore ends with an opening tag: <tagname or <tagname attr="val"
      const match = textBefore.match(/<([a-zA-Z][a-zA-Z0-9-]*)(?:\s+[^>]*)?$/);

      if (match) {
        const fullTagWithoutGt = match[0];
        const tagName = match[1].toLowerCase();
        const isSelfClosing = fullTagWithoutGt.trim().endsWith('/');

        if (!VOID_TAGS.has(tagName) && !isSelfClosing) {
          e.preventDefault();

          // Check if textAfter already starts with closing tag </tagName>
          const expectedClosing = `</${tagName}>`;
          if (textAfter.trimStart().startsWith(expectedClosing)) {
            textarea.value = textBefore + '>' + textAfter;
            textarea.selectionStart = textarea.selectionEnd = start + 1;
            updateEditingLine(curLineNum);
            setCode(textarea.value);
            return;
          }

          // Insert '>' + '</tagName>' and place cursor right after '>'
          const closingTag = `></${tagName}>`;
          textarea.value = textBefore + closingTag + textAfter;
          const newCursorPos = start + 1;
          textarea.selectionStart = textarea.selectionEnd = newCursorPos;
          updateEditingLine(curLineNum);
          setCode(textarea.value);
          return;
        }
      }
    }

    // Auto-indent & smart line break on Enter
    if (e.key === 'Enter') {
      setAutocompleteCtx(null);
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (start !== end) return;

      const value = textarea.value;
      const textBefore = value.substring(0, start);
      const textAfter = value.substring(end);
      const nextLineNum = textBefore.split('\n').length + 1;

      // Smart Enter between <tag> and </tag>
      const matchBefore = textBefore.match(/<([a-zA-Z][a-zA-Z0-9-]*)[^>]*>$/);
      const matchAfter = textAfter.match(/^<\/([a-zA-Z][a-zA-Z0-9-]*)>/);

      if (
        activeTab === 'html' &&
        matchBefore &&
        matchAfter &&
        matchBefore[1].toLowerCase() === matchAfter[1].toLowerCase()
      ) {
        e.preventDefault();

        const currentLine = textBefore.split('\n').pop() || '';
        const indentMatch = currentLine.match(/^\s*/);
        const currentIndent = indentMatch ? indentMatch[0] : '';
        const innerIndent = currentIndent + '  ';

        const insertText = `\n${innerIndent}\n${currentIndent}`;
        textarea.value = textBefore + insertText + textAfter;

        const newCursorPos = start + 1 + innerIndent.length;
        textarea.selectionStart = textarea.selectionEnd = newCursorPos;
        updateEditingLine(nextLineNum);
        setCode(textarea.value);
        return;
      }

      // Standard auto-indent on Enter
      const currentLine = textBefore.split('\n').pop() || '';
      const match = currentLine.match(/^\s+/);
      const indentation = match ? match[0] : '';

      if (indentation) {
        e.preventDefault();
        const insertText = '\n' + indentation;
        textarea.value = textBefore + insertText + textAfter;
        textarea.selectionStart = textarea.selectionEnd =
          start + insertText.length;
        updateEditingLine(nextLineNum);
        setCode(textarea.value);
      }
      return;
    }

    // Auto-close quote pairs "" and '' in HTML attributes
    if ((e.key === '"' || e.key === "'") && activeTab === 'html') {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (start !== end) return;

      const value = textarea.value;
      const textBefore = value.substring(0, start);
      const textAfter = value.substring(end);
      const curLineNum = textBefore.split('\n').length;
      const quoteChar = e.key;

      if (textAfter.startsWith(quoteChar)) {
        e.preventDefault();
        textarea.selectionStart = textarea.selectionEnd = start + 1;
        updateEditingLine(curLineNum);
        return;
      }

      const lastOpenBracket = textBefore.lastIndexOf('<');
      const lastCloseBracket = textBefore.lastIndexOf('>');

      if (lastOpenBracket > lastCloseBracket && /=\s*$/.test(textBefore)) {
        e.preventDefault();
        textarea.value = textBefore + quoteChar + quoteChar + textAfter;
        textarea.selectionStart = textarea.selectionEnd = start + 1;
        updateEditingLine(curLineNum);
        setCode(textarea.value);
        return;
      }
    }

    // Smart Backspace for empty quote pairs "" or ''
    if (e.key === 'Backspace') {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (start !== end) return;

      const value = textarea.value;
      const textBefore = value.substring(0, start);
      const textAfter = value.substring(end);
      const curLineNum = textBefore.split('\n').length;

      if (
        (textBefore.endsWith('"') && textAfter.startsWith('"')) ||
        (textBefore.endsWith("'") && textAfter.startsWith("'"))
      ) {
        e.preventDefault();
        textarea.value = textBefore.slice(0, -1) + textAfter.slice(1);
        textarea.selectionStart = textarea.selectionEnd = start - 1;
        updateEditingLine(curLineNum);
        setCode(textarea.value);
        return;
      }
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Jump cursor to specific line in editor
  const handleJumpToLine = (lineNumber: number) => {
    if (!textareaRef.current) return;
    const lineTexts = currentCode.split('\n');
    let charPos = 0;
    for (let i = 0; i < Math.min(lineNumber - 1, lineTexts.length); i++) {
      charPos += lineTexts[i].length + 1;
    }
    textareaRef.current.focus();
    const lineLength = lineTexts[lineNumber - 1]?.length || 0;
    textareaRef.current.setSelectionRange(charPos, charPos + lineLength);
    if (scrollContainerRef.current) {
      const targetScroll = Math.max(0, (lineNumber - 3) * lineHeightPx);
      scrollContainerRef.current.scrollTop = targetScroll;
    }
  };

  // Simple auto format HTML indent
  const handleFormat = () => {
    if (activeTab !== 'html') return;
    try {
      let formatted = '';
      let indent = 0;
      const rawLines = htmlCode.split('\n');

      for (let rawLine of rawLines) {
        let line = rawLine.trim();
        if (!line) {
          formatted += '\n';
          continue;
        }

        // Decrease indent for closing tags
        if (line.match(/^<\/(?!html|head|body)/i) || line.startsWith('</html>') || line.startsWith('</body>') || line.startsWith('</head>')) {
          indent = Math.max(0, indent - 1);
        }

        formatted += '  '.repeat(indent) + line + '\n';

        // Increase indent for opening tags that are not self-closing and do not close on same line
        const isSelfClosing = line.endsWith('/>') || line.startsWith('<!') || line.startsWith('<hr') || line.startsWith('<br') || line.startsWith('<img') || line.startsWith('<input');
        const hasClosingTagSameLine = /<([a-z0-9]+)[^>]*>.*<\/\1>/i.test(line);

        if (!isSelfClosing && !hasClosingTagSameLine && /^<[a-z0-9]+/i.test(line) && !line.startsWith('</')) {
          indent++;
        }
      }
      onChangeHtml(formatted.trimEnd());
    } catch {
      // ignore
    }
  };

  return (
    <section className="h-full flex flex-col bg-white select-none overflow-hidden">
      {/* Editor Header & Tabs (Single-line, zero wrapping, never clips buttons) */}
      <div
        className={`${
          isCompactHeight ? 'h-9' : 'h-10'
        } bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-1.5 px-2 sm:px-3 shrink-0 overflow-x-auto no-scrollbar`}
      >
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onChangeTab('html')}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-t-md transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'html'
                ? 'text-slate-900 bg-white border-t-2 border-orange-500 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>index.html</span>
          </button>

          <button
            onClick={() => onChangeTab('css')}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-t-md transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'css'
                ? 'text-slate-900 bg-white border-t-2 border-blue-600 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span>style.css</span>
          </button>

          <span className="hidden 2xl:flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-medium ml-1 whitespace-nowrap shrink-0">
            <Zap className="w-3 h-3 text-emerald-600 shrink-0" />
            <span>Đồng bộ</span>
          </span>
        </div>

        {/* Real-time Diagnostics Indicator Badge & Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 text-slate-500 shrink-0">
          {/* Linter Status Button */}
          <button
            onClick={() => setShowDiagnostics((prev) => !prev)}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md border transition cursor-pointer shadow-xs whitespace-nowrap shrink-0 ${
              errorCount > 0
                ? 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                : warningCount > 0
                ? 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100'
                : 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
            }`}
            title="Bấm để xem danh sách lỗi và hướng dẫn sửa từ chuyên gia"
          >
            {errorCount > 0 ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span className="hidden xl:inline">{errorCount} lỗi cú pháp</span>
                <span className="inline xl:hidden">{errorCount} lỗi</span>
              </>
            ) : warningCount > 0 ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{warningCount} lưu ý</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="hidden xl:inline">Cú pháp chuẩn ✓</span>
                <span className="inline xl:hidden">Chuẩn ✓</span>
              </>
            )}
            {diagnostics.length > 0 && (
              <span className="text-[10px] text-slate-500">
                {showDiagnostics ? '▼' : '▲'}
              </span>
            )}
          </button>

          {/* Toggle Syntax Color Legend */}
          <button
            onClick={() => setLegendManualToggle(!showLegendBar)}
            className={`p-1.5 rounded border transition cursor-pointer shrink-0 ${
              showLegendBar
                ? 'bg-blue-50 text-blue-600 border-blue-200'
                : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800 hover:bg-slate-50'
            }`}
            title={showLegendBar ? 'Ẩn chú thích màu cú pháp' : 'Hiện chú thích màu cú pháp'}
            aria-label="Bật tắt chú thích màu cú pháp"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>

          {/* Switch Editor Theme button */}
          <button
            onClick={() => setEditorTheme((prev) => (prev === 'monokai' ? 'light' : 'monokai'))}
            className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 text-[11px] font-medium rounded border transition cursor-pointer shadow-xs whitespace-nowrap shrink-0 ${
              editorTheme === 'monokai'
                ? 'bg-slate-900 text-amber-300 border-slate-700 hover:bg-slate-800'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title="Đổi màu nền trình soạn thảo (Monokai hoặc Nền sáng)"
          >
            {editorTheme === 'monokai' ? (
              <>
                <Moon className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="hidden xl:inline">Monokai</span>
              </>
            ) : (
              <>
                <Sun className="w-3 h-3 text-amber-500 shrink-0" />
                <span className="hidden xl:inline">Sáng</span>
              </>
            )}
          </button>

          {activeTab === 'html' && (
            <button
              onClick={handleFormat}
              className="p-1.5 hover:text-slate-800 hover:bg-slate-200/60 rounded transition cursor-pointer shrink-0"
              title="Định dạng thụt lề mã (Format Code)"
            >
              <WrapText className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={handleCopy}
            className="p-1.5 hover:text-slate-800 hover:bg-slate-200/60 rounded transition cursor-pointer shrink-0"
            title="Sao chép toàn bộ mã"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* SYNTAX HIGHLIGHTING LEGEND BAR (Auto-collapsed on mobile/short screens, toggleable via Palette button) */}
      {showLegendBar && (
        <div
          className={`px-3 py-1.5 text-[11px] font-mono flex items-center justify-between border-b shrink-0 overflow-x-auto no-scrollbar ${
            editorTheme === 'monokai'
              ? 'bg-[#181820] border-slate-800 text-slate-300'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Palette className="w-3 h-3" />
            {activeTab === 'html' ? 'Màu cú pháp HTML:' : 'Màu cú pháp CSS:'}
          </span>

          {activeTab === 'html' ? (
            <>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].tag }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].tag }}
                  className="font-bold"
                >
                  &lt;Thẻ HTML&gt;
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].attribute }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].attribute }}
                  className="font-bold"
                >
                  thuộc_tính=
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].value }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].value }}
                  className="font-bold"
                >
                  &apos;giá_trị&apos;
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].text }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].text }}
                  className="font-medium"
                >
                  Nội dung chữ
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].cssSelector }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].cssSelector }}
                  className="font-bold"
                >
                  bộ_chọn (body, h1, .class)
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].bracket }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].bracket }}
                  className="font-bold"
                >
                  &#123; &#125;
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].cssProperty }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].cssProperty }}
                  className="font-bold"
                >
                  thuộc_tính:
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: THEME_COLORS[editorTheme].cssValue }}
                ></span>
                <span
                  style={{ color: THEME_COLORS[editorTheme].cssValue }}
                  className="font-bold"
                >
                  &apos;giá_trị&apos;;
                </span>
              </span>
            </>
          )}
        </div>
      </div>
      )}

      {/* Editor Body: Single Unified Scroll Container guaranteeing 1:1 <pre>/<textarea>/gutter alignment */}
      <div
        className={`flex-1 relative overflow-hidden ${
          editorTheme === 'monokai' ? 'bg-[#272822]' : 'bg-white'
        }`}
      >
        <div
          ref={scrollContainerRef}
          className="w-full h-full overflow-auto relative"
        >
          <div className="flex min-w-full min-h-full w-max items-stretch">
            {/* Sticky Left Line Numbers Column */}
            <div
              ref={lineNumbersRef}
              className={`sticky left-0 z-10 w-10 sm:w-12 font-mono select-none shrink-0 border-r ${
                editorTheme === 'monokai'
                  ? 'bg-[#1e1f1c] text-[#75715e] border-[#3e3d32]'
                  : 'bg-slate-50 text-slate-400 border-slate-200'
              }`}
              style={{
                paddingTop: '14px',
                paddingBottom: '32px',
                fontSize: `${fontSize}px`,
                fontFamily: editorFontFamily,
                lineHeight: `${lineHeightPx}px`,
              }}
            >
              {Array.from({ length: lineCount }).map((_, i) => {
                const lineNum = i + 1;
                const lineErrors = diagnosticsByLine.get(lineNum);
                const hasError = lineErrors && lineErrors.some((e) => e.severity === 'error');
                const hasWarning = lineErrors && lineErrors.some((e) => e.severity === 'warning');

                return (
                  <div
                    key={i}
                    onClick={() => lineErrors && handleJumpToLine(lineNum)}
                    className={`flex items-center justify-end pr-2 sm:pr-2.5 gap-1 transition ${
                      lineErrors ? 'cursor-pointer font-bold' : ''
                    } ${
                      hasError
                        ? 'text-rose-500 bg-rose-500/10'
                        : hasWarning
                        ? 'text-amber-500 bg-amber-500/10'
                        : ''
                    }`}
                    style={{ height: `${lineHeightPx}px`, lineHeight: `${lineHeightPx}px` }}
                    title={
                      lineErrors
                        ? `Dòng ${lineNum}: ${lineErrors.map((e) => e.message).join(' | ')}`
                        : undefined
                    }
                  >
                    {hasError ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block shrink-0"></span>
                    ) : hasWarning ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block shrink-0"></span>
                    ) : null}
                    <span className="tabular-nums">{lineNum}</span>
                  </div>
                );
              })}
            </div>

            {/* Unified Code Canvas: <pre> sizes canvas in flow; <textarea> overlays inset-0 with overflow-hidden */}
            <div className="relative flex-1 min-w-0 min-h-full">
              {/* Syntax Highlighted Layer (color-only spans, identical metrics to textarea) */}
              <pre
                ref={preRef}
                aria-hidden="true"
                className="relative m-0 min-w-full min-h-full font-mono pointer-events-none whitespace-pre select-none border-0 box-border"
                style={sharedCodeStyle}
                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
              />

              {/* Transparent Input Textarea (shares exact 0,0 origin and size with <pre>) */}
              <textarea
                ref={textareaRef}
                value={currentCode}
                wrap="off"
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                onKeyUp={(e) => {
                  if (
                    e.key === 'ArrowUp' ||
                    e.key === 'ArrowDown' ||
                    e.key === 'ArrowLeft' ||
                    e.key === 'ArrowRight' ||
                    e.key === 'Home' ||
                    e.key === 'End' ||
                    e.key === 'PageUp' ||
                    e.key === 'PageDown'
                  ) {
                    ensureCaretVisible(e.currentTarget.value, e.currentTarget.selectionStart);
                  }
                }}
                onClick={(e) => {
                  setAutocompleteCtx(null);
                  const target = e.currentTarget;
                  const clickedLine = target.value.slice(0, target.selectionStart).split('\n').length;
                  if (activeEditingLine !== null && clickedLine !== activeEditingLine) {
                    updateEditingLine(null);
                  }
                }}
                onBlur={() =>
                  setTimeout(() => {
                    setAutocompleteCtx(null);
                    updateEditingLine(null);
                  }, 150)
                }
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                className="absolute inset-0 w-full h-full m-0 font-mono resize-none focus:outline-none focus:ring-0 bg-transparent text-transparent selection:bg-blue-500/30 selection:text-transparent select-text overflow-hidden whitespace-pre border-0 box-border"
                style={{
                  ...sharedCodeStyle,
                  caretColor: editorTheme === 'monokai' ? '#38bdf8' : '#2563eb',
                }}
                placeholder={
                  activeTab === 'html'
                    ? '<!-- Nhập mã HTML tại đây... -->'
                    : '/* Nhập quy tắc CSS tại đây... */'
                }
              />
            </div>
          </div>
        </div>

        {/* INTELLISENSE AUTOCOMPLETE DROPDOWN POPUP (Positioned relative to visible editor viewport) */}
        {autocompleteCtx && autocompleteCtx.items.length > 0 && (
          <div
            style={{
              top: `${caretCoords.top}px`,
              left: `min(${caretCoords.left}px, calc(100% - 190px))`,
            }}
            className="absolute z-40 min-w-[165px] max-w-[min(340px,calc(100%-16px))] bg-[#f3f3f3] border border-[#b9b9b9] shadow-xl rounded-[2px] overflow-hidden select-none"
          >
              <div
                ref={popupListRef}
                className="max-h-[264px] overflow-y-auto divide-y-0"
              >
                {autocompleteCtx.items.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const q = autocompleteCtx.query.toLowerCase();
                  const labelLower = item.label.toLowerCase();
                  const hasPrefixMatch = q.length > 0 && labelLower.startsWith(q);
                  const matchedPart = hasPrefixMatch ? item.label.slice(0, q.length) : '';
                  const restPart = hasPrefixMatch ? item.label.slice(q.length) : item.label;

                  const isWrench =
                    item.kind === 'tag' || item.kind === 'attr' || item.kind === 'css';

                  return (
                    <div
                      key={item.id}
                      onMouseDown={(e) => {
                        e.preventDefault(); // Keep focus inside textarea
                        applyCompletion(item);
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`h-[22px] px-2 flex items-center justify-between gap-4 cursor-pointer font-mono text-[13px] leading-none ${
                        isSelected
                          ? 'bg-[#0066cc] text-white'
                          : 'bg-[#f3f3f3] hover:bg-[#e4e6f1] text-[#1e1e1e]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {/* Icon: Wrench (🔧) or Snippet Box (▢ with dotted bottom) matching screenshot */}
                        {isWrench ? (
                          <svg
                            viewBox="0 0 16 16"
                            className="w-3.5 h-3.5 shrink-0"
                            fill="none"
                          >
                            <path
                              d="M13.2 2.8a3.2 3.2 0 0 0-4.1 3.9L3.3 12.5a1.2 1.2 0 0 0 1.7 1.7l5.8-5.8a3.2 3.2 0 0 0 3.9-4.1l-1.9 1.9-1.5-.3-.3-1.5 2.2-1.6Z"
                              fill={isSelected ? '#ffffff' : '#e8e8e8'}
                              stroke={isSelected ? '#d0e8ff' : '#6b6b6b'}
                              strokeWidth="1.15"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 16 16"
                            className="w-3.5 h-3.5 shrink-0"
                            fill="none"
                          >
                            {/* Top, left, right solid border */}
                            <path
                              d="M2.5 12V2.5h11V12"
                              stroke={isSelected ? '#ffffff' : '#6b6b6b'}
                              strokeWidth="1.2"
                            />
                            {/* Bottom dotted border */}
                            <line
                              x1="2.5"
                              y1="13.5"
                              x2="13.5"
                              y2="13.5"
                              stroke={isSelected ? '#ffffff' : '#6b6b6b'}
                              strokeWidth="1.2"
                              strokeDasharray="1.5 1.5"
                            />
                          </svg>
                        )}

                        {/* Label with bold blue prefix highlight */}
                        <span className="truncate tracking-tight">
                          {hasPrefixMatch ? (
                            <>
                              <span
                                className={
                                  isSelected
                                    ? 'font-bold text-white'
                                    : 'font-bold text-[#0066cc]'
                                }
                              >
                                {matchedPart}
                              </span>
                              <span className={isSelected ? 'text-white' : 'text-[#1e1e1e]'}>
                                {restPart}
                              </span>
                            </>
                          ) : (
                            <span>{item.label}</span>
                          )}
                        </span>
                      </div>

                      {/* Subtle right-side preview hint */}
                      <span
                        className={`text-[10px] truncate max-w-[145px] ${
                          isSelected ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        {item.kind === 'id-snippet'
                          ? `<${item.tagName} id="">`
                          : item.kind === 'class-snippet'
                          ? `<${item.tagName} class="">`
                          : item.detail.split('—')[0].trim()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
      </div>

      {/* EXPERT ERROR DIAGNOSTICS & GUIDANCE DRAWER (Chuyên gia phát hiện lỗi & hướng dẫn học sinh tự sửa) */}
      {diagnostics.length > 0 && showDiagnostics && (
        <div className="border-t border-rose-200/90 bg-rose-50/80 max-h-52 flex flex-col shrink-0 animate-in slide-in-from-bottom-2 duration-150">
          {/* Diagnostics Header Bar */}
          <div className="px-3 py-1.5 bg-rose-100/90 border-b border-rose-200 flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-bold text-slate-900 text-xs">
                Chuyên gia phát hiện {diagnostics.length} điểm cần sửa:
              </span>
              <span className="text-[10px] bg-rose-200 text-rose-800 px-1.5 py-0.5 rounded font-mono font-bold">
                {errorCount} lỗi • {warningCount} lưu ý
              </span>
              <span className="text-[11px] text-rose-700/90 italic hidden md:inline">
                (Đọc kỹ hướng dẫn dưới đây và tự tay gõ sửa để rèn luyện kỹ năng)
              </span>
            </div>
            <button
              onClick={() => setShowDiagnostics(false)}
              className="text-slate-500 hover:text-slate-800 p-0.5 rounded cursor-pointer"
              title="Thu gọn bảng báo lỗi"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Diagnostics Error List */}
          <div className="p-2.5 overflow-y-auto space-y-2 text-xs">
            {diagnostics.map((diag) => (
              <div
                key={diag.id}
                className={`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 transition shadow-2xs ${
                  diag.severity === 'error'
                    ? 'bg-white border-rose-200 text-slate-800'
                    : 'bg-white border-amber-200 text-slate-800'
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono shrink-0 mt-0.5 ${
                      diag.severity === 'error'
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                    }`}
                  >
                    Dòng {diag.line}
                  </span>
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 leading-snug">
                      {diag.message}
                    </p>
                    {diag.suggestion && (
                      <div className="text-[11px] bg-amber-50/70 border border-amber-200/80 rounded-md p-1.5 text-slate-700 flex items-start gap-1.5">
                        <span className="text-amber-800 font-bold shrink-0">💡 Hướng dẫn em tự sửa:</span>
                        <span className="leading-relaxed font-medium">{diag.suggestion}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 sm:self-center">
                  <button
                    onClick={() => handleJumpToLine(diag.line)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1.5 rounded-md transition cursor-pointer shadow-2xs"
                    title="Đưa con trỏ soạn thảo đến đúng dòng này để em tự gõ sửa"
                  >
                    <PenTool className="w-3.5 h-3.5 text-blue-600" />
                    <span>Đến dòng {diag.line} tự sửa</span>
                    <ArrowRight className="w-3 h-3 text-blue-500" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Editor Footer Status (Strictly single-line, zero wrapping on all devices) */}
      <div
        className={`${
          isCompactHeight ? 'h-6' : 'h-7'
        } px-2.5 sm:px-3 flex items-center justify-between gap-2 text-[11px] shrink-0 border-t overflow-x-auto no-scrollbar whitespace-nowrap ${
          editorTheme === 'monokai'
            ? 'bg-[#1e1f1c] text-slate-400 border-[#3e3d32]'
            : 'bg-slate-50 text-slate-500 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <span className="flex items-center gap-1.5 shrink-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                errorCount > 0
                  ? 'bg-rose-500'
                  : warningCount > 0
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
            ></span>
            <span className="hidden xl:inline">{activeTab === 'html' ? 'HTML5 Document' : 'CSS Stylesheet'}</span>
            <span className="inline xl:hidden">{activeTab === 'html' ? 'HTML5' : 'CSS'}</span>
          </span>
          <span className="tabular-nums shrink-0">{lineCount} dòng</span>
          <span className="tabular-nums hidden sm:inline shrink-0">{currentCode.length} ký tự</span>

          {diagnostics.length > 0 && (
            <button
              onClick={() => setShowDiagnostics((prev) => !prev)}
              className="text-rose-600 font-bold hover:underline cursor-pointer shrink-0"
            >
              {errorCount > 0
                ? `Có ${errorCount} lỗi (xem)`
                : `Có ${warningCount} lưu ý`}
            </button>
          )}
        </div>
        <div className="hidden xl:flex items-center gap-2 text-slate-400 shrink-0">
          <span>Tab: 2 spaces</span>
          <span>UTF-8</span>
        </div>
      </div>
    </section>
  );
};


