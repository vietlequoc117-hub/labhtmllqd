// Senior HTML5 & CSS3 IntelliSense Autocomplete Engine
// Provides VS Code / Sublime style tag, #id, .class, attribute, CSS selector, and CSS property suggestions
// with clear Vietnamese explanations for Tin học 12 students.

export type CompletionItemKind = 'tag' | 'snippet' | 'id-snippet' | 'class-snippet' | 'attr' | 'css';

export interface CompletionItem {
  id: string;
  label: string;          // e.g. "body", "h1", "p", "h1#", "h1.", "padding"
  tagName: string;        // e.g. "body", "h1", "p"
  kind: CompletionItemKind;
  detail: string;         // Clear Vietnamese explanation shown right next to the label
  insertText: string;     // Full text to insert replacing the trigger token
  cursorOffset: number;   // Cursor offset relative to start of insertText
}

export interface AutocompleteContext {
  items: CompletionItem[];
  replaceStart: number;   // Selection index where replacement starts
  replaceEnd: number;     // Selection index where replacement ends
  query: string;          // Current typed prefix (e.g. "b", "h1", "p", "pad")
  triggerType: 'html-tag' | 'html-close-tag' | 'html-attr' | 'css-prop' | 'css-selector';
}

interface TagSpec {
  name: string;
  description: string;
  isVoid?: boolean;
  noIdClass?: boolean;
  snippetInsert?: string;       // Optional custom snippet for the 2nd 'snippet' item (with '$' as cursor marker)
  defaultTagInsert?: string;    // Optional custom insert for the 1st 'tag' item (with '$' as cursor marker)
}

