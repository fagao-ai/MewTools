// Sidecar loader: isolates plugin preload code and exposes its globals to the page.
const path = require("path");
const readline = require("readline");
const util = require("util");
const Module = require("module");

const RPC_PREFIX = "__MEWTOOLS_RPC__";
const pluginDir = process.argv[2] || "";
const preloadArg = process.argv[3] || "preload.js";
const preloadPath = path.isAbsolute(preloadArg) ? preloadArg : path.join(pluginDir, preloadArg);
let runtimeInfo = {};
try { runtimeInfo = JSON.parse(process.argv[4] || "{}"); } catch { runtimeInfo = {}; }
const pluginId = runtimeInfo.pluginId || "";
const storageCache = new Map(Object.entries(runtimeInfo.storage || {}));
const featureCache = new Map();
for (const feature of Array.isArray(runtimeInfo.features) ? runtimeInfo.features : []) {
  if (feature && typeof feature.code === "string") featureCache.set(feature.code, feature);
}
const cryptoCache = new Map(Object.entries(runtimeInfo.crypto || {}));

const rawStdoutWrite = process.stdout.write.bind(process.stdout);
process.stdout.write = function (chunk, encoding, callback) {
  if (typeof encoding === "function") return process.stderr.write(chunk, encoding);
  return process.stderr.write(chunk, encoding, callback);
};
const logToStderr = (...args) => process.stderr.write(`${util.format(...args)}\n`);
console.log = logToStderr;
console.info = logToStderr;
console.debug = logToStderr;
console.warn = logToStderr;

function respond(payload) {
  rawStdoutWrite(`${RPC_PREFIX}${JSON.stringify(payload)}\n`);
}

function serialize(value, depth = 0, seen = new WeakSet()) {
  if (value === undefined || depth > 8) return null;
  if (value === null) return null;
  if (typeof value === "function") return { __mewtoolsFunction: true };
  if (typeof value !== "object") return value;
  if (seen.has(value)) return null;
  seen.add(value);
  try {
    if (value instanceof Error) return { name: value.name, message: value.message };
    if (value instanceof Date) return value.toISOString();
    if (value instanceof Map) return serialize([...value], depth + 1, seen);
    if (value instanceof Set) return serialize([...value], depth + 1, seen);
    if (Array.isArray(value)) return value.map((item) => serialize(item, depth + 1, seen));
    const keys = new Set(Object.keys(value));
    let prototype = Object.getPrototypeOf(value);
    while (prototype && prototype !== Object.prototype) {
      for (const key of Object.getOwnPropertyNames(prototype)) {
        if (key === "constructor") continue;
        const descriptor = Object.getOwnPropertyDescriptor(prototype, key);
        if (descriptor && typeof descriptor.value === "function") keys.add(key);
      }
      prototype = Object.getPrototypeOf(prototype);
    }
    const output = {};
    for (const key of keys) {
      try {
        output[key] = serialize(value[key], depth + 1, seen);
      } catch {
        output[key] = null;
      }
    }
    return output;
  } finally {
    seen.delete(value);
  }
}

function isThenable(value) {
  return value !== null && (typeof value === "object" || typeof value === "function") && typeof value.then === "function";
}

const exposedGlobals = {};
let enterListener = null;
let outListener = null;
let findInPageListener = null;
const pendingEnter = [];
const pendingOut = [];
let hostSequence = 0;
let asyncSequence = 0;
let functionSequence = 0;
const pendingHostCalls = new Map();
const pendingGlobalResults = new Map();
const returnedFunctions = new Map();

function sendEvent(payload) {
  respond({
    method: "__sidecarEvent",
    payload: Object.assign({ pluginId }, serialize(payload)),
  });
}

function descriptorCallback(value) {
  if (!value || typeof value !== "object" || typeof value.__callback !== "number") return null;
  const id = value.__callback;
  return (...args) => sendEvent({ kind: "callback", id, args });
}

