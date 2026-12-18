import { expect, test } from "nsh/test";
import type { InstalledPlugin } from "../types";
import { planRedirect } from "./redirect";

const plugins: InstalledPlugin[] = [
  {
    id: "translate",
    dir: "/plugins/translate",
    manifest: {
      title: "翻译",
      features: [
        { code: "text", cmds: ["翻译"] },
        { code: "over", cmds: [{ type: "over", label: "翻译文本" }] },
      ],
    },
  },
  {
    id: "json",
    dir: "/plugins/json",
    manifest: {
      title: "JSON",
      features: [{ code: "format", cmds: ["JSON 格式化"] }],
    },
  },
];

const noDynamic = () => [];

test("redirect resolves unique commands and unwraps payloads", () => {
  const plan = planRedirect(plugins, noDynamic, "翻译文本", { type: "text", data: "hello" });
  expect(plan.kind).toBe("plugin");
  if (plan.kind === "plugin") {
    expect(plan.pluginId).toBe("translate");
    expect(plan.featureCode).toBe("over");
    expect(plan.cmdType).toBe("over");
    expect(plan.payload).toBe("hello");
  }
});

test("redirect supports plugin title and command tuple", () => {
  const plan = planRedirect(plugins, noDynamic, ["JSON", "JSON 格式化"], undefined);
  expect(plan.kind).toBe("plugin");
  if (plan.kind === "plugin") {
    expect(plan.pluginId).toBe("json");
    expect(plan.cmdType).toBe("text");
  }
});

test("redirect returns search plan for duplicate labels", () => {
  const duplicate: InstalledPlugin[] = [
    ...plugins,
    {
      id: "other",
      dir: "/plugins/other",
      manifest: { title: "Other", features: [{ code: "x", cmds: ["翻译"] }] },
    },
  ];
  const plan = planRedirect(duplicate, noDynamic, "翻译", undefined);
  expect(plan.kind).toBe("search");
  if (plan.kind === "search") expect(plan.query).toBe("翻译");
});

test("redirect includes dynamic plugin features", () => {
  const dynamic = (pluginId: string) =>
    pluginId === "translate"
      ? [{ code: "dynamic", cmds: ["动态翻译"] }]
      : [];
  const plan = planRedirect(plugins, dynamic, "动态翻译", undefined);
  expect(plan.kind).toBe("plugin");
  if (plan.kind === "plugin") {
    expect(plan.pluginId).toBe("translate");
    expect(plan.featureCode).toBe("dynamic");
  }
});
