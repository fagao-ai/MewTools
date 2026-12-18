import { signal, type Accessor } from "nsh";
import { System } from "mewtools-native";

const cache = new Map<string, Accessor<string | undefined>>();

export function appIcon(path: string): Accessor<string | undefined> {
  const cached = cache.get(path);
  if (cached) return cached;

  const icon = signal<string | undefined>(undefined);
  cache.set(path, icon);
  void System.fileIcon(path)
    .then((url) => icon.set(url || undefined))
    .catch(() => icon.set(undefined));
  return icon;
}
