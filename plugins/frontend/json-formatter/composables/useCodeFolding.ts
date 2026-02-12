import { ref, computed } from 'vue';

export interface FoldableRegion {
  startLine: number;
  endLine: number;
  type: 'object' | 'array';
  collapsed: boolean;
  depth: number;
}

export function useCodeFolding() {
  const foldedLines = ref<Set<number>>(new Set());
  const regions = ref<FoldableRegion[]>([]);
  const currentJson = ref<string>('');

  // Find matching closing bracket for a foldable region
  function findClosingBracket(
    json: string,
    startLine: number,
    openChar: '{' | '['
  ): { endLine: number; isValid: boolean } {
    const closeChar = openChar === '{' ? '}' : ']';
    const lines = json.split('\n');

    let depth = 0;
    let inString = false;
    let escapeNext = false;

    for (let i = startLine; i < lines.length; i++) {
      const line = lines[i];

      for (let j = 0; j < line.length; j++) {
        const char = line[j];

        if (escapeNext) {
          escapeNext = false;
          continue;
        }

        if (char === '\\' && inString) {
          escapeNext = true;
          continue;
        }

        if (char === '"') {
          inString = !inString;
          continue;
        }

        if (!inString) {
          if (char === openChar) {
            depth++;
          } else if (char === closeChar) {
            depth--;
            if (depth === 0) {
              return { endLine: i, isValid: true };
            }
          }
        }
      }
    }

    return { endLine: startLine, isValid: false };
  }

  // Analyze JSON and find all foldable regions
  function analyzeFoldableRegions(json: string): FoldableRegion[] {
    const lines = json.split('\n');
    const result: FoldableRegion[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Check for opening brackets at start of line (e.g., "{", "[")
      if (trimmed.startsWith('{')) {
        const { endLine, isValid } = findClosingBracket(json, i, '{');
        if (isValid && endLine > i + 1) {
          result.push({
            startLine: i,
            endLine,
            type: 'object',
            collapsed: foldedLines.value.has(i),
            depth: getLineDepth(line)
          });
        }
      } else if (trimmed.startsWith('[')) {
        const { endLine, isValid } = findClosingBracket(json, i, '[');
        if (isValid && endLine > i + 1) {
          result.push({
            startLine: i,
            endLine,
            type: 'array',
            collapsed: foldedLines.value.has(i),
            depth: getLineDepth(line)
          });
        }
      }
      // Check for opening brackets at end of line (e.g., '"key": {', '"items": [')
      else if (trimmed.endsWith('{')) {
        const { endLine, isValid } = findClosingBracket(json, i, '{');
        if (isValid && endLine > i + 1) {
          result.push({
            startLine: i,
            endLine,
            type: 'object',
            collapsed: foldedLines.value.has(i),
            depth: getLineDepth(line)
          });
        }
      } else if (trimmed.endsWith('[')) {
        const { endLine, isValid } = findClosingBracket(json, i, '[');
        if (isValid && endLine > i + 1) {
          result.push({
            startLine: i,
            endLine,
            type: 'array',
            collapsed: foldedLines.value.has(i),
            depth: getLineDepth(line)
          });
        }
      }
    }

    return result;
  }

  // Get indentation depth of a line
  function getLineDepth(line: string): number {
    const match = line.match(/^(\s*)/);
    if (!match) return 0;
    // Assuming 2-space indent
    return Math.floor((match[1].length || 0) / 2);
  }

  // Check if a line is collapsed
  function isLineCollapsed(lineNumber: number): boolean {
    // A line is collapsed if it's inside any folded region
    return regions.value.some(region =>
      region.collapsed &&
      lineNumber > region.startLine &&
      lineNumber <= region.endLine
    );
  }

  // Toggle fold state for a line
  function toggleFold(lineNumber: number) {
    const newFolded = new Set(foldedLines.value);
    if (newFolded.has(lineNumber)) {
      newFolded.delete(lineNumber);
    } else {
      newFolded.add(lineNumber);
    }
    foldedLines.value = newFolded;
    // Re-analyze regions with current JSON
    regions.value = analyzeFoldableRegions(currentJson.value);
  }

  // Expand all folded regions
  function expandAll() {
    foldedLines.value = new Set();
    regions.value = regions.value.map(r => ({ ...r, collapsed: false }));
  }

  // Collapse all foldable regions
  function collapseAll() {
    const newFolded = new Set<number>();
    regions.value.forEach(r => {
      newFolded.add(r.startLine);
    });
    foldedLines.value = newFolded;
    regions.value = regions.value.map(r => ({ ...r, collapsed: true }));
  }

  // Check if a line has a folding icon
  function hasFoldingIcon(lineNumber: number): boolean {
    return regions.value.some(r => r.startLine === lineNumber);
  }

  // Get folding icon for a line
  function getFoldingIcon(lineNumber: number): 'arrow_drop_down' | 'arrow_right' | null {
    const region = regions.value.find(r => r.startLine === lineNumber);
    if (!region) return null;
    return region.collapsed ? 'arrow_right' : 'arrow_drop_down';
  }

  // Update regions when JSON changes
  function updateRegions(json: string) {
    currentJson.value = json;
    regions.value = analyzeFoldableRegions(json);
  }

  // Get visible lines (excluding collapsed content)
  function getVisibleLines(json: string): string[] {
    const lines = json.split('\n');
    const visible: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const isHidden = isLineCollapsed(i);

      if (!isHidden) {
        visible.push(lines[i]);
      }
    }

    return visible;
  }

  // Get line count with folded lines shown as collapsed markers
  function getVisibleLineCount(json: string): number {
    return getVisibleLines(json).length;
  }

  return {
    foldedLines,
    regions,
    isLineCollapsed,
    hasFoldingIcon,
    getFoldingIcon,
    toggleFold,
    expandAll,
    collapseAll,
    getVisibleLines,
    updateRegions,
    getVisibleLineCount
  };
}