const HTML_TAG_SPECS: TagSpec[] = [
  // Document Structure (Bài 7, Bài 13, Bài 18)
  { name: 'html', description: 'Thẻ gốc tài liệu HTML', noIdClass: true },
  { name: 'head', description: 'Phần khai báo đầu trang', noIdClass: true },
  { name: 'title', description: 'Tiêu đề trên thanh trình duyệt', noIdClass: true },
  { name: 'body', description: 'Phần thân chứa nội dung trang', noIdClass: true },
  {
    name: 'meta',
    description: 'Khai báo siêu dữ liệu (UTF-8)',
    isVoid: true,
    noIdClass: true,
    defaultTagInsert: '<meta charset="UTF-8">',
  },
  {
    name: 'link',
    description: 'Liên kết tệp CSS ngoài',
    isVoid: true,
    noIdClass: true,
    defaultTagInsert: '<link rel="stylesheet" href="style.css">',
  },
  { name: 'style', description: 'Khối mã CSS nội tuyến', noIdClass: true },

  // Headings & Text (Bài 7, Bài 8)
  { name: 'h1', description: 'Tiêu đề cấp 1 (lớn nhất)' },
  { name: 'h2', description: 'Tiêu đề cấp 2' },
  { name: 'h3', description: 'Tiêu đề cấp 3' },
  { name: 'h4', description: 'Tiêu đề cấp 4' },
  { name: 'h5', description: 'Tiêu đề cấp 5' },
  { name: 'h6', description: 'Tiêu đề cấp 6 (nhỏ nhất)' },
  { name: 'p', description: 'Đoạn văn bản' },
  { name: 'div', description: 'Khối chứa phân vùng (Block)' },
  { name: 'span', description: 'Vùng chữ nội dòng (Inline)' },
  { name: 'br', description: 'Ngắt xuống dòng', isVoid: true, noIdClass: true },
  { name: 'hr', description: 'Đường kẻ ngang phân cách', isVoid: true, noIdClass: true },

  // Inline formatting (Bài 8)
  { name: 'b', description: 'In đậm văn bản' },
  { name: 'strong', description: 'In đậm nhấn mạnh quan trọng' },
  { name: 'i', description: 'In nghiêng văn bản' },
  { name: 'em', description: 'In nghiêng nhấn mạnh' },
  { name: 'u', description: 'Gạch chân văn bản' },
  { name: 'mark', description: 'Tô sáng nổi bật văn bản' },
  { name: 'del', description: 'Gạch ngang chữ đã xóa' },
  { name: 'ins', description: 'Văn bản chèn thêm' },
  { name: 'small', description: 'Chữ kích thước nhỏ' },
  { name: 'sub', description: 'Chỉ số dưới (H₂O)' },
  { name: 'sup', description: 'Chỉ số trên (x²)' },
  { name: 'blockquote', description: 'Khối trích dẫn dài' },
  { name: 'pre', description: 'Giữ nguyên khoảng trắng, xuống dòng' },
  { name: 'code', description: 'Đoạn mã lập trình' },

  // Links & Media (Bài 10, Bài 11)
  {
    name: 'a',
    description: 'Siêu liên kết (Hyperlink)',
    snippetInsert: '<a href="$"></a>',
  },
  {
    name: 'img',
    description: 'Chèn hình ảnh',
    isVoid: true,
    defaultTagInsert: '<img src="$" alt="">',
    snippetInsert: '<img src="$" alt="" width="200">',
  },
  {
    name: 'video',
    description: 'Chèn video phát trực tiếp',
    snippetInsert: '<video src="$" controls width="320"></video>',
  },
  {
    name: 'audio',
    description: 'Chèn tệp âm thanh',
    snippetInsert: '<audio src="$" controls></audio>',
  },
  {
    name: 'iframe',
    description: 'Khung nhúng trang web con',
    snippetInsert: '<iframe src="$" width="100%" height="250"></iframe>',
  },
  {
    name: 'source',
    description: 'Nguồn tệp đa phương tiện',
    isVoid: true,
    noIdClass: true,
    defaultTagInsert: '<source src="$" type="video/mp4">',
  },

  // Lists & Tables (Bài 9)
  { name: 'ul', description: 'Danh sách không thứ tự' },
  { name: 'ol', description: 'Danh sách có thứ tự (1, 2, 3)' },
  { name: 'li', description: 'Mục trong danh sách' },
  { name: 'dl', description: 'Danh sách mô tả' },
  { name: 'dt', description: 'Thuật ngữ cần mô tả' },
  { name: 'dd', description: 'Nội dung giải thích thuật ngữ' },
  {
    name: 'table',
    description: 'Bảng dữ liệu HTML',
    snippetInsert: '<table border="1">\n  <tr>\n    <th>$</th>\n  </tr>\n</table>',
  },
  { name: 'caption', description: 'Tiêu đề của bảng' },
  { name: 'tr', description: 'Hàng trong bảng (Table Row)' },
  { name: 'th', description: 'Ô tiêu đề bảng (in đậm)' },
  { name: 'td', description: 'Ô dữ liệu bảng' },
  { name: 'thead', description: 'Phần đầu bảng' },
  { name: 'tbody', description: 'Phần thân bảng' },
  { name: 'tfoot', description: 'Phần chân bảng' },

  // Forms (Bài 12)
  {
    name: 'form',
    description: 'Biểu mẫu thu thập thông tin',
    snippetInsert: '<form action="#" method="post">\n  $\n</form>',
  },
  { name: 'label', description: 'Nhãn mô tả cho ô nhập liệu', snippetInsert: '<label for="$"></label>' },
  {
    name: 'input',
    description: 'Ô nhập liệu dữ liệu',
    isVoid: true,
    defaultTagInsert: '<input type="$">',
    snippetInsert: '<input type="text" name="$" placeholder="">',
  },
  { name: 'textarea', description: 'Ô nhập văn bản nhiều dòng', snippetInsert: '<textarea rows="4" cols="30">$</textarea>' },
  { name: 'button', description: 'Nút bấm tương tác', snippetInsert: '<button type="submit">$</button>' },
  { name: 'select', description: 'Danh sách chọn thả xuống' },
  { name: 'option', description: 'Lựa chọn trong danh sách', snippetInsert: '<option value="$"></option>' },
  { name: 'fieldset', description: 'Khung nhóm các ô biểu mẫu' },
  { name: 'legend', description: 'Tiêu đề của khung biểu mẫu' },

  // Semantic Layout (Bài 18)
  { name: 'header', description: 'Phần đầu trang web' },
  { name: 'nav', description: 'Thanh điều hướng liên kết' },
  { name: 'main', description: 'Nội dung chính của trang' },
  { name: 'section', description: 'Khu vực chuyên mục nội dung' },
  { name: 'article', description: 'Khối bài viết độc lập' },
  { name: 'aside', description: 'Cột nội dung phụ bên cạnh' },
  { name: 'footer', description: 'Phần chân trang web' },
  { name: 'figure', description: 'Khối hình ảnh minh họa' },
  { name: 'figcaption', description: 'Chú thích cho hình ảnh' },
];