function restoreCallback(value, seen = new WeakSet()) {
  const callback = descriptorCallback(value);
  if (callback) return callback;
  if (Array.isArray(value)) return value.map((item) => restoreCallback(item, seen));
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return null;
  seen.add(value);
  try {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, restoreCallback(item, seen)]),
    );
  } finally {
    seen.delete(value);
  }
}

function serializeResult(value) {
  if (typeof value === "function") {
    const id = `fn-${++functionSequence}`;
    returnedFunctions.set(id, value);
    return { __mewtoolsFunctionRef: id };
  }
  return serialize(value);
}

function hostCall(method, args = []) {
  const id = `host-${++hostSequence}`;
  return new Promise((resolve, reject) => {
    pendingHostCalls.set(id, { resolve, reject });
    respond({
      method: "__hostCall",
      payload: { pluginId, request: { id, method, args: serialize(args) } },
    });
    setTimeout(() => {
      const pending = pendingHostCalls.get(id);
      if (!pending) return;
      pendingHostCalls.delete(id);
      pending.reject(new Error("host call timed out"));
    }, 20_000);
  });
}

function syncPath(name) {
  const paths = runtimeInfo.paths || {};
  const key = String(name || "").toLowerCase();
  if (key === "plugindata") return paths.pluginData || "";
  return paths[key] || "";
}

function cloneValue(value) {
  if (value === undefined) return null;
  try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); }
}

