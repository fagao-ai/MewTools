import { expect, open, test } from "nsh/test";

const MARKET_BASE = "https://z-tools.top/api/market";

const marketPlugin = {
  name: "json-editor",
  title: "JSON 编辑器",
  description: "编辑和格式化 JSON",
  version: "1.7.3",
  logo: "",
  author: "Zing",
  homepage: "https://example.com/json-editor",
  size: 1003991,
  categoryId: 1,
  categoryTitle: "效率工具",
  downloadCount: 1557,
  updatedAt: 1795530877172,
  publishedAt: 1767444832000,
  sourceType: "open_source",
  sourceLabel: "开源插件",
};

const todoPlugin = {
  name: "todos",
  title: "Todos 待办",
  description: "待办事项管理",
  version: "1.4.1",
  logo: "",
  author: "Agitator",
  homepage: "",
  size: 96951,
  categoryId: 1,
  categoryTitle: "效率工具",
  downloadCount: 1288,
  updatedAt: 1797507959274,
  publishedAt: 1784729495224,
  sourceType: "open_source",
  sourceLabel: "开源插件",
};

const catalogBody = {
  banners: [
    {
      id: 1,
      title: "Vibe Coding",
      imageUrl:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      linkUrl: "https://docs.z-tools.top/vibe-coding.html",
      enabled: true,
    },
  ],
  categories: [
    {
      id: 1,
      title: "效率工具",
      description: "提升工作学习效率",
      logo: "",
      plugins: [marketPlugin, todoPlugin],
    },
  ],
  latest: [marketPlugin],
};

function marketNetwork() {
  return {
    [`GET ${MARKET_BASE}/plugins?limit=12&platform=darwin`]: {
      body: catalogBody,
    },
    [`GET ${MARKET_BASE}/plugins/recommendations?limit=12&platform=darwin`]: {
      body: { items: [todoPlugin] },
    },
    [`GET ${MARKET_BASE}/plugins/rankings?type=popular&platform=darwin`]: {
      body: { type: "popular", items: [marketPlugin, todoPlugin] },
    },
    [`GET ${MARKET_BASE}/plugins/rankings?type=recent&platform=darwin`]: {
      body: { type: "recent", items: [todoPlugin, marketPlugin] },
    },
  };
}

test("installed plugins page supports filters, search, details and updates", async () => {
  const network = {
    ...marketNetwork(),
    [`GET ${MARKET_BASE}/plugins?limit=12&platform=darwin`]: {
      body: {
        ...catalogBody,
        categories: [
          {
            ...catalogBody.categories[0],
            plugins: [
              {
                ...marketPlugin,
                name: "json-formatter",
                title: "JSON 格式化",
                version: "2.0.0",
              },
              todoPlugin,
            ],
          },
        ],
      },
    },
  };
  const app = await open("../../App.tsx", { platform: "macos", network });
  await app.press("id:settings-button");
  await app.waitUntil(() => app.windowIds().includes("settings"));
  await app.press("id:settings-tab-plugins");
  await app.waitFor("text:已安装插件");
  expect(app.texts().includes("全部")).toBeTruthy();
  expect(app.texts().includes("运行中")).toBeTruthy();
  expect(app.texts().includes("更新")).toBeTruthy();
  await app.waitFor("id:installed-plugin-search");
  expect(app.texts().includes("JSON 格式化")).toBeTruthy();
  expect(app.texts().includes("计算器")).toBeTruthy();
  await app.press("id:installed-plugin-more");
  await app.waitFor("text:导入本地插件");
  expect(app.texts().includes("重新扫描插件")).toBeTruthy();
  await app.press("id:installed-plugin-more");

  await app.type("id:installed-plugin-search", "json");
  await app.waitUntil(() => app.texts().includes("JSON 格式化"));
  expect(app.texts().includes("计算器")).toBeFalsy();
  await app.waitUntil(() => app.texts().includes("可更新"));

  await app.press("id:installed-plugin-json-formatter");
  await app.waitFor("text:插件信息");
  expect(app.texts().includes("插件指令 (1)")).toBeTruthy();
  expect(app.texts().includes("卸载")).toBeTruthy();
  await app.press("返回插件列表");
  await app.waitFor("id:installed-plugin-search");

  await app.clear("id:installed-plugin-search");
  await app.press("id:installed-filter-updates");
  await app.waitFor("id:installed-plugin-json-formatter");
  expect(app.shows("id:installed-plugin-calculator")).toBeFalsy();

  await app.press("id:installed-filter-running");
  await app.waitFor("text:暂无运行中的插件");
});