function buildCompletionFromTemplate(
  id: string,
  label: string,
  tagName: string,
  kind: CompletionItemKind,
  detail: string,
  templateWithDollar: string
): CompletionItem {
  const dollarIdx = templateWithDollar.indexOf('$');
  if (dollarIdx === -1) {
    return {
      id,
      label,
      tagName,
      kind,
      detail,
      insertText: templateWithDollar,
      cursorOffset: templateWithDollar.length,
    };
  }
  const cleanInsert =
    templateWithDollar.slice(0, dollarIdx) + templateWithDollar.slice(dollarIdx + 1);
  return {
    id,
    label,
    tagName,
    kind,
    detail,
    insertText: cleanInsert,
    cursorOffset: dollarIdx,
  };
}

// Pre-build all HTML tag completion items with clear Vietnamese explanations
const ALL_HTML_TAG_ITEMS: CompletionItem[] = [];

for (const spec of HTML_TAG_SPECS) {
  const t = spec.name;

  // 1. Wrench icon item: 🔧 tag   <Vietnamese explanation>
  const defaultTemplate = spec.defaultTagInsert
    ? spec.defaultTagInsert
    : spec.isVoid
    ? `<${t}>`
    : `<${t}>$</${t}>`;

  ALL_HTML_TAG_ITEMS.push(
    buildCompletionFromTemplate(
      `tag-${t}`,
      t,
      t,
      'tag',
      spec.description,
      defaultTemplate
    )
  );

  // 2. Snippet box icon item: ▢ tag (only add distinct snippet if tag has custom attributes template, or keep standard snippet)
  if (spec.snippetInsert) {
    ALL_HTML_TAG_ITEMS.push(
      buildCompletionFromTemplate(
        `snippet-${t}`,
        t,
        t,
        'snippet',
        `Mẫu <${t}> đầy đủ thuộc tính`,
        spec.snippetInsert
      )
    );
  }

  // 3 & 4. ▢ tag# and ▢ tag.
  if (!spec.noIdClass) {
    const idTemplate = spec.isVoid
      ? `<${t} id="$">`
      : `<${t} id="$"></${t}>`;

    ALL_HTML_TAG_ITEMS.push(
      buildCompletionFromTemplate(
        `id-${t}`,
        `${t}#`,
        t,
        'id-snippet',
        `${spec.description} (kèm id)`,
        idTemplate
      )
    );

    const classTemplate = spec.isVoid
      ? `<${t} class="$">`
      : `<${t} class="$"></${t}>`;

    ALL_HTML_TAG_ITEMS.push(
      buildCompletionFromTemplate(
        `class-${t}`,
        `${t}.`,
        t,
        'class-snippet',
        `${spec.description} (kèm class)`,
        classTemplate
      )
    );
  }
}

// Pre-build CSS element selector items (for style.css & inside <style>...</style>)
const CSS_SELECTOR_ITEMS: CompletionItem[] = HTML_TAG_SPECS.filter(
  (s) => !['html', 'head', 'title', 'meta', 'link', 'style', 'source', 'br'].includes(s.name)
).map((spec) =>
  buildCompletionFromTemplate(
    `css-sel-${spec.name}`,
    spec.name,
    spec.name,
    'css',
    `Thẻ ${spec.description.charAt(0).toLowerCase() + spec.description.slice(1)}`,
    `${spec.name} {\n  $\n}`
  )
);