const hostMethods = {
  getAppName: () => "Mewtools",
  getAppVersion: () => runtimeInfo.version || "0.1.0",
  version: runtimeInfo.version || "0.1.0",
  isDev: runtimeInfo.isDev === true,
  isDevelopment: () => runtimeInfo.isDev === true,
  isMacOs: () => runtimeInfo.os === "macos",
  isMacOS: () => runtimeInfo.os === "macos",
  isWindows: () => runtimeInfo.os === "windows",
  isLinux: () => runtimeInfo.os === "linux",
  isDarkColors: () => runtimeInfo.dark === true,
  getThemeInfo: () => {
    const dark = runtimeInfo.dark === true;
    return {
      isDark: dark,
      primaryColor:
        typeof runtimeInfo.primaryColor === "string" && runtimeInfo.primaryColor
          ? runtimeInfo.primaryColor
          : dark
            ? "#34d399"
            : "#059669",
      customColor: null,
      windowMaterial: "none",
    };
  },
  getNativeId: () => String(runtimeInfo.nativeId || ""),
  getWindowType: () => String(runtimeInfo.windowType || "main"),
  getWebContentsId: () => Number(runtimeInfo.webContentsId || 1),
  getUser: () => null,
  isPurchasedUser: () => false,
  fetchUserServerTemporaryToken: () => Promise.reject(new Error("Mewtools 未登录")),
  getPathForFile: () => "",
  findInPage: (text, options) => hostCall("findInPage", [text, options]),
  stopFindInPage: (action) => hostCall("stopFindInPage", [action]),
  onFindInPageResult: (callback) => {
    if (typeof callback === "function") findInPageListener = callback;
  },
  offFindInPageResult: (callback) => {
    if (!callback || findInPageListener === callback) findInPageListener = null;
  },
  getPath: syncPath,
  getAppPath: () => runtimeInfo.appPath || "",
  getSystemInfo: () => runtimeInfo.systemInfo || {},
  getCopyedFiles: () => runtimeInfo.clipboardFiles || [],
  getCursorScreenPoint: () => cloneValue(runtimeInfo.cursor || { x: 0, y: 0 }),
  getAllDisplays: () => cloneValue(runtimeInfo.displays || []),
  getPrimaryDisplay: () => {
    const list = Array.isArray(runtimeInfo.displays) ? runtimeInfo.displays : [];
    const primary = list.find((display) => display && display.primary) || list[0];
    return primary ? cloneValue(primary) : null;
  },
  getDisplayNearestPoint: (point) => {
    const list = Array.isArray(runtimeInfo.displays) ? runtimeInfo.displays : [];
    const x = Number(point && point.x) || 0;
    const y = Number(point && point.y) || 0;
    let best = null;
    let bestDistance = Infinity;
    for (const display of list) {
      const bounds = display && display.bounds;
      if (!bounds) continue;
      if (x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height) {
        return cloneValue(display);
      }
      const dx = x - (bounds.x + bounds.width / 2);
      const dy = y - (bounds.y + bounds.height / 2);
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = display;
      }
    }
    return best ? cloneValue(best) : null;
  },
  getDisplayMatching: (rect) => hostCall("getDisplayMatching", [rect]),
  dipToScreenPoint: (point) => hostCall("dipToScreenPoint", [point]),
  screenToDipPoint: (point) => hostCall("screenToDipPoint", [point]),
  dipToScreenRect: (rect) => hostCall("dipToScreenRect", [rect]),
  screenToDipRect: (rect) => hostCall("screenToDipRect", [rect]),
  getFeatures: (codes) => {
    const list = [...featureCache.values()].map(cloneValue);
    return Array.isArray(codes) ? list.filter((feature) => codes.includes(feature.code)) : list;
  },
  setFeature(feature) {
    if (
      !feature ||
      typeof feature !== "object" ||
      typeof feature.code !== "string" ||
      !feature.code.trim() ||
      !Array.isArray(feature.cmds)
    ) {
      return { success: false, error: "Invalid feature structure" };
    }
    const normalized = cloneValue(feature);
    normalized.code = String(normalized.code).trim();
    featureCache.set(normalized.code, normalized);
    void hostCall("setFeature", [normalized]);
    return { success: true };
  },
  removeFeature(code) {
    const key = String(code);
    const existed = featureCache.delete(key);
    if (existed) void hostCall("removeFeature", [key]);
    return existed;
  },
  onThemeChange: () => true,
  onPluginEnter(listener) {
    if (typeof listener !== "function") return;
    enterListener = listener;
    while (pendingEnter.length) listener(pendingEnter.shift());
  },
  onPluginOut(listener) {
    if (typeof listener !== "function") return;
    outListener = listener;
    while (pendingOut.length) listener(pendingOut.shift());
  },
  copyText: (text) => hostCall("copyText", [String(text == null ? "" : text)]),
  copyImage: (image) => hostCall("copyImage", [image]),
  copyFiles: (paths) => hostCall("copyFiles", [paths]),
  copyFile: (path) => hostCall("copyFiles", [Array.isArray(path) ? path : [path]]),
  showOpenDialog: (options) => hostCall("showOpenDialog", [options]),
  showSaveDialog: (options) => hostCall("showSaveDialog", [options]),
  selectFile: (options) => hostCall("selectFile", [options]),
  selectDirectory: (options) => hostCall("selectDirectory", [options]),
  selectFolder: (options) => hostCall("selectDirectory", [options]),
  screenCapture(callback) {
    return hostCall("screenCapture", []).then((result) => {
      const image =
        typeof result === "string" ? result : (result && (result.url || result.image)) || "";
      const resolved = restoreCallback(callback);
      if (resolved) resolved(image, result && result.bounds);
      return image;
    });
  },
  screenColorPick(callback) {
    return hostCall("screenColorPick", []).then((result) => {
      const resolved = restoreCallback(callback);
      if (resolved) resolved(result);
      return result;
    });
  },
  shellOpenExternal: (url) => hostCall("shellOpenExternal", [url]),
  shellOpenPath: (pathname) => hostCall("shellOpenPath", [pathname]),
  shellShowItemInFolder: (pathname) => hostCall("shellShowItemInFolder", [pathname]),
  shellTrashItem: (pathname) => hostCall("shellTrashItem", [pathname]),
  hideMainWindowPasteText: (text) => {
    void hostCall("hideMainWindowPasteText", [String(text == null ? "" : text)]);
    return true;
  },
  hideMainWindowPasteImage: (image) => {
    void hostCall("hideMainWindowPasteImage", [String(image == null ? "" : image)]);
    return true;
  },
  hideMainWindowPasteFile: (file) => {
    void hostCall("hideMainWindowPasteFile", [Array.isArray(file) ? file : [file]]);
    return true;
  },
  hideMainWindowTypeString: (text) => {
    void hostCall("hideMainWindowTypeString", [String(text == null ? "" : text)]);
    return true;
  },
  readCurrentFolderPath: () => hostCall("readCurrentFolderPath", []),
  readCurrentBrowserUrl: () => hostCall("readCurrentBrowserUrl", []),
  redirect: (label, payload) => hostCall("redirect", [label, payload]),
  sendToParent: (channel, ...args) => hostCall("sendToParent", [String(channel), args]),
  getFileIcon: (pathname) => hostCall("getFileIcon", [pathname]),
  showNotification: (body, options) => hostCall("showNotification", [body, options]),
  dbStorage: {
    getItem(key) {
      const name = String(key);
      return storageCache.has(name) ? cloneValue(storageCache.get(name)) : null;
    },
    setItem(key, value) {
      const name = String(key);
      storageCache.set(name, cloneValue(value));
      void hostCall("dbStoragePut", [name, value]);
      return true;
    },
    removeItem(key) {
      const name = String(key);
      storageCache.delete(name);
      void hostCall("dbStorageRemove", [name]);
      return true;
    },
  },
  dbCryptoStorage: {
    getItem(key) {
      const name = String(key);
      return cryptoCache.has(name) ? cloneValue(cryptoCache.get(name)) : null;
    },
    setItem(key, value) {
      const name = String(key);
      cryptoCache.set(name, cloneValue(value));
      void hostCall("dbCryptoStoragePut", [name, value]);
      return true;
    },
    removeItem(key) {
      const name = String(key);
      cryptoCache.delete(name);
      void hostCall("dbCryptoStorageRemove", [name]);
      return true;
    },
  },
};
const baselineHostKeys = new Set(Object.keys(hostMethods));

