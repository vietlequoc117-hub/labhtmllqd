// High-performance, character-exact HTML & CSS syntax highlighter for high school students.
// CRITICAL INVARIANT:
// 1. Every single character (including spaces, tabs, and newlines) in `code` MUST be emitted
//    exactly once in the same order so the <pre> highlight layer aligns 1:1 with <textarea>.
// 2. Spans set ONLY `color` (never font-weight or font-style) so glyph widths and line heights
//    are 100% identical between <pre> and <textarea> on all operating systems and fonts.

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Wraps only the non-whitespace core of `raw` in a color span while preserving leading & trailing
// whitespace verbatim ONCE (never duplicating pure-whitespace chunks such as "\n  ").
function wrapTrimmed(raw: string, color: string): string {
  if (!raw) return '';
  const startIdx = raw.search(/\S/);
  if (startIdx === -1) {
    return escapeHtml(raw);
  }
  const trailingMatch = raw.match(/\s*$/);
  const endIdx = trailingMatch ? raw.length - trailingMatch[0].length : raw.length;
  const leading = raw.slice(0, startIdx);
  const core = raw.slice(startIdx, endIdx);
  const trailing = raw.slice(endIdx);
  return (
    escapeHtml(leading) +
    `<span style="color: ${color};">${escapeHtml(core)}</span>` +
    escapeHtml(trailing)
  );
}

export type EditorTheme = 'monokai' | 'light';

export interface HighlightColors {
  tag: string;
  attribute: string;
  value: string;
  bracket: string;
  operator: string;
  text: string;
  comment: string;
  cssSelector: string;
  cssProperty: string;
  cssValue: string;
}

export const THEME_COLORS: Record<EditorTheme, HighlightColors> = {
  monokai: {
    tag: '#f43f5e',
    attribute: '#a3e635',
    value: '#facc15',
    bracket: '#cbd5e1',
    operator: '#e2e8f0',
    text: '#f8fafc',
    comment: '#94a3b8',
    cssSelector: '#f43f5e',
    cssProperty: '#38bdf8',
    cssValue: '#facc15',
  },
  light: {
    tag: '#e11d48',
    attribute: '#16a34a',
    value: '#b45309',
    bracket: '#475569',
    operator: '#64748b',
    text: '#0f172a',
    comment: '#64748b',
    cssSelector: '#e11d48',
    cssProperty: '#0284c7',
    cssValue: '#d97706',
  },
};

export function highlightHtmlCode(code: string, theme: EditorTheme = 'light'): string {
  const colors = THEME_COLORS[theme];
  let result = '';
  let i = 0;
  const len = code.length;

  while (i < len) {
    // 1. HTML Comment <!-- ... -->
    if (code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i + 4);
      if (end !== -1) {
        const comment = code.slice(i, end + 3);
        result += `<span style="color: ${colors.comment};">${escapeHtml(comment)}</span>`;
        i = end + 3;
        continue;
      } else {
        const comment = code.slice(i);
        result += `<span style="color: ${colors.comment};">${escapeHtml(comment)}</span>`;
        i = len;
        break;
      }
    }

    // 2. <style> tag and embedded CSS content
    if (code[i] === '<' && /^<style(?:\s[^>]*)?>/i.test(code.slice(i))) {
      const match = code.slice(i).match(/^<style(?:\s[^>]*)?>/i);
      if (match) {
        const openTag = match[0];
        result += highlightTagBlock(openTag, colors);
        i += openTag.length;

        const closeIndex = code.slice(i).search(/<\/style>/i);
        if (closeIndex !== -1) {
          const cssCode = code.slice(i, i + closeIndex);
          result += highlightCssCode(cssCode, theme, true);
          i += closeIndex;
        } else {
          // Unclosed <style> while typing: highlight remainder as embedded CSS
          const cssCode = code.slice(i);
          result += highlightCssCode(cssCode, theme, true);
          i = len;
        }
        continue;
      }
    }

    // 3. Closing tag </tag>
    if (code.startsWith('</', i)) {
      const end = code.indexOf('>', i + 2);
      const tagContent = end !== -1 ? code.slice(i, end + 1) : code.slice(i);
      result += highlightTagBlock(tagContent, colors);
      i += tagContent.length;
      continue;
    }

    // 4. Opening or self-closing tag <tag ...>
    if (code[i] === '<') {
      const end = code.indexOf('>', i + 1);
      const tagContent = end !== -1 ? code.slice(i, end + 1) : code.slice(i);
      result += highlightTagBlock(tagContent, colors);
      i += tagContent.length;
      continue;
    }

    // 5. Plain text content between tags
    let nextTagIndex = code.indexOf('<', i);
    if (nextTagIndex === -1) {
      nextTagIndex = len;
    }
    const textChunk = code.slice(i, nextTagIndex);
    result += `<span style="color: ${colors.text};">${escapeHtml(textChunk)}</span>`;
    i = nextTagIndex;
  }

  // Reserve height for trailing newline or empty document in <pre> (matches <textarea>)
  if (code.length === 0 || code.endsWith('\n')) {
    result += ' ';
  }

  return result;
}