// Common HTML attributes for attribute completion inside an open tag `<tag attr`
const HTML_ATTRIBUTES: Array<{ name: string; detail: string; template: string }> = [
  { name: 'class', detail: 'Tên lớp CSS', template: 'class="$"' },
  { name: 'id', detail: 'Định danh duy nhất', template: 'id="$"' },
  { name: 'style', detail: 'CSS nội tuyến (Inline)', template: 'style="$"' },
  { name: 'href', detail: 'Địa chỉ liên kết (URL)', template: 'href="$"' },
  { name: 'src', detail: 'Đường dẫn ảnh/video/âm thanh', template: 'src="$"' },
  { name: 'alt', detail: 'Văn bản mô tả ảnh', template: 'alt="$"' },
  { name: 'target', detail: 'Cách mở liên kết (_blank)', template: 'target="_blank"' },
  { name: 'type', detail: 'Loại ô input / nút bấm', template: 'type="$"' },
  { name: 'name', detail: 'Tên trường dữ liệu form', template: 'name="$"' },
  { name: 'value', detail: 'Giá trị mặc định', template: 'value="$"' },
  { name: 'placeholder', detail: 'Chữ gợi ý mờ trong ô nhập', template: 'placeholder="$"' },
  { name: 'rowspan', detail: 'Gộp ô theo hàng dọc', template: 'rowspan="$"' },
  { name: 'colspan', detail: 'Gộp ô theo cột ngang', template: 'colspan="$"' },
  { name: 'border', detail: 'Độ dày đường viền bảng', template: 'border="1"' },
  { name: 'width', detail: 'Chiều rộng (px hoặc %)', template: 'width="$"' },
  { name: 'height', detail: 'Chiều cao (px)', template: 'height="$"' },
  { name: 'controls', detail: 'Thanh điều khiển video/audio', template: 'controls' },
  { name: 'required', detail: 'Bắt buộc nhập dữ liệu', template: 'required' },
  { name: 'checked', detail: 'Chọn sẵn radio/checkbox', template: 'checked' },
  { name: 'for', detail: 'Gắn nhãn <label> với id ô nhập', template: 'for="$"' },
];

// Common CSS properties for CSS tab and inside <style>...</style>
const CSS_PROPERTIES: Array<{ name: string; detail: string; template: string }> = [
  { name: 'color', detail: 'Màu chữ', template: 'color: $;' },
  { name: 'background-color', detail: 'Màu nền', template: 'background-color: $;' },
  { name: 'background', detail: 'Nền phần tử (màu/ảnh)', template: 'background: $;' },
  { name: 'font-size', detail: 'Cỡ chữ (px, rem)', template: 'font-size: $px;' },
  { name: 'font-family', detail: 'Phông chữ', template: 'font-family: Arial, sans-serif;' },
  { name: 'font-weight', detail: 'Độ đậm chữ (bold)', template: 'font-weight: bold;' },
  { name: 'font-style', detail: 'Kiểu chữ nghiêng (italic)', template: 'font-style: italic;' },
  { name: 'text-align', detail: 'Căn lề văn bản', template: 'text-align: center;' },
  { name: 'text-decoration', detail: 'Gạch chân / bỏ gạch chân', template: 'text-decoration: none;' },
  { name: 'text-transform', detail: 'Chuyển chữ hoa / thường', template: 'text-transform: uppercase;' },
  { name: 'line-height', detail: 'Chiều cao dòng chữ', template: 'line-height: 1.6;' },
  { name: 'letter-spacing', detail: 'Khoảng cách giữa các ký tự', template: 'letter-spacing: $px;' },
  { name: 'border', detail: 'Đường viền khung', template: 'border: 1px solid $;' },
  { name: 'border-radius', detail: 'Bo tròn góc viền', template: 'border-radius: $px;' },
  { name: 'border-collapse', detail: 'Gộp đường viền bảng', template: 'border-collapse: collapse;' },
  { name: 'border-bottom', detail: 'Đường viền cạnh dưới', template: 'border-bottom: 1px solid $;' },
  { name: 'border-left', detail: 'Đường viền cạnh trái', template: 'border-left: 4px solid $;' },
  { name: 'margin', detail: 'Khoảng cách lề ngoài', template: 'margin: $px;' },
  { name: 'padding', detail: 'Khoảng đệm bên trong', template: 'padding: $px;' },
  { name: 'width', detail: 'Chiều rộng phần tử', template: 'width: $px;' },
  { name: 'height', detail: 'Chiều cao phần tử', template: 'height: $px;' },
  { name: 'max-width', detail: 'Chiều rộng tối đa', template: 'max-width: $px;' },
  { name: 'display', detail: 'Chế độ hiển thị (block, flex)', template: 'display: $;' },
  { name: 'gap', detail: 'Khoảng cách giữa các phần tử', template: 'gap: $px;' },
  { name: 'justify-content', detail: 'Căn ngang trong Flex/Grid', template: 'justify-content: center;' },
  { name: 'align-items', detail: 'Căn dọc trong Flex/Grid', template: 'align-items: center;' },
  { name: 'box-sizing', detail: 'Cách tính kích thước hộp', template: 'box-sizing: border-box;' },
  { name: 'box-shadow', detail: 'Đổ bóng khối hộp', template: 'box-shadow: 0 4px 10px rgba(0,0,0,0.1);' },
  { name: 'list-style-type', detail: 'Kiểu dấu đầu dòng danh sách', template: 'list-style-type: $;' },
  { name: 'cursor', detail: 'Hình dạng con trỏ chuột', template: 'cursor: pointer;' },
  { name: 'opacity', detail: 'Độ trong suốt (0 đến 1)', template: 'opacity: $;' },
];