const fakeWindow = new Proxy(
  { ztools: hostMethods, utools: hostMethods, mewtools: hostMethods },
  {
    get(target, key) {
      if (key === Symbol.for("window")) return target;
      if (key in target) return target[key];
      return globalThis[key];
    },
    set(target, key, value) {
      target[key] = value;
      if (typeof key === "string" && key !== "ztools" && key !== "utools" && key !== "mewtools") {
        exposedGlobals[key] = value;
      }
      return true;
    },
    deleteProperty(target, key) {
      delete target[key];
      if (typeof key === "string") delete exposedGlobals[key];
      return true;
    },
    has(target, key) { return key in target || key in globalThis; },
  },
);
globalThis.window = fakeWindow;

function electronShim() {
  const ipcListeners = new Map();
  const ipcRenderer = {
    on(channel, listener) {
      if (typeof listener !== "function") return;
      const key = String(channel);
      if (!ipcListeners.has(key)) ipcListeners.set(key, new Set());
      ipcListeners.get(key).add({ listener, once: false });
    },
    once(channel, listener) {
      if (typeof listener !== "function") return;
      const key = String(channel);
      if (!ipcListeners.has(key)) ipcListeners.set(key, new Set());
      ipcListeners.get(key).add({ listener, once: true });
    },
    off(channel, listener) {
      const handlers = ipcListeners.get(String(channel));
      if (!handlers) return;
      for (const entry of [...handlers]) {
        if (entry.listener === listener) handlers.delete(entry);
      }
      if (handlers.size === 0) ipcListeners.delete(String(channel));
    },
    removeListener(channel, listener) {
      ipcRenderer.off(channel, listener);
    },
    sendTo(targetId, channel, ...args) {
      void hostCall("ipcSendTo", [Number(targetId), String(channel), args]);
    },
    send(channel, ...args) {
      void hostCall("sendToParent", [String(channel), args]);
    },
  };
  ipcRenderer.dispatch = (payload) => {
    const detail = payload && typeof payload === "object" ? payload : {};
    const handlers = ipcListeners.get(String(detail.channel || ""));
    if (!handlers) return;
    const event = { senderId: Number(detail.senderId) || 0 };
    const args = Array.isArray(detail.args) ? detail.args : [];
    for (const entry of [...handlers]) {
      try {
        entry.listener(event, ...args);
      } catch (error) {
        process.stderr.write(`ipc listener failed: ${error && error.message ? error.message : error}\n`);
      }
      if (entry.once) handlers.delete(entry);
    }
    if (handlers.size === 0) ipcListeners.delete(String(detail.channel || ""));
  };
  return {
    ipcRenderer,
    clipboard: {
      writeText: (text) => { void hostMethods.copyText(text); },
      readText: () => runtimeInfo.clipboardText || "",
    },
    webUtils: { getPathForFile: () => "" },
  };
}