// Tokenize a single tag block like <p style="color: #dc2626;"> or </p>
function highlightTagBlock(tagBlock: string, colors: HighlightColors): string {
  let out = '';
  let j = 0;
  const len = tagBlock.length;

  // Opening bracket
  if (tagBlock.startsWith('</', j)) {
    out += `<span style="color: ${colors.bracket};">&lt;/</span>`;
    j += 2;
  } else if (tagBlock.startsWith('<', j)) {
    out += `<span style="color: ${colors.bracket};">&lt;</span>`;
    j += 1;
  }

  // !DOCTYPE or tag name
  const docMatch = tagBlock.slice(j).match(/^!DOCTYPE\s+html/i);
  if (docMatch) {
    out += `<span style="color: ${colors.tag};">${escapeHtml(docMatch[0])}</span>`;
    j += docMatch[0].length;
  } else {
    const tagNameMatch = tagBlock.slice(j).match(/^([a-zA-Z0-9-]+)/);
    if (tagNameMatch) {
      const tagName = tagNameMatch[1];
      out += `<span style="color: ${colors.tag};">${escapeHtml(tagName)}</span>`;
      j += tagName.length;
    }
  }

  // Attributes until > or />
  while (j < len) {
    if (tagBlock.startsWith('/>', j)) {
      out += `<span style="color: ${colors.bracket};">/&gt;</span>`;
      j += 2;
      continue;
    }
    if (tagBlock[j] === '>') {
      out += `<span style="color: ${colors.bracket};">&gt;</span>`;
      j += 1;
      continue;
    }

    if (/\s/.test(tagBlock[j])) {
      out += escapeHtml(tagBlock[j]);
      j++;
      continue;
    }

    const attrMatch = tagBlock.slice(j).match(/^([a-zA-Z0-9_:@.-]+)/);
    if (attrMatch) {
      const attrName = attrMatch[1];
      out += `<span style="color: ${colors.attribute};">${escapeHtml(attrName)}</span>`;
      j += attrName.length;

      while (j < len && /\s/.test(tagBlock[j])) {
        out += escapeHtml(tagBlock[j]);
        j++;
      }

      if (j < len && tagBlock[j] === '=') {
        out += `<span style="color: ${colors.operator};">=</span>`;
        j++;

        while (j < len && /\s/.test(tagBlock[j])) {
          out += escapeHtml(tagBlock[j]);
          j++;
        }

        if (j < len && (tagBlock[j] === '"' || tagBlock[j] === "'")) {
          const quote = tagBlock[j];
          let endQuote = tagBlock.indexOf(quote, j + 1);
          if (endQuote === -1) endQuote = len - 1;
          const quotedVal = tagBlock.slice(j, endQuote + 1);
          out += `<span style="color: ${colors.value};">${escapeHtml(quotedVal)}</span>`;
          j = endQuote + 1;
        } else if (j < len) {
          const unquotedMatch = tagBlock.slice(j).match(/^([^>\s/]+)/);
          if (unquotedMatch) {
            const val = unquotedMatch[1];
            out += `<span style="color: ${colors.value};">${escapeHtml(val)}</span>`;
            j += val.length;
          }
        }
      }
      continue;
    }

    out += escapeHtml(tagBlock[j]);
    j++;
  }

  return out;
}