test("plugin market mirrors ZTools storefront, search, details and install flow", async () => {
  const demoPlugin = {
    ...marketPlugin,
    name: "mewtools-market-demo",
    title: "市场演示插件",
    description: "JSON 可视化演示工具",
  };
  const demoCatalog = {
    ...catalogBody,
    categories: [
      {
        ...catalogBody.categories[0],
        plugins: [demoPlugin, todoPlugin],
      },
    ],
    latest: [demoPlugin],
  };
  const network = {
    [`GET ${MARKET_BASE}/plugins?limit=12&platform=darwin`]: {
      body: demoCatalog,
    },
    [`GET ${MARKET_BASE}/plugins/recommendations?limit=12&platform=darwin`]: {
      body: { items: [todoPlugin] },
    },
    [`GET ${MARKET_BASE}/plugins/rankings?type=popular&platform=darwin`]: {
      body: { type: "popular", items: [demoPlugin, todoPlugin] },
    },
    [`GET ${MARKET_BASE}/plugins/rankings?type=recent&platform=darwin`]: {
      body: { type: "recent", items: [todoPlugin, demoPlugin] },
    },
    [`GET ${MARKET_BASE}/plugins/download?name=mewtools-market-demo`]: {
      body: {
        name: "mewtools-market-demo",
        downloadUrl: "https://ztools.zosen.link/mewtools-market-demo-1.7.3.zip",
        zpxDownloadUrl: "https://ztools.zosen.link/mewtools-market-demo-1.7.3.zpx",
      },
    },
    "GET https://ztools.zosen.link/mewtools-market-demo-1.7.3.zpx": {
      body: "fake-zpx-package",
    },
  };
  const app = await open("../../App.tsx", {
    platform: "macos",
    network,
    modules: {
      "mewtools-native": {
        "System.pluginDownloadWrite": true,
        "System.pluginDownloadRemove": true,
        "System.pluginDownloadInstall": () =>
          JSON.stringify({
            ok: true,
            id: "mewtools-market-demo",
            name: "mewtools-market-demo",
            title: "市场演示插件",
            version: "1.7.3",
            dir: "/tmp/mewtools-market-demo",
          }),
      },
    },
  });
  await app.press("id:settings-button");
  await app.waitUntil(() => app.windowIds().includes("settings"));
  await app.press("id:settings-tab-market");
  await app.waitFor("text:Vibe Coding");
  expect(app.texts().includes("插件分类")).toBeTruthy();
  expect(app.texts().includes("效率工具")).toBeTruthy();
  expect(app.texts().includes("市场演示插件")).toBeTruthy();
  expect(app.texts().includes("探索发现")).toBeTruthy();

  await app.press("id:market-category-category-1");
  await app.waitFor("text:2 个插件");
  await app.press("返回插件市场");
  await app.waitFor("text:Vibe Coding");

  await app.type("id:plugin-market-search", "JSON");
  await app.waitUntil(() => app.texts().includes("搜索结果 (1)"));
  expect(app.texts().includes("Todos 待办")).toBeFalsy();
  await app.clear("id:plugin-market-search");
  await app.waitFor("id:market-plugin-mewtools-market-demo");

  await app.press("id:market-plugin-mewtools-market-demo");
  await app.waitFor("text:插件信息");
  expect(app.texts().includes("v1.7.3")).toBeTruthy();
  expect(app.texts().includes("Zing")).toBeTruthy();
  await app.press("id:market-install-mewtools-market-demo");
  await app.waitUntil(() => app.texts().includes("已安装「市场演示插件」"));
});

test("launcher search opens the plugin market tab", async () => {
  const app = await open("../../App.tsx", { platform: "macos" });
  await app.type("id:search-input", "插件市场");
  await app.waitUntil(() => app.texts().includes("插件市场"));
  await app.submit("id:search-input");
  await app.waitUntil(() => app.windowIds().includes("settings"));
  await app.waitFor("id:plugin-market-search");
});
