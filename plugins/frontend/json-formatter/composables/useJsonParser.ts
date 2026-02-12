import { ref, computed } from 'vue';

export interface ParseResult {
  isValid: boolean;
  error?: string;
  data?: any;
  line?: number;
  column?: number;
}

export function useJsonParser() {
  const input = ref('');
  const parseResult = ref<ParseResult>({ isValid: true });
  const indentSize = ref(2);

  const isValid = computed(() => parseResult.value.isValid);
  const error = computed(() => parseResult.value.error);

  // Parse JSON and extract error location
  function parse(json: string): ParseResult {
    if (!json.trim()) {
      return { isValid: true };
    }

    try {
      const data = JSON.parse(json);
      return { isValid: true, data };
    } catch (err: any) {
      const error = err;
      const message = error.message || 'Invalid JSON';

      // Try to extract line and column from error message
      let line: number | undefined;
      let column: number | undefined;

      const positionMatch = message.match(/position (\d+)/);
      const lineMatch = message.match(/line (\d+)/);
      const columnMatch = message.match(/column (\d+)/);

      if (lineMatch) {
        line = parseInt(lineMatch[1], 10);
      }
      if (columnMatch) {
        column = parseInt(columnMatch[1], 10);
      }

      // Calculate line/column from position if available
      if (positionMatch && !line) {
        const position = parseInt(positionMatch[1], 10);
        const textBefore = json.substring(0, position);
        const lines = textBefore.split('\n');
        line = lines.length;
        column = lines[lines.length - 1].length + 1;
      }

      return {
        isValid: false,
        error: message,
        line,
        column
      };
    }
  }

  // Format JSON with 2-space indent
  function format(json: string): string {
    const result = parse(json);
    if (!result.isValid || !result.data) {
      throw new Error(result.error || 'Invalid JSON');
    }
    return JSON.stringify(result.data, null, indentSize.value);
  }

  // Minify JSON to single line
  function minify(json: string): string {
    const result = parse(json);
    if (!result.isValid || !result.data) {
      throw new Error(result.error || 'Invalid JSON');
    }
    return JSON.stringify(result.data);
  }

  // Sort object keys alphabetically (recursive)
  function sortKeys(obj: any): any {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map(sortKeys);
    }

    const sorted: any = {};
    Object.keys(obj)
      .sort()
      .forEach(key => {
        sorted[key] = sortKeys(obj[key]);
      });

    return sorted;
  }

  // Sort JSON keys
  function sort(json: string): string {
    const result = parse(json);
    if (!result.isValid || !result.data) {
      throw new Error(result.error || 'Invalid JSON');
    }
    const sorted = sortKeys(result.data);
    return JSON.stringify(sorted, null, indentSize.value);
  }

  // Validate JSON without throwing
  function validate(json: string): ParseResult {
    const result = parse(json);
    parseResult.value = result;
    return result;
  }

  // Auto-format on input change
  function autoFormat(json: string): string {
    try {
      return format(json);
    } catch {
      return json;
    }
  }

  return {
    input,
    parseResult,
    indentSize,
    isValid,
    error,
    parse,
    format,
    minify,
    sort,
    validate,
    autoFormat
  };
}
