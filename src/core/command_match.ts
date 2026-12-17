import type { ClipboardFile, PluginCommandOption } from "../types";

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
  const pattern = parseRegexPattern(command.match ?? command.regex);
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
  const namePattern = parseRegexPattern(command.match);
  return files.every((file) => {
    if (command.fileType === "file" && file.isDirectory) return false;
    if (command.fileType === "directory" && !file.isDirectory) return false;
    if (extensions.length > 0 && !file.isDirectory) {
      const extension = file.name.split(".").pop()?.toLowerCase();
      if (!extension || !extensions.includes(extension)) return false;
    }
    if (command.match) {
      if (namePattern) {
        namePattern.lastIndex = 0;
        return namePattern.test(file.name);
      }
      return file.name.includes(command.match);
    }
    return true;
  });
}
