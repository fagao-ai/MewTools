import { platform } from "os";
import type {
  MarketBanner,
  MarketCatalogSnapshot,
  MarketCategory,
  MarketNavigationItem,
  MarketPlugin,
  MarketStorefrontSection,
} from "../types";

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function stringField(record: Record<string, unknown>, key: string): string {
  return stringValue(record[key]).trim();
}

export function numberField(record: Record<string, unknown>, key: string): number {
  return numberValue(record[key]);
}

export function marketPlatform(): string {
  const value = platform().toLowerCase();
  if (value === "macos" || value === "darwin") return "darwin";
  if (value === "windows" || value === "win32") return "win32";
  if (value === "linux") return "linux";
  return value;
}

function normalizePlatformName(value: string): string {
  const lower = value.trim().toLowerCase();
  if (lower === "macos" || lower === "mac" || lower === "osx" || lower === "darwin") {
    return "darwin";
  }
  if (lower === "windows" || lower === "win" || lower === "win32") return "win32";
  if (lower === "linux") return "linux";
  return lower;
}

function parsePlatformList(value: unknown): string[] | undefined {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const list = raw
    .filter((item): item is string => typeof item === "string")
    .map(normalizePlatformName)
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

export function isMarketPluginSupported(plugin: MarketPlugin): boolean {
  if (!plugin.platform || plugin.platform.length === 0) return true;
  const current = marketPlatform();
  return plugin.platform.some(
    (item) => item === "*" || normalizePlatformName(item) === current,
  );
}

function parseSourceType(value: unknown): MarketPlugin["sourceType"] {
  if (value === "closed_source" || value === "open_source") return value;
  return "";
}

export function parseMarketPlugin(value: unknown): MarketPlugin | null {
  const record = asRecord(value);
  if (!record) return null;
  const name = stringField(record, "name");
  if (!name) return null;
  const title = stringField(record, "title") || stringField(record, "pluginName") || name;
  const categoryIdRaw = record.categoryId;
  return {
    name,
    title,
    description: stringField(record, "description"),
    version: stringField(record, "version") || "1.0.0",
    logo: stringField(record, "logo"),
    author: stringField(record, "author"),
    homepage: stringField(record, "homepage"),
    size: Math.max(0, numberField(record, "size")),
    categoryId:
      typeof categoryIdRaw === "number" && Number.isFinite(categoryIdRaw)
        ? categoryIdRaw
        : null,
    categoryTitle: stringField(record, "categoryTitle"),
    downloadCount: Math.max(0, numberField(record, "downloadCount")),
    updatedAt: Math.max(0, numberField(record, "updatedAt")),
    publishedAt: Math.max(0, numberField(record, "publishedAt")),
    sourceType: parseSourceType(record.sourceType),
    sourceLabel: stringField(record, "sourceLabel"),
    platform: parsePlatformList(record.platform),
  };
}

function parseBanner(value: unknown): MarketBanner | null {
  const record = asRecord(value);
  if (!record || record.enabled === false) return null;
  const imageUrl = stringField(record, "imageUrl");
  if (!imageUrl) return null;
  return {
    id: String(record.id ?? imageUrl),
    title: stringField(record, "title"),
    imageUrl,
    linkUrl: stringField(record, "linkUrl"),
  };
}

function mergeMarketPlugin(existing: MarketPlugin, incoming: MarketPlugin): MarketPlugin {
  return {
    ...existing,
    ...incoming,
    title: incoming.title || existing.title,
    description: incoming.description || existing.description,
    version: incoming.version || existing.version,
    logo: incoming.logo || existing.logo,
    author: incoming.author || existing.author,
    homepage: incoming.homepage || existing.homepage,
    size: incoming.size || existing.size,
    categoryId: incoming.categoryId ?? existing.categoryId,
    categoryTitle: incoming.categoryTitle || existing.categoryTitle,
    downloadCount: Math.max(existing.downloadCount, incoming.downloadCount),
    updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
    publishedAt: incoming.publishedAt || existing.publishedAt,
    sourceType: incoming.sourceType || existing.sourceType,
    sourceLabel: incoming.sourceLabel || existing.sourceLabel,
    platform: incoming.platform ?? existing.platform,
  };
}

export function dedupePlugins(values: MarketPlugin[]): MarketPlugin[] {
  const byName = new Map<string, MarketPlugin>();
  for (const plugin of values) {
    const existing = byName.get(plugin.name);
    byName.set(plugin.name, existing ? mergeMarketPlugin(existing, plugin) : plugin);
  }
  return [...byName.values()];
}

export function parsePluginList(value: unknown): MarketPlugin[] {
  return dedupePlugins(
    asArray(value)
      .map(parseMarketPlugin)
      .filter((plugin): plugin is MarketPlugin => !!plugin)
      .filter(isMarketPluginSupported),
  );
}

function rankingItems(value: unknown, expectedType: string): MarketPlugin[] {
  const record = asRecord(value);
  if (!record || stringField(record, "type") !== expectedType) return [];
  return parsePluginList(record.items);
}

function slug(value: string): string {
  const output = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return output || "category";
}

export function shuffleCopy<T>(items: T[]): T[] {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [output[index], output[swap]] = [output[swap], output[index]];
  }
  return output;
}

function buildNavigation(
  categories: MarketCategory[],
): MarketNavigationItem[] {
  return categories.map((category) => ({
    key: category.key,
    title: category.title,
    description: category.description,
    icon: category.icon,
    count: category.plugins.length,
    showDescription: true,
  }));
}

