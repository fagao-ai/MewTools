import { expect, test } from "nsh/test";
import {
  buildMarketCatalogSnapshot,
  comparePluginVersions,
  parseMarketPlugin,
} from "./market_parse";
import { marketPlugins, searchMarketPlugins } from "./plugin_market";

const catalogResponse = {
  banners: [
    {
      id: 1,
      title: "Vibe Coding",
      imageUrl: "https://z-tools.top/banner.png",
      linkUrl: "https://docs.z-tools.top/vibe-coding.html",
      enabled: true,
    },
  ],
  categories: [
    {
      id: 1,
      title: "效率工具",
      description: "提升工作学习效率",
      logo: "https://z-tools.top/category.svg",
      plugins: [
        {
          name: "json-editor",
          title: "JSON 编辑器",
          description: "编辑和格式化 JSON",
          version: "1.7.3",
          logo: "https://ztools.zosen.link/json-editor.png",
          author: "Zing",
          downloadCount: 1557,
          updatedAt: 1795530877172,
          sourceType: "open_source",
          sourceLabel: "开源插件",
        },
        {
          name: "todos",
          title: "Todos 待办",
          description: "待办事项管理",
          version: "1.4.1",
          downloadCount: 1288,
          updatedAt: 1797507959274,
        },
      ],
    },
    {
      id: 2,
      title: "开发工具",
      description: "开发者常用工具",
      plugins: [
        {
          name: "json-editor",
          title: "JSON 编辑器",
          description: "编辑和格式化 JSON",
          version: "1.7.3",
          downloadCount: 1557,
        },
      ],
    },
  ],
  latest: [
    {
      name: "clipboard",
      title: "剪贴板",
      description: "剪贴板历史",
      version: "1.3.4",
      downloadCount: 5302,
      updatedAt: 1797129189039,
    },
  ],
};

test("parses ZTools market plugins with safe defaults", () => {
  const plugin = parseMarketPlugin({
    name: "json-editor",
    title: "JSON 编辑器",
    version: "1.7.3",
    logo: "https://ztools.zosen.link/logo.png",
    sourceType: "closed_source",
    platform: ["macos", "windows"],
  });
  expect(plugin?.name).toBe("json-editor");
  expect(plugin?.sourceType).toBe("closed_source");
  expect(plugin?.platform).toEqual(["darwin", "win32"]);
  expect(parseMarketPlugin({ title: "缺少 name" })).toBeNull();
});

test("builds ZTools storefront sections and deduplicates plugins", () => {
  const snapshot = buildMarketCatalogSnapshot(
    catalogResponse,
    { items: [{ name: "spotlight", title: "聚光灯", version: "1.0.0" }] },
    {
      type: "popular",
      items: [{ name: "clipboard", title: "剪贴板", version: "1.3.4", downloadCount: 5302 }],
    },
    {
      type: "recent",
      items: [{ name: "todos", title: "Todos 待办", version: "1.4.1" }],
    },
    1234,
  );
  expect(snapshot.fetchedAt).toBe(1234);
  expect(snapshot.storefront.sections.map((section) => section.type)).toEqual([
    "banner",
    "navigation",
    "navigation",
    "fixed",
    "random",
  ]);
  const efficiency = snapshot.storefront.categories["category-1"];
  expect(efficiency.plugins.length).toBe(2);
  expect(snapshot.storefront.categories["ranking-popular"].plugins[0].name).toBe(
    "clipboard",
  );
  expect(snapshot.plugins.filter((plugin) => plugin.name === "json-editor").length).toBe(1);
  expect(snapshot.plugins.some((plugin) => plugin.name === "spotlight")).toBeTruthy();
});

test("compares plugin versions including prerelease suffixes", () => {
  expect(comparePluginVersions("1.2.0", "1.3.0")).toBe(-1);
  expect(comparePluginVersions("v2.0.0", "1.9.9")).toBe(1);
  expect(comparePluginVersions("1.0.0-beta.1", "1.0.0")).toBe(-1);
  expect(comparePluginVersions("1.0.0", "1.0.0")).toBe(0);
});

test("searches marketplace plugins by title, name and pinyin", () => {
  marketPlugins.set([
    {
      name: "json-editor",
      title: "JSON 编辑器",
      description: "编辑和格式化 JSON",
      version: "1.7.3",
      logo: "",
      author: "Zing",
      homepage: "",
      size: 0,
      categoryId: 1,
      categoryTitle: "开发工具",
      downloadCount: 1557,
      updatedAt: 0,
      publishedAt: 0,
      sourceType: "open_source",
      sourceLabel: "开源插件",
    },
    {
      name: "todos",
      title: "Todos 待办",
      description: "待办事项管理",
      version: "1.4.1",
      logo: "",
      author: "Agitator",
      homepage: "",
      size: 0,
      categoryId: 1,
      categoryTitle: "效率工具",
      downloadCount: 1288,
      updatedAt: 0,
      publishedAt: 0,
      sourceType: "open_source",
      sourceLabel: "开源插件",
    },
  ]);
  expect(searchMarketPlugins("json")[0].name).toBe("json-editor");
  expect(searchMarketPlugins("待办")[0].name).toBe("todos");
  expect(searchMarketPlugins("db")[0].name).toBe("todos");
  expect(searchMarketPlugins("zzzz").length).toBe(0);
});