const sharedElectron = electronShim();

function loadPreload() {
  const electron = sharedElectron;
  const originalLoad = Module._load;
  const originalResolve = Module._resolveFilename;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === "electron") return electron;
    return originalLoad.call(this, request, parent, isMain);
  };
  if (typeof originalResolve === "function") {
    Module._resolveFilename = function patchedResolve(request, parent, isMain, options) {
      if (request === "electron") return "electron";
      return originalResolve.call(this, request, parent, isMain, options);
    };
  }
  if (Module._cache) {
    Module._cache.electron = {
      id: "electron",
      filename: "electron",
      loaded: true,
      exports: electron,
      paths: [],
      children: [],
    };
  }
  const localRequire = typeof Module.createRequire === "function"
    ? Module.createRequire(preloadPath)
    : require;
  try {
    const loaded = localRequire(preloadPath);
    if (loaded && typeof loaded === "object") {
      const exported = loaded.default && typeof loaded.default === "object" ? loaded.default : loaded;
      if (Object.keys(exported).length) exposedGlobals.preload = exported;
    }
  } catch (error) {
    process.stderr.write(`preload load failed: ${error && error.message ? error.message : error}\n`);
  } finally {
    Module._load = originalLoad;
    if (typeof originalResolve === "function") Module._resolveFilename = originalResolve;
    if (Module._cache) delete Module._cache.electron;
  }
}

function serializeGlobals() {
  const globals = Object.assign({}, exposedGlobals);
  const extensions = {};
  for (const [key, value] of Object.entries(hostMethods)) {
    if (!baselineHostKeys.has(key)) extensions[key] = value;
  }
  if (Object.keys(extensions).length) globals.__ztoolsExtensions = extensions;
  return serialize(globals);
}

function splitPath(pathname) {
  return String(pathname || "").split(".").filter(Boolean);
}

function globalAtPath(pathname) {
  const segments = splitPath(pathname);
  if (!segments.length) return { object: null, key: "" };
  let object;
  let index = 0;
  if (["ztools", "utools", "mewtools"].includes(segments[0])) {
    object = hostMethods;
    index = 1;
  } else {
    object = exposedGlobals;
  }
  for (; index < segments.length - 1; index += 1) {
    if (!object || typeof object !== "object") return { object: null, key: "" };
    object = object[segments[index]];
  }
  return { object, key: segments[segments.length - 1] || "" };
}

function invokeGlobal(pathname, rawArgs) {
  const { object, key } = globalAtPath(pathname);
  if (!object || !key) throw new Error(`preload global not found: ${pathname}`);
  const method = object[key];
  if (typeof method !== "function") return { value: serialize(method) };
  const args = Array.isArray(rawArgs) ? rawArgs.map((arg) => restoreCallback(arg)) : [];
  return { value: method.apply(object, args) };
}

function callGlobalSync(pathname, rawArgs) {
  const outcome = invokeGlobal(pathname, rawArgs);
  if (isThenable(outcome.value)) {
    const token = `async-${++asyncSequence}`;
    const pending = Promise.resolve(outcome.value).then(serializeResult);
    pending.catch(() => {});
    pendingGlobalResults.set(token, pending);
    return { __mewtoolsAsyncToken: token };
  }
  return serializeResult(outcome.value);
}

async function callGlobalAsync(pathname, rawArgs) {
  const outcome = invokeGlobal(pathname, rawArgs);
  const value = isThenable(outcome.value) ? await outcome.value : outcome.value;
  return serializeResult(value);
}