// Helper: Check if cursor in index.html is inside a <style>...</style> block
function isInsideStyleTag(textBefore: string): boolean {
  const lastOpenStyle = textBefore.search(/<style(?:\s[^>]*)?>(?![\s\S]*<style(?:\s[^>]*)?>)/i);
  if (lastOpenStyle === -1) return false;
  const lastCloseStyle = textBefore.search(/<\/style>(?![\s\S]*<\/style>)/i);
  return lastOpenStyle > lastCloseStyle;
}

// Shared CSS completion helper (handles both properties inside `{}` and tag selectors outside `{}`)
function getCssAutocomplete(
  textBefore: string,
  cursorPos: number
): AutocompleteContext | null {
  const lastOpenBrace = textBefore.lastIndexOf('{');
  const lastCloseBrace = textBefore.lastIndexOf('}');
  const currentLineBefore = textBefore.split('\n').pop() || '';

  // Inside `{ ... }` -> suggest CSS properties
  if (lastOpenBrace > lastCloseBrace) {
    const cssPropMatch = currentLineBefore.match(/^\s*([a-zA-Z-]+)$/);
    if (cssPropMatch) {
      const propQuery = cssPropMatch[1].toLowerCase();
      const matchedProps = CSS_PROPERTIES.filter((p) =>
        p.name.startsWith(propQuery)
      ).map((p) =>
        buildCompletionFromTemplate(
          `css-${p.name}`,
          p.name,
          p.name,
          'css',
          p.detail,
          p.template
        )
      );

      if (matchedProps.length > 0) {
        return {
          items: matchedProps.slice(0, 14),
          replaceStart: cursorPos - propQuery.length,
          replaceEnd: cursorPos,
          query: propQuery,
          triggerType: 'css-prop',
        };
      }
    }
    return null;
  }

  // Outside `{ ... }` -> suggest HTML element CSS selectors (body, h1, p, div, ...)
  const selectorMatch = currentLineBefore.match(/^\s*([a-zA-Z][a-zA-Z0-9]*)$/);
  if (selectorMatch) {
    const selQuery = selectorMatch[1].toLowerCase();
    const matchedSelectors = CSS_SELECTOR_ITEMS.filter((item) =>
      item.tagName.startsWith(selQuery)
    ).sort((a, b) => a.tagName.localeCompare(b.tagName, 'en', { numeric: true }));

    if (matchedSelectors.length > 0) {
      return {
        items: matchedSelectors.slice(0, 14),
        replaceStart: cursorPos - selQuery.length,
        replaceEnd: cursorPos,
        query: selQuery,
        triggerType: 'css-selector',
      };
    }
  }

  return null;
}