export function highlightCssCode(
  code: string,
  theme: EditorTheme = 'light',
  isEmbedded: boolean = false
): string {
  const colors = THEME_COLORS[theme];
  let result = '';
  let i = 0;
  const len = code.length;
  let inBlock = false;

  while (i < len) {
    // 1. CSS Comment /* ... */
    if (code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2);
      if (end !== -1) {
        const comment = code.slice(i, end + 2);
        result += `<span style="color: ${colors.comment};">${escapeHtml(comment)}</span>`;
        i = end + 2;
        continue;
      } else {
        const comment = code.slice(i);
        result += `<span style="color: ${colors.comment};">${escapeHtml(comment)}</span>`;
        i = len;
        break;
      }
    }

    // 2. Block open {
    if (code[i] === '{') {
      result += `<span style="color: ${colors.bracket};">{</span>`;
      inBlock = true;
      i++;
      continue;
    }

    // 3. Block close }
    if (code[i] === '}') {
      result += `<span style="color: ${colors.bracket};">}</span>`;
      inBlock = false;
      i++;
      continue;
    }

    // 4. Inside declaration block { ... }
    if (inBlock) {
      if (/\s/.test(code[i])) {
        result += escapeHtml(code[i]);
        i++;
        continue;
      }

      if (code[i] === ';') {
        result += `<span style="color: ${colors.operator};">;</span>`;
        i++;
        continue;
      }

      // Stop before any comment, colon, semicolon, or closing brace
      const commentIdx = code.indexOf('/*', i);
      const colonIdx = code.indexOf(':', i);
      const semiIdx = code.indexOf(';', i);
      const braceIdx = code.indexOf('}', i);

      const hasColonFirst =
        colonIdx !== -1 &&
        (commentIdx === -1 || colonIdx < commentIdx) &&
        (semiIdx === -1 || colonIdx < semiIdx) &&
        (braceIdx === -1 || colonIdx < braceIdx);

      if (hasColonFirst) {
        const rawProp = code.slice(i, colonIdx);
        result += wrapTrimmed(rawProp, colors.cssProperty);
        result += `<span style="color: ${colors.operator};">:</span>`;
        i = colonIdx + 1;

        // Value runs up to next ';', '}', or '/*'
        let valEnd = len;
        const nextSemi = code.indexOf(';', i);
        const nextBrace = code.indexOf('}', i);
        const nextComment = code.indexOf('/*', i);
        if (nextSemi !== -1) valEnd = Math.min(valEnd, nextSemi);
        if (nextBrace !== -1) valEnd = Math.min(valEnd, nextBrace);
        if (nextComment !== -1) valEnd = Math.min(valEnd, nextComment);

        const rawVal = code.slice(i, valEnd);
        result += wrapTrimmed(rawVal, colors.cssValue);
        i = valEnd;
        continue;
      }

      // Partial declaration without colon yet
      result += escapeHtml(code[i]);
      i++;
      continue;
    }

    // 5. Outside declaration block: Selector (stop before '{' or '/*')
    let nextStop = len;
    const nextBrace = code.indexOf('{', i);
    const nextComment = code.indexOf('/*', i);
    if (nextBrace !== -1) nextStop = Math.min(nextStop, nextBrace);
    if (nextComment !== -1) nextStop = Math.min(nextStop, nextComment);

    if (nextStop > i) {
      const rawSelector = code.slice(i, nextStop);
      result += wrapTrimmed(rawSelector, colors.cssSelector);
      i = nextStop;
      continue;
    }

    result += escapeHtml(code[i]);
    i++;
  }

  if (!isEmbedded && (code.length === 0 || code.endsWith('\n'))) {
    result += ' ';
  }

  return result;
}