export function buildMarketCatalogSnapshot(
  rawCatalog: unknown,
  rawRecommendations: unknown,
  rawPopular: unknown,
  rawRecent: unknown,
  fetchedAt = Date.now(),
): MarketCatalogSnapshot {
  const catalog = asRecord(rawCatalog) ?? {};
  const categoryMap: Record<string, MarketCategory> = {};
  const navigationCategories: MarketCategory[] = [];

  for (const rawCategory of asArray(catalog.categories)) {
    const record = asRecord(rawCategory);
    if (!record) continue;
    const title = stringField(record, "title") || "未分类";
    const id = numberField(record, "id");
    const key = `category-${id || slug(title)}`;
    const categoryPlugins = parsePluginList(record.plugins);
    if (categoryPlugins.length === 0) continue;
    const category: MarketCategory = {
      key,
      title,
      description: stringField(record, "description"),
      icon: stringField(record, "logo"),
      plugins: categoryPlugins,
    };
    categoryMap[key] = category;
    navigationCategories.push(category);
  }

  const latest = parsePluginList(catalog.latest);
  const recommendations = parsePluginList(asRecord(rawRecommendations)?.items);
  let popular = rankingItems(rawPopular, "popular");
  let recent = rankingItems(rawRecent, "recent");
  const categoryPlugins = dedupePlugins(
    navigationCategories.flatMap((category) => category.plugins),
  );

  if (popular.length === 0) {
    popular = [...categoryPlugins]
      .sort((left, right) => right.downloadCount - left.downloadCount)
      .slice(0, 12);
  }
  if (recent.length === 0) {
    recent = [...categoryPlugins]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, 12);
  }

  const allPlugins = dedupePlugins([
    ...categoryPlugins,
    ...latest,
    ...popular,
    ...recent,
    ...recommendations,
  ]);
  const byName = new Map(allPlugins.map((plugin) => [plugin.name, plugin]));
  const resolve = (list: MarketPlugin[]): MarketPlugin[] =>
    list
      .map((plugin) => byName.get(plugin.name) ?? plugin)
      .filter(isMarketPluginSupported);

  const categories: Record<string, MarketCategory> = { ...categoryMap };
  for (const category of navigationCategories) {
    categories[category.key] = {
      ...category,
      plugins: resolve(category.plugins),
    };
  }
  categories["ranking-popular"] = {
    key: "ranking-popular",
    title: "最受欢迎",
    description: "下载量最高的热门插件",
    icon: "",
    plugins: resolve(popular),
  };
  categories["ranking-recent"] = {
    key: "ranking-recent",
    title: "最近更新",
    description: "近期发布新版本的插件",
    icon: "",
    plugins: resolve(recent),
  };

  const latestPlugins = resolve(latest);
  const randomPlugins =
    recommendations.length > 0
      ? resolve(shuffleCopy(recommendations))
      : resolve(
          [...allPlugins]
            .sort((left, right) => right.downloadCount - left.downloadCount)
            .slice(0, 12),
        );

  const sections: MarketStorefrontSection[] = [];
  const banners = asArray(catalog.banners)
    .map(parseBanner)
    .filter((banner): banner is MarketBanner => !!banner);
  if (banners.length > 0) {
    sections.push({
      key: "banner-0",
      type: "banner",
      items: banners,
    });
  }
  if (navigationCategories.length > 0) {
    sections.push({
      key: "navigation-categories",
      type: "navigation",
      title: "插件分类",
      categories: buildNavigation(navigationCategories),
    });
  }
  sections.push({
    key: "navigation-rankings",
    type: "navigation",
    title: "排行榜",
    categories: [
      {
        key: "ranking-popular",
        title: "最受欢迎",
        description: "下载量最高的热门插件",
        showDescription: true,
      },
      {
        key: "ranking-recent",
        title: "最近更新",
        description: "近期发布新版本的插件",
        showDescription: true,
      },
    ],
  });
  if (latestPlugins.length > 0) {
    sections.push({
      key: "latest-0",
      type: "fixed",
      title: "最新发布",
      plugins: latestPlugins,
    });
  }
  if (randomPlugins.length > 0) {
    sections.push({
      key: "recommendations-0",
      type: "random",
      title: "探索发现",
      plugins: randomPlugins,
    });
  }

  return {
    plugins: allPlugins,
    storefront: { sections, categories },
    fetchedAt,
  };
}

export function comparePluginVersions(left: string, right: string): number {
  const parse = (value: string) => {
    const cleaned = value.trim().replace(/^v/i, "");
    const [core, prerelease = ""] = cleaned.split("-", 2);
    const numbers = core
      .split(".")
      .map((part) => {
        const match = part.match(/^\d+/);
        return match ? Number(match[0]) : 0;
      });
    return { numbers, prerelease };
  };
  const a = parse(left);
  const b = parse(right);
  const length = Math.max(a.numbers.length, b.numbers.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.numbers[index] ?? 0;
    const rightPart = b.numbers[index] ?? 0;
    if (leftPart < rightPart) return -1;
    if (leftPart > rightPart) return 1;
  }
  if (a.prerelease && !b.prerelease) return -1;
  if (!a.prerelease && b.prerelease) return 1;
  if (a.prerelease < b.prerelease) return -1;
  if (a.prerelease > b.prerelease) return 1;
  return 0;
}