export function getAutocompleteSuggestions(
  code: string,
  cursorPos: number,
  activeTab: 'html' | 'css'
): AutocompleteContext | null {
  const textBefore = code.slice(0, cursorPos);
  const textAfter = code.slice(cursorPos);

  // CSS Tab OR inside <style>...</style> in HTML tab
  if (activeTab === 'css' || isInsideStyleTag(textBefore)) {
    // Allow closing </style> tag if user types `<` inside <style>
    if (activeTab === 'html' && textBefore.match(/<\/?[a-zA-Z0-9]*$/)) {
      // fall through to HTML tag handling below
    } else {
      return getCssAutocomplete(textBefore, cursorPos);
    }
  }

  if (activeTab === 'html') {
    // 1. Check if typing an opening HTML tag: e.g. `<b`, `<body`, `<h1`, `<p`, `<h1#`, `<h1.`, or just `<`
    const openTagMatch = textBefore.match(/<([a-zA-Z0-9]*[.#]?)$/);
    if (openTagMatch) {
      const rawQuery = openTagMatch[1].toLowerCase();
      const replaceStart = cursorPos - openTagMatch[0].length;

      let matchedItems: CompletionItem[];

      if (!rawQuery) {
        matchedItems = ALL_HTML_TAG_ITEMS.slice(0, 40);
      } else if (rawQuery.endsWith('#') || rawQuery.endsWith('.')) {
        const tagPrefix = rawQuery.slice(0, -1);
        const targetKind = rawQuery.endsWith('#') ? 'id-snippet' : 'class-snippet';
        matchedItems = ALL_HTML_TAG_ITEMS.filter(
          (item) => item.kind === targetKind && item.tagName.startsWith(tagPrefix)
        );
      } else {
        const startsWithMatches = ALL_HTML_TAG_ITEMS.filter((item) =>
          item.tagName.startsWith(rawQuery)
        );
        startsWithMatches.sort((a, b) => {
          if (a.tagName !== b.tagName) {
            return a.tagName.localeCompare(b.tagName, 'en', { numeric: true });
          }
          return 0;
        });
        matchedItems = startsWithMatches;
      }

      if (matchedItems.length === 0) return null;

      const replaceEnd = textAfter.startsWith('>') ? cursorPos + 1 : cursorPos;

      return {
        items: matchedItems.slice(0, 32),
        replaceStart,
        replaceEnd,
        query: rawQuery,
        triggerType: 'html-tag',
      };
    }

    // 2. Check if typing a bare tag prefix at the start of an indented line without `<` (e.g. `  body`, `  h1`, `  p`)
    const currentLineBefore = textBefore.split('\n').pop() || '';
    const currentLineAfter = textAfter.split('\n')[0] || '';
    const bareTagLineMatch = currentLineBefore.match(/^\s*([a-zA-Z][a-zA-Z0-9]*[.#]?)$/);
    if (bareTagLineMatch && currentLineAfter.trim() === '') {
      const rawQuery = bareTagLineMatch[1].toLowerCase();
      const replaceStart = cursorPos - bareTagLineMatch[1].length;

      let matchedItems: CompletionItem[];
      if (rawQuery.endsWith('#') || rawQuery.endsWith('.')) {
        const tagPrefix = rawQuery.slice(0, -1);
        const targetKind = rawQuery.endsWith('#') ? 'id-snippet' : 'class-snippet';
        matchedItems = ALL_HTML_TAG_ITEMS.filter(
          (item) => item.kind === targetKind && item.tagName.startsWith(tagPrefix)
        );
      } else {
        matchedItems = ALL_HTML_TAG_ITEMS.filter((item) =>
          item.tagName.startsWith(rawQuery)
        ).sort((a, b) => {
          if (a.tagName !== b.tagName) {
            return a.tagName.localeCompare(b.tagName, 'en', { numeric: true });
          }
          return 0;
        });
      }

      if (matchedItems.length > 0) {
        return {
          items: matchedItems.slice(0, 24),
          replaceStart,
          replaceEnd: cursorPos,
          query: rawQuery,
          triggerType: 'html-tag',
        };
      }
    }

    // 3. Check if typing an HTML attribute inside an opening tag: e.g. `<a h` or `<img s`
    const attrMatch = textBefore.match(/<([a-zA-Z][a-zA-Z0-9-]*)\s+([^<>]*?\s+)?([a-zA-Z-]+)$/);
    if (attrMatch) {
      const attrQuery = attrMatch[3].toLowerCase();
      const insideTagPart = attrMatch[0];
      const doubleQuotes = (insideTagPart.match(/"/g) || []).length;
      const singleQuotes = (insideTagPart.match(/'/g) || []).length;
      if (doubleQuotes % 2 === 0 && singleQuotes % 2 === 0) {
        const matchedAttrs = HTML_ATTRIBUTES.filter(
          (a) => a.name.startsWith(attrQuery) && a.name !== attrQuery
        ).map((a) =>
          buildCompletionFromTemplate(
            `attr-${a.name}`,
            a.name,
            a.name,
            'attr',
            a.detail,
            a.template
          )
        );

        if (matchedAttrs.length > 0) {
          return {
            items: matchedAttrs.slice(0, 12),
            replaceStart: cursorPos - attrQuery.length,
            replaceEnd: cursorPos,
            query: attrQuery,
            triggerType: 'html-attr',
          };
        }
      }
    }

    return null;
  }

  return null;
}
