// Syntax token types
export type TokenType =
  | 'key'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'bracket'
  | 'punctuation'
  | 'unknown';

export interface SyntaxToken {
  type: TokenType;
  value: string;
  className: string;
}

export interface HighlightOptions {
  searchQuery?: string;
  searchMatchClass?: string;
}

// Token class names matching reference design
const TOKEN_CLASSES: Record<TokenType, string> = {
  key: 'syntax-key',
  string: 'syntax-string',
  number: 'syntax-number',
  boolean: 'syntax-boolean',
  null: 'syntax-boolean',
  bracket: 'syntax-bracket',
  punctuation: 'syntax-punctuation',
  unknown: ''
};

function isWordChar(char: string | undefined): boolean {
  return char !== undefined && /[a-zA-Z0-9_]/.test(char);
}

export function useSyntaxHighlight() {
  // Escape HTML entities
  function escapeHtml(text: string): string {
    const htmlEntities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, char => htmlEntities[char]);
  }

  // Tokenize a single line of JSON
  function tokenizeLine(line: string): SyntaxToken[] {
    const tokens: SyntaxToken[] = [];
    let i = 0;

    while (i < line.length) {
      const char = line[i];

      // Skip whitespace
      if (/\s/.test(char)) {
        tokens.push({ type: 'unknown', value: char, className: '' });
        i++;
        continue;
      }

      // String (key or value)
      if (char === '"') {
        let end = i + 1;
        let escapeNext = false;

        while (end < line.length) {
          const c = line[end];
          if (c === '\\' && !escapeNext) {
            escapeNext = true;
            end++;
            continue;
          }
          if (c === '"' && !escapeNext) {
            end++;
            break;
          }
          escapeNext = false;
          end++;
        }

        const strValue = line.substring(i, end);

        // Check if this is a key (followed by :)
        let isKey = false;
        let j = end;
        while (j < line.length && /\s/.test(line[j])) {
          j++;
        }
        if (line[j] === ':') {
          isKey = true;
        }

        tokens.push({
          type: isKey ? 'key' : 'string',
          value: strValue,
          className: TOKEN_CLASSES[isKey ? 'key' : 'string']
        });
        i = end;
        continue;
      }

      // Number (including negative and decimals)
      if (/-?\d/.test(char)) {
        let end = i + 1;
        const numPattern = /-?\d+\.?\d*(?:[eE][+-]?\d+)?/;
        const match = line.substring(i).match(numPattern);
        if (match) {
          const numValue = match[0];
          tokens.push({
            type: 'number',
            value: numValue,
            className: TOKEN_CLASSES.number
          });
          i += numValue.length;
          continue;
        }
      }

      // Boolean or null
      const substr = line.substring(i);
      if (substr.startsWith('true') && !isWordChar(line[i + 4])) {
        tokens.push({
          type: 'boolean',
          value: 'true',
          className: TOKEN_CLASSES.boolean
        });
        i += 4;
        continue;
      }
      if (substr.startsWith('false') && !isWordChar(line[i + 5])) {
        tokens.push({
          type: 'boolean',
          value: 'false',
          className: TOKEN_CLASSES.boolean
        });
        i += 5;
        continue;
      }
      if (substr.startsWith('null') && !isWordChar(line[i + 4])) {
        tokens.push({
          type: 'null',
          value: 'null',
          className: TOKEN_CLASSES.null
        });
        i += 4;
        continue;
      }

      // Brackets and braces
      if (/[[\]{}]/.test(char)) {
        tokens.push({
          type: 'bracket',
          value: char,
          className: TOKEN_CLASSES.bracket
        });
        i++;
        continue;
      }

      // Punctuation (colon, comma)
      if (/[:,]/.test(char)) {
        tokens.push({
          type: 'punctuation',
          value: char,
          className: TOKEN_CLASSES.punctuation
        });
        i++;
        continue;
      }

      // Unknown character (add as-is)
      tokens.push({ type: 'unknown', value: char, className: '' });
      i++;
    }

    return tokens;
  }

  // Highlight a single line with optional search highlighting
  function highlightLine(line: string, options: HighlightOptions = {}): string {
    const { searchQuery, searchMatchClass = 'search-highlight' } = options;
    const tokens = tokenizeLine(line);

    let html = '';
    for (const token of tokens) {
      const value = escapeHtml(token.value);
      const className = token.className;

      let tokenHtml = className
        ? `<span class="${className}">${value}</span>`
        : value;

      // Apply search highlighting if query matches
      if (searchQuery && token.value.toLowerCase().includes(searchQuery.toLowerCase())) {
        tokenHtml = `<span class="${searchMatchClass}">${tokenHtml}</span>`;
      }

      html += tokenHtml;
    }

    return html;
  }

  // Highlight multi-line JSON
  function highlight(json: string, options: HighlightOptions = {}): string[] {
    const lines = json.split('\n');
    return lines.map(line => highlightLine(line, options));
  }

  // Get plain text lines (for editing)
  function getLines(json: string): string[] {
    return json.split('\n');
  }

  // Count lines
  function countLines(json: string): number {
    if (!json) return 1;
    return json.split('\n').length;
  }

  // Get cursor position (line, column) from character index
  function getCursorPos(json: string, index: number): { line: number; column: number } {
    const textBefore = json.substring(0, index);
    const lines = textBefore.split('\n');
    return {
      line: lines.length,
      column: lines[lines.length - 1].length + 1
    };
  }

  return {
    tokenizeLine,
    highlightLine,
    highlight,
    getLines,
    countLines,
    getCursorPos
  };
}
