#!/usr/bin/env node
// Scans ZTools/uTools plugins for bridge API usage and reports compatibility.
// Usage: node scripts/scan-ztools-compat.mjs <plugins-dir-or-asar> [--json]

import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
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
  "getNativeId",
  "getWindowType",
  "getWebContentsId",
  "getThemeInfo",
  "getUser",
  "isPurchasedUser",
  "fetchUserServerTemporaryToken",
  "getUserTempToken",
  "getSystemInfo",
  "getCurrentFolderPath",
  "readCurrentFolderPath",
  "readCurrentBrowserUrl",
  "getCursorScreenPoint",
  "getAllDisplays",
  "getPrimaryDisplay",
  "getDisplayNearestPoint",
  "getDisplayMatching",
  "dipToScreenPoint",
  "screenToDipPoint",
  "dipToScreenRect",
  "screenToDipRect",
  "onPluginEnter",
  "onPluginReady",
  "onPluginOut",
  "onPluginDetach",
  "onMainPush",
  "onThemeChange",
  "setSubInput",
  "removeSubInput",
  "setSubInputValue",
  "subInputFocus",
  "subInputBlur",
  "subInputSelect",
  "hideMainWindow",
  "showMainWindow",
  "hideMainWindowPasteText",
  "hideMainWindowPasteImage",
  "hideMainWindowPasteFile",
  "hideMainWindowTypeString",
  "setExpendHeight",
  "outPlugin",
  "hidePlugin",
  "createBrowserWindow",
  "sendToParent",
  "getFeatures",
  "setFeature",
  "removeFeature",
  "redirect",
  "getPathForFile",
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
  "dbStorage",
  "dbCryptoStorage.setItem",
  "dbCryptoStorage.getItem",
  "dbCryptoStorage.removeItem",
  "dbCryptoStorage",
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
  "findInPage",
  "stopFindInPage",
  "onFindInPageResult",
  "offFindInPageResult",
  "showNotification",
  "notify",
  "version",
]);

const API_CALL = /\b(?:utools|ztools|mewtools)\s*(?:\?\.)?\.\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*){0,2})/g;
const API_DEFINE = /\b(?:utools|ztools|mewtools)\s*(?:\?\.)?\.\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*){0,2})\s*=(?!=)/g;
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

function readAsarHeader(path) {
  const fd = openSync(path, "r");
  try {
    const prefix = Buffer.alloc(16);
    readSync(fd, prefix, 0, 16, 0);
    const headerSize = prefix.readUInt32LE(4);
    const jsonLength = prefix.readUInt32LE(12);
    if (
      headerSize < 8 ||
      headerSize > 64 * 1024 * 1024 ||
      jsonLength > headerSize - 8
    ) {
      throw new Error("invalid ASAR header");
    }
    const jsonBuffer = Buffer.alloc(jsonLength);
    readSync(fd, jsonBuffer, 0, jsonLength, 16);
    return {
      header: JSON.parse(jsonBuffer.toString("utf8")),
      dataOffset: 8 + headerSize,
    };
  } finally {
    closeSync(fd);
  }
}

function readAsarEntry(archive, entry) {
  const fd = openSync(archive.path, "r");
  try {
    const buffer = Buffer.alloc(entry.size);
    readSync(fd, buffer, 0, entry.size, archive.dataOffset + Number(entry.offset));
    return buffer;
  } finally {
    closeSync(fd);
  }
}

function walkAsar(node, prefix, files) {
  for (const [name, entry] of Object.entries(node.files || {})) {
    if (name === "node_modules" || name === ".git") continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (entry.files) walkAsar(entry, rel, files);
    else if (SOURCE_EXTENSIONS.test(name) && !entry.unpacked) files.push({ rel, entry });
  }
}

function asarPluginId(path, manifest) {
  if (manifest && typeof manifest.name === "string" && manifest.name.trim()) {
    return manifest.name.trim();
  }
  return basename(path)
    .replace(/\.asar$/i, "")
    .replace(/-[0-9a-f]{8}$/i, "")
    .replace(/-\d+\.\d+(?:\.\d+)*$/, "");
}

