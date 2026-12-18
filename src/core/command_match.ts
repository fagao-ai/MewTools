import type {
  ActiveWindowInfo,
  ClipboardFile,
  PluginCommandOption,
  PluginFeature,
  WindowMatch,
} from "../types";

export function commandType(
  feature: PluginFeature,
  command: string | PluginCommandOption,
): string {
  if (typeof command === "string") return feature.type || "text";
  return command.type || feature.type || "text";
}

export function commandLabel(command: string | PluginCommandOption): string {
  return typeof command === "string" ? command : command.label || "";
}

export function parseRegexPattern(pattern?: string): RegExp | null {
  if (!pattern) return null;
  try {
    const slash = /^\/(.*)\/([dgimsuvy]*)$/.exec(pattern);
    if (slash) return new RegExp(slash[1], slash[2]);
    return new RegExp(pattern);
  } catch {
    return null;
  }
}

export function matchesRegexCommand(text: string, command: PluginCommandOption): boolean {
  const value = text.trim();
  if (!value) return false;
  const minLength = command.minLength ?? 1;
  if (value.length < minLength) return false;
  const matchPattern = typeof command.match === "string" ? command.match : undefined;
  const pattern = parseRegexPattern(matchPattern ?? command.regex);
  if (!pattern) return false;
  pattern.lastIndex = 0;
  return pattern.test(value);
}

export function matchesOverCommand(text: string, command: PluginCommandOption): boolean {
  if (!text) return false;
  const minLength = command.minLength ?? 1;
  const maxLength = command.maxLength ?? 10000;
  if (text.length < minLength || text.length > maxLength) return false;
  if (command.exclude) {
    const exclude = parseRegexPattern(command.exclude);
    if (exclude) {
      exclude.lastIndex = 0;
      if (exclude.test(text)) return false;
    }
  }
  return true;
}

export function matchesFilesCommand(
  files: ClipboardFile[],
  command: PluginCommandOption,
): boolean {
  if (files.length === 0) return false;
  const minLength = command.minLength ?? 1;
  const maxLength = command.maxLength ?? 10000;
  if (files.length < minLength || files.length > maxLength) return false;
  const extensions = command.extensions?.map((item) => item.toLowerCase()) ?? [];
  const match = typeof command.match === "string" ? command.match : undefined;
  const namePattern = parseRegexPattern(match);
  return files.every((file) => {
    if (command.fileType === "file" && file.isDirectory) return false;
    if (command.fileType === "directory" && !file.isDirectory) return false;
    if (extensions.length > 0 && !file.isDirectory) {
      const extension = file.name.split(".").pop()?.toLowerCase();
      if (!extension || !extensions.includes(extension)) return false;
    }
    if (match) {
      if (namePattern) {
        namePattern.lastIndex = 0;
        return namePattern.test(file.name);
      }
      return file.name.includes(match);
    }
    return true;
  });
}

function patternList(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string" && item.length > 0);
  }
  return typeof value === "string" && value ? [value] : [];
}

function looseEquals(pattern: string, value: string | undefined): boolean {
  if (!value) return false;
  const left = pattern.toLowerCase();
  const right = value.toLowerCase();
  const normalized = right.replace(/\.app$/i, "").replace(/\.exe$/i, "");
  const lastWord = (text: string) => text.split(/\s+/).filter(Boolean).pop() || "";
  return (
    left === right ||
    left === normalized ||
    normalized.endsWith(` ${left}`) ||
    left.endsWith(` ${normalized}`) ||
    lastWord(left) === lastWord(normalized)
  );
}

function windowMatchOf(command: PluginCommandOption): WindowMatch | null {
  const match = command.match;
  if (!match || typeof match !== "object" || Array.isArray(match)) return null;
  return match;
}

export function matchesWindowCommand(
  windowInfo: ActiveWindowInfo | null | undefined,
  command: PluginCommandOption,
): boolean {
  if (!windowInfo) return false;
  const match = windowMatchOf(command);
  if (!match) return false;

  const apps = patternList(match.app);
  const classes = patternList(match.className ?? match.class);
  if (apps.length > 0) {
    const candidates = [windowInfo.app, windowInfo.bundleId, windowInfo.className].filter(
      (item): item is string => typeof item === "string" && item.length > 0,
    );
    const appMatches = apps.some((pattern) =>
      candidates.some((candidate) => looseEquals(pattern, candidate)),
    );
    const classMatches =
      classes.length === 0 ||
      classes.some((pattern) => looseEquals(pattern, windowInfo.className || ""));
    if (appMatches && classMatches) return true;
  } else if (
    classes.length > 0 &&
    classes.some((pattern) => looseEquals(pattern, windowInfo.className || ""))
  ) {
    return true;
  }

  if (typeof match.title === "string" && match.title && windowInfo.title) {
    const pattern = parseRegexPattern(match.title);
    if (pattern) {
      pattern.lastIndex = 0;
      if (pattern.test(windowInfo.title)) return true;
    }
    if (windowInfo.title.toLowerCase().includes(match.title.toLowerCase())) return true;
  }
  return false;
}
