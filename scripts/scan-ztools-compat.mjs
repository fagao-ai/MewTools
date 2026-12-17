#!/usr/bin/env node
// Scans ZTools/uTools plugins for bridge API usage and reports compatibility.
// Usage: node scripts/scan-ztools-compat.mjs <plugins-dir> [--json]

import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";

const SUPPORTED = new Set([
  "getAppName",
  "getAppVersion",
  "getAppPath",
  "getAppId",
  "getPath",
  "isDev",
  "isDevelopment",
  "isMacOs",
  "isMacOS",
  "isWindows",
  "isLinux",
  "isDarkColors",
  "getSystemInfo",
  "getCurrentFolderPath",
  "readCurrentFolderPath",
  "getCursorScreenPoint",
  "getAllDisplays",
  "getPrimaryDisplay",
  "getDisplayNearestPoint",
  "onPluginEnter",
  "onPluginReady",
  "onPluginOut",
  "onPluginDetach",
  "onThemeChange",
  "setSubInput",
  "removeSubInput",
  "setSubInputValue",
  "subInputFocus",
  "subInputBlur",
  "subInputSelect",
  "hideMainWindow",
  "showMainWindow",
  "setExpendHeight",
  "outPlugin",
  "db.put",
  "db.get",
  "db.remove",
  "db.post",
  "db.bulkDocs",
  "db.info",
  "db.allDocs",
  "db.postAttachment",
  "db.getAttachment",
  "db.getAttachmentType",
  "db.putAttachment",
  "db.removeAttachment",
  "db.promises.put",
  "db.promises.get",
  "db.promises.remove",
  "db.promises.post",
  "db.promises.bulkDocs",
  "db.promises.info",
  "db.promises.allDocs",
  "db.promises.postAttachment",
  "db.promises.getAttachment",
  "db.promises.getAttachmentType",
  "db.promises.putAttachment",
  "db.promises.removeAttachment",
  "dbStorage.setItem",
  "dbStorage.getItem",
  "dbStorage.removeItem",
  "copyText",
  "copyImage",
  "copyFile",
  "copyFiles",
  "getCopyedFiles",
  "getCopyedImage",
  "simulateKeyboardTap",
  "simulateMouseMove",
  "simulateMouseClick",
  "simulateMouseDoubleClick",
  "simulateMouseRightClick",
  "simulateMouseScroll",
  "pasteText",
  "shellOpenExternal",
  "shellOpenPath",
  "shellOpenWithDefaultApp",
  "shellShowItemInFolder",
  "shellTrashItem",
  "shellBeep",
  "showOpenDialog",
  "showSaveDialog",
  "selectFile",
  "selectFiles",
  "selectDirectory",
  "selectFolder",
  "pickFiles",
  "screenCapture",
  "screenColorPick",
  "getFileIcon",
  "showNotification",
  "notify",
  "version",
]);

const API_CALL = /\b(?:utools|ztools|mewtools)\s*(?:\?\.)?\.\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*){0,2})/g;
const PRELOAD_CALL = /\bpreload\s*(?:\?\.)?\.\s*([A-Za-z_$][\w$]*)/g;
const SOURCE_EXTENSIONS = /\.(?:[cm]?js|jsx|ts|tsx|vue|svelte|html?)$/i;

function walk(dir, files = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, files);
    else if (SOURCE_EXTENSIONS.test(entry.name)) files.push(path);
  }
  return files;
}

function findPluginDirs(root) {
  if (statSync(root).isFile()) {
    return [{ id: basename(root), dir: root, manifest: null }];
  }
  let hasManifest = false;
  try {
    hasManifest = statSync(join(root, "plugin.json")).isFile();
  } catch {
    // Not a plugin root itself.
  }
  if (hasManifest) {
    return [{ id: basename(root), dir: root, manifest: join(root, "plugin.json") }];
  }
  const plugins = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    try {
      if (statSync(join(dir, "plugin.json")).isFile()) {
        plugins.push({ id: entry.name, dir, manifest: join(dir, "plugin.json") });
      }
    } catch {
      // Skip non-plugin folders.
    }
  }
  return plugins;
}

function scanPlugin(plugin) {
  const used = new Set();
  const preloadMethods = new Set();
  const unsupported = new Set();
  const files = walk(plugin.dir);
  for (const file of files) {
    let source = "";
    try {
      source = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const match of source.matchAll(API_CALL)) {
      const api = match[1];
      used.add(api);
      if (!SUPPORTED.has(api)) unsupported.add(api);
    }
    for (const match of source.matchAll(PRELOAD_CALL)) {
      preloadMethods.add(match[1]);
    }
  }
  const supportedCount = used.size - unsupported.size;
  return {
    id: plugin.id,
    files: files.length,
    usedApis: [...used].sort(),
    unsupportedApis: [...unsupported].sort(),
    preloadMethods: [...preloadMethods].sort(),
    supportsPreload: preloadMethods.size > 0,
    coverage: used.size === 0 ? 100 : Math.round((supportedCount / used.size) * 100),
  };
}

const args = process.argv.slice(2);
const json = args.includes("--json");
const root = args.find((arg) => !arg.startsWith("--"));
if (!root) {
  console.error("Usage: node scripts/scan-ztools-compat.mjs <plugins-dir> [--json]");
  process.exit(2);
}

let plugins;
try {
  plugins = findPluginDirs(root);
} catch (error) {
  console.error(`Cannot read ${root}: ${error.message}`);
  process.exit(2);
}

const results = plugins.map(scanPlugin).sort((a, b) => a.id.localeCompare(b.id));
if (json) {
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}

if (results.length === 0) {
  console.log("No plugin.json found under", root);
  process.exit(0);
}

const totalUsed = new Set();
const totalUnsupported = new Set();
for (const result of results) {
  for (const api of result.usedApis) totalUsed.add(api);
  for (const api of result.unsupportedApis) totalUnsupported.add(api);
}
const average = Math.round(results.reduce((sum, item) => sum + item.coverage, 0) / results.length);
const overall = totalUsed.size === 0 ? 100 : Math.round(((totalUsed.size - totalUnsupported.size) / totalUsed.size) * 100);

console.log(`Scanned ${results.length} plugin(s), ${results.reduce((sum, item) => sum + item.files, 0)} source file(s)`);
console.log(`API coverage: ${overall}% overall, ${average}% average per plugin`);
console.log("");
for (const result of results) {
  const missing = result.unsupportedApis.length ? result.unsupportedApis.join(", ") : "none";
  console.log(`${result.id}: ${result.coverage}% (${result.usedApis.length} APIs, preload: ${result.supportsPreload ? "yes" : "no"})`);
  console.log(`  missing: ${missing}`);
}
if (totalUnsupported.size > 0) {
  console.log("");
  console.log(`Unsupported APIs across the set: ${[...totalUnsupported].sort().join(", ")}`);
}