function asarPlugin(path) {
  const archive = { path, ...readAsarHeader(path) };
  const manifestEntry = archive.header.files?.["plugin.json"];
  let manifest = null;
  if (manifestEntry && manifestEntry.size != null) {
    try {
      manifest = JSON.parse(readAsarEntry(archive, manifestEntry).toString("utf8"));
    } catch {
      manifest = null;
    }
  }
  return { id: asarPluginId(path, manifest), kind: "asar", path, manifest };
}

function directoryPlugin(dir) {
  let manifest = null;
  try {
    manifest = JSON.parse(readFileSync(join(dir, "plugin.json"), "utf8"));
  } catch {
    manifest = null;
  }
  return { id: basename(dir), kind: "dir", path: dir, manifest };
}

function findPlugins(root) {
  if (statSync(root).isFile()) {
    return [/\.asar$/i.test(root) ? asarPlugin(root) : directoryPlugin(root)];
  }
  let hasManifest = false;
  try {
    hasManifest = statSync(join(root, "plugin.json")).isFile();
  } catch {
    // Not a plugin root itself.
  }
  if (hasManifest) {
    return [directoryPlugin(root)];
  }
  const plugins = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile() && /\.asar$/i.test(entry.name)) {
      try {
        plugins.push(asarPlugin(join(root, entry.name)));
      } catch {
        // Skip invalid ASAR archives.
      }
      continue;
    }
    if (entry.isDirectory()) {
      const dir = join(root, entry.name);
      try {
        if (statSync(join(dir, "plugin.json")).isFile()) {
          plugins.push(directoryPlugin(dir));
        }
      } catch {
        // Skip non-plugin folders.
      }
    }
  }
  return plugins;
}

function isDefinedByPlugin(api, defined) {
  if (defined.has(api)) return true;
  for (const candidate of defined) {
    if (candidate.startsWith(`${api}.`)) return true;
  }
  return false;
}

function scanPlugin(plugin) {
  const used = new Set();
  const defined = new Set();
  const preloadMethods = new Set();
  const unsupported = new Set();
  const sources = [];
  if (plugin.kind === "asar") {
    const archive = { path: plugin.path, ...readAsarHeader(plugin.path) };
    const entries = [];
    walkAsar(archive.header, "", entries);
    for (const { entry } of entries) {
      try {
        sources.push(readAsarEntry(archive, entry).toString("utf8"));
      } catch {
        // Skip unreadable entries.
      }
    }
  } else {
    for (const file of walk(plugin.path)) {
      try {
        sources.push(readFileSync(file, "utf8"));
      } catch {
        // Skip unreadable files.
      }
    }
  }
  for (const source of sources) {
    for (const match of source.matchAll(API_DEFINE)) {
      defined.add(match[1]);
    }
    for (const match of source.matchAll(PRELOAD_CALL)) {
      preloadMethods.add(match[1]);
    }
  }
  for (const source of sources) {
    for (const match of source.matchAll(API_CALL)) {
      const api = match[1];
      if (isDefinedByPlugin(api, defined)) continue;
      used.add(api);
      if (!SUPPORTED.has(api)) unsupported.add(api);
    }
  }
  const supportedCount = used.size - unsupported.size;
  return {
    id: plugin.id,
    format: plugin.kind,
    files: sources.length,
    usedApis: [...used].sort(),
    unsupportedApis: [...unsupported].sort(),
    preloadMethods: [...preloadMethods].sort(),
    supportsPreload: Boolean(plugin.manifest?.preload) || preloadMethods.size > 0,
    coverage: used.size === 0 ? 100 : Math.round((supportedCount / used.size) * 100),
  };
}

const args = process.argv.slice(2);
const json = args.includes("--json");
const root = args.find((arg) => !arg.startsWith("--"));
if (!root) {
  console.error("Usage: node scripts/scan-ztools-compat.mjs <plugins-dir-or-asar> [--json]");
  process.exit(2);
}

let plugins;
try {
  plugins = findPlugins(root);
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