function resolveHostCall(request) {
  const pending = pendingHostCalls.get(request.id);
  if (!pending) return;
  pendingHostCalls.delete(request.id);
  if (request.error) pending.reject(new Error(request.error));
  else pending.resolve(request.result);
}

function dispatchHostEvent(kind, payload) {
  if (kind === "enter") {
    if (enterListener) enterListener(payload);
    else pendingEnter.push(payload);
  } else if (kind === "out") {
    if (outListener) outListener(payload);
    else pendingOut.push(payload);
  } else if (kind === "ipcMessage") {
    sharedElectron.ipcRenderer.dispatch(payload);
  } else if (kind === "findInPageResult") {
    if (typeof findInPageListener === "function") {
      try {
        findInPageListener(payload);
      } catch (error) {
        process.stderr.write(`findInPage listener failed: ${error && error.message ? error.message : error}\n`);
      }
    }
  } else if (kind === "cryptoUpdate") {
    if (payload && typeof payload === "object" && typeof payload.key === "string") {
      if (payload.removed) cryptoCache.delete(payload.key);
      else cryptoCache.set(payload.key, cloneValue(payload.value));
    }
  } else if (kind === "theme" && payload && typeof payload === "object") {
    runtimeInfo.dark = payload.dark === true;
    if (typeof payload.primaryColor === "string" && payload.primaryColor) {
      runtimeInfo.primaryColor = payload.primaryColor;
    }
  }
}

const lineReader = readline.createInterface({ input: process.stdin });
let idleTimer;

function resetIdleTimer() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => process.exit(0), 5 * 60 * 1000);
}

lineReader.on("line", async (line) => {
  resetIdleTimer();
  let request;
  try { request = JSON.parse(line); } catch { return; }
  if (request && request.method === "__hostReply") {
    resolveHostCall(request.args?.[0] || {});
    return;
  }
  if (!request || request.id == null || !request.method) return;
  try {
    let result = null;
    switch (request.method) {
      case "__installPreloadGlobals":
        Object.assign(runtimeInfo, request.args?.[0] || {});
        if (request.args?.[0] && request.args[0].storage) {
          storageCache.clear();
          for (const [key, value] of Object.entries(request.args[0].storage)) storageCache.set(key, value);
        }
        if (request.args?.[0] && Array.isArray(request.args[0].features)) {
          featureCache.clear();
          for (const feature of request.args[0].features) {
            if (feature && typeof feature.code === "string") featureCache.set(feature.code, feature);
          }
        }
        if (request.args?.[0] && request.args[0].crypto && typeof request.args[0].crypto === "object") {
          cryptoCache.clear();
          for (const [key, value] of Object.entries(request.args[0].crypto)) {
            cryptoCache.set(key, value);
          }
        }
        result = serializeGlobals();
        break;
      case "__syncGlobalCall":
        result = callGlobalSync(String(request.args?.[0] || ""), request.args?.[1] || []);
        break;
      case "__globalCall":
        result = await callGlobalAsync(String(request.args?.[0] || ""), request.args?.[1] || []);
        break;
      case "__globalAwait": {
        const token = String(request.args?.[0] || "");
        const pending = pendingGlobalResults.get(token);
        pendingGlobalResults.delete(token);
        if (!pending) throw new Error(`preload async result not found: ${token}`);
        result = await pending;
        break;
      }
      case "__invokeFunctionRef": {
        const callback = returnedFunctions.get(String(request.args?.[0] || ""));
        if (typeof callback !== "function") throw new Error("preload callback not found");
        const callbackArgs = Array.isArray(request.args?.[1]) ? request.args[1].map(restoreCallback) : [];
        const value = await callback(...callbackArgs);
        result = serializeResult(value);
        break;
      }
      case "__hostEvent": {
        dispatchHostEvent(String(request.args?.[0] || ""), request.args?.[1]);
        result = true;
        break;
      }
      default:
        result = null;
    }
    respond({ id: request.id, result });
  } catch (error) {
    respond({ id: request.id, error: error && error.message ? error.message : String(error) });
  }
});

lineReader.on("close", () => process.exit(0));
loadPreload();
resetIdleTimer();
