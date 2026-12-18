import { expect, test } from "nsh/test";
import type {
  InstalledPlugin,
  PluginFeature,
  SearchItem,
  SuperPanelContext,
} from "../types";
import {
  buildSuperPanelItems,
  matchSuperPanelCommand,
  moveSuperPanelSelection,
  superPanelContextLabel,
  superPanelItems,
  superPanelSelectedIndex,
  superPanelSourceLabel,
} from "./super_panel";

const windowInfo = {
  app: "Google Chrome",
  title: "Example Domain - Google Chrome",
  bundleId: "com.google.Chrome",
  className: "Chrome_WidgetWin_1",
};

const files = [
  { path: "/tmp/a.png", name: "a.png", isDirectory: false, isFile: true },
  { path: "/tmp/b.jpg", name: "b.jpg", isDirectory: false, isFile: true },
];

function context(overrides: Partial<SuperPanelContext> = {}): SuperPanelContext {
  return {
    text: "",
    files: [],
    image: null,
    windowInfo: null,
    source: "none",
    ...overrides,
  };
}

const overFeature: PluginFeature = {
  code: "translate",
  explain: "翻译选中文本",
  cmds: [{ type: "over", label: "翻译文本", minLength: 2 }],
};

const regexFeature: PluginFeature = {
  code: "json",
  explain: "格式化 JSON",
  cmds: [{ type: "regex", label: "JSON 格式化", match: "^\\s*[\\[{]" }],
};

const filesFeature: PluginFeature = {
  code: "share",
  explain: "分享文件",
  cmds: [{ type: "files", label: "分享到局域网" }],
};

const imageFeature: PluginFeature = {
  code: "ocr",
  explain: "识别图片文字",
  cmds: [{ type: "img", label: "OCR 识图" }],
};

const windowFeature: PluginFeature = {
  code: "notes",
  explain: "关联当前窗口",
  cmds: [{ type: "window", label: "记录当前窗口", match: { app: ["Google Chrome"] } }],
};

const textFeature: PluginFeature = {
  code: "calc",
  explain: "打开计算器插件",
  cmds: ["计算器"],
};

const features: Record<string, PluginFeature[]> = {
  translate: [overFeature],
  json: [regexFeature],
  share: [filesFeature],
  ocr: [imageFeature],
  notes: [windowFeature],
  calc: [textFeature],
};

const pluginList: InstalledPlugin[] = [
  { id: "translate", dir: "/p/translate", manifest: { title: "翻译" } },
  { id: "json", dir: "/p/json", manifest: { title: "JSON" } },
  { id: "share", dir: "/p/share", manifest: { title: "内网分享" } },
  { id: "ocr", dir: "/p/ocr", manifest: { title: "OCR" } },
  { id: "notes", dir: "/p/notes", manifest: { title: "笔记" } },
  { id: "calc", dir: "/p/calc", manifest: { title: "计算器" } },
];

const featuresFor = (plugin: InstalledPlugin): PluginFeature[] => features[plugin.id] || [];

test("super panel matches context commands with typed payloads", () => {
  const textContext = context({ text: "hello world", source: "selection" });
  const over = matchSuperPanelCommand(
    overFeature,
    overFeature.cmds[0],
    textContext,
  );
  expect(over?.type).toBe("over");
  expect(over?.payload).toBe("hello world");

  const filesContext = context({ files, source: "files" });
  expect(matchSuperPanelCommand(overFeature, overFeature.cmds[0], filesContext)).toBe(null);

  const filesMatch = matchSuperPanelCommand(
    filesFeature,
    filesFeature.cmds[0],
    filesContext,
  );
  expect(filesMatch?.type).toBe("files");
  expect((filesMatch?.payload as typeof files).length).toBe(2);

  const imageContext = context({ image: "data:image/png;base64,AAA", source: "image" });
  const imageMatch = matchSuperPanelCommand(
    imageFeature,
    imageFeature.cmds[0],
    imageContext,
  );
  expect(imageMatch?.payload).toBe("data:image/png;base64,AAA");

  const windowContext = context({ windowInfo, source: "window" });
  const windowMatch = matchSuperPanelCommand(
    windowFeature,
    windowFeature.cmds[0],
    windowContext,
  );
  expect(windowMatch?.payload).toBe(windowInfo);

  const jsonContext = context({ text: '{"a":1}', source: "selection" });
  const regexMatch = matchSuperPanelCommand(
    regexFeature,
    regexFeature.cmds[0],
    jsonContext,
  );
  expect(regexMatch?.type).toBe("regex");
  expect(regexMatch?.payload).toBe('{"a":1}');
  expect(
    matchSuperPanelCommand(regexFeature, regexFeature.cmds[0], context({ text: "abc" })),
  ).toBe(null);
});

test("super panel builds items ordered by context priority and filters by query", () => {
  const options = {
    plugins: pluginList,
    features: featuresFor,
    isEnabled: (pluginId: string) => pluginId !== "notes",
  };
  const textContext = context({ text: '{"a":1}', source: "selection" });
  const all = buildSuperPanelItems(textContext, "", options);
  expect(all.length).toBe(2);
  expect(all[0].cmdType).toBe("regex");
  expect(all[1].cmdType).toBe("over");

  const filtered = buildSuperPanelItems(textContext, "翻译", options);
  expect(filtered.length).toBe(1);
  expect(filtered[0].name).toBe("翻译文本");
  expect(filtered[0].payload).toBe('{"a":1}');

  const textFallback = buildSuperPanelItems(textContext, "计算器", options);
  expect(textFallback.length).toBe(1);
  expect(textFallback[0].cmdType).toBe("text");
  expect(textFallback[0].payload).toBe('{"a":1}');
});

test("super panel keeps files, image and window contexts separate", () => {
  const options = { plugins: pluginList, features: featuresFor };
  const filesItems = buildSuperPanelItems(context({ files, source: "files" }), "", options);
  expect(filesItems.length).toBe(1);
  expect(filesItems[0].cmdType).toBe("files");
  expect((filesItems[0].payload as typeof files).length).toBe(2);

  const imageItems = buildSuperPanelItems(
    context({ image: "data:image/png;base64,AAA", source: "image" }),
    "",
    options,
  );
  expect(imageItems.length).toBe(1);
  expect(imageItems[0].cmdType).toBe("img");

  const windowItems = buildSuperPanelItems(
    context({ windowInfo, source: "window" }),
    "",
    options,
  );
  expect(windowItems.length).toBe(1);
  expect(windowItems[0].cmdType).toBe("window");
  expect(windowItems[0].payload).toBe(windowInfo);
});

test("super panel labels and selection wrap around", () => {
  expect(superPanelSourceLabel(context({ text: "hello", source: "selection" }))).toBe("选中文本");
  expect(superPanelContextLabel(context({ text: "hello", source: "selection" }))).toBe(
    "选中文本：hello",
  );
  expect(superPanelContextLabel(context({ files, source: "files" }))).toBe("2 个剪贴板文件");
  expect(superPanelContextLabel(context({ windowInfo, source: "window" }))).toContain(
    "当前窗口：Google Chrome",
  );

  const items: SearchItem[] = [
    { id: "a", name: "A", type: "command" },
    { id: "b", name: "B", type: "command" },
  ];
  superPanelItems.set(items);
  superPanelSelectedIndex.set(0);
  moveSuperPanelSelection(-1);
  expect(superPanelSelectedIndex()).toBe(1);
  moveSuperPanelSelection(1);
  expect(superPanelSelectedIndex()).toBe(0);
});
