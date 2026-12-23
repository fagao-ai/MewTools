(function () {
  "use strict";
  const PLUGIN_ID = __PLUGIN_ID__;
  const APP_VERSION = __MEW_VERSION__;
  const IS_DEV = __MEW_DEV__;
  const WINDOW_TYPE = __MEW_WINDOW_TYPE__;
  const WINDOW_ID = __MEW_WINDOW_ID__;
  const WEB_CONTENTS_ID = __MEW_WEB_CONTENTS_ID__;
  const NATIVE_ID = __MEW_NATIVE_ID__;
  const INITIAL_DATA = __PLUGIN_DATA__;
  const PRELOAD_GLOBALS = __PRELOAD_GLOBALS__;
  const PLUGIN_BASE = __PLUGIN_BASE__;
  window.__MEW_OS__ = "__MEW_OS_NAME__";
  let currentDark = __MEW_DARK__;
  const runtime = Object.assign({
    paths: {},
    appPath: "",
    nativeId: NATIVE_ID,
    windowId: WINDOW_ID,
    windowType: WINDOW_TYPE,
    webContentsId: WEB_CONTENTS_ID,
    features: [],
    systemInfo: {},
    clipboardFiles: [],
    cursor: { x: 0, y: 0 },
    currentFolder: "",
    displays: [],
  }, (INITIAL_DATA && INITIAL_DATA.runtime) || {});
  let clipboardFiles = Array.isArray(runtime.clipboardFiles) ? runtime.clipboardFiles : [];
  const pending = new Map();
  let sequence = 1;
  let enterCallback = null;
  let outCallback = null;
  let subInputCallback = null;
  let themeCallback = null;
  let pendingEnter = null;
  let pendingOut = null;
  let extraHostHandler = null;

  function post(message) {
    if (!window.nsh || typeof window.nsh.postMessage !== "function") return;
    const payload =
      message && typeof message === "object"
        ? Object.assign({}, message, { windowId: WINDOW_ID, pluginId: PLUGIN_ID })
        : message;
    window.nsh.postMessage(JSON.stringify(payload));
  }

  function rpc(method, args) {
    return new Promise((resolve, reject) => {
      const id = sequence++;
      pending.set(id, { resolve, reject });
      post({ id, method, args });
    });
  }

  function deliver(message) {
    if (message.id == null) {
      window.__onHost && window.__onHost(message);
      return;
    }
    const callback = pending.get(message.id);
    if (!callback) return;
    pending.delete(message.id);
    if (message.error) callback.reject(new Error(message.error));
    else callback.resolve(message.result);
  }

  window.addEventListener("message", (event) => {
    try { deliver(typeof event.data === "string" ? JSON.parse(event.data) : event.data); }
    catch (_) {}
  });

  const sidecarCallbacks = new Map();
  let sidecarCallbackId = (function () {
    let hash = 0;
    for (let index = 0; index < WINDOW_ID.length; index += 1) {
      hash = (hash * 31 + WINDOW_ID.charCodeAt(index)) >>> 0;
    }
    return (hash % 100000) * 1000;
  })();
  let installPreloadGlobals = () => {};

  function applyTheme(dark, primaryColor) {
    currentDark = !!dark;
    runtime.dark = currentDark;
    if (typeof primaryColor === "string" && primaryColor) {
      runtime.primaryColor = primaryColor;
    }
    if (document.documentElement) {
      document.documentElement.classList.toggle("dark", currentDark);
      document.documentElement.style.setProperty("--mewtools-dark", currentDark ? "1" : "0");
    }
    if (typeof themeCallback === "function") themeCallback(currentDark);
  }

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setTimeout(() => {
      if (!event.defaultPrevented) post({ method: "__escape", args: [] });
    }, 0);
  });

  window.__onHost = function (message) {
    if (!message || !message.method) return;
    if (message.method === "__enter") {
      if (typeof enterCallback === "function") queueMicrotask(() => enterCallback(message.payload));
      else pendingEnter = message.payload;
    } else if (message.method === "__out") {
      if (typeof outCallback === "function") queueMicrotask(() => outCallback(message.payload));
      else pendingOut = message.payload;
    } else if (message.method === "__cmd") {
      if (typeof enterCallback === "function") queueMicrotask(() => enterCallback(message.payload));
      else pendingEnter = message.payload;
    } else if (message.method === "__subInput") {
      if (typeof subInputCallback === "function") {
        subInputCallback({ text: message.text, value: message.text });
      }
    } else if (message.method === "__theme") {
      applyTheme(message.dark, message.primaryColor);
    } else if (message.method === "__dbSync") {
      syncData(message.payload);
    } else if (message.method === "__runtimeInfo") {
      Object.assign(runtime, message.payload || {});
      if (Array.isArray(runtime.clipboardFiles)) clipboardFiles = runtime.clipboardFiles;
    } else if (message.method === "__clipboardFiles") {
      clipboardFiles = Array.isArray(message.payload) ? message.payload : [];
      runtime.clipboardFiles = clipboardFiles;
    } else if (message.method === "__key") {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: message.key }));
    } else if (message.method === "__sidecarEvent") {
      handleSidecarEvent(message.payload);
    } else if (message.method === "__sidecarHostCall") {
      void handlePreloadHostCall(message.payload && message.payload.request);
    } else if (message.method === "__installPreloadGlobals") {
      installPreloadGlobals(message.payload);
    } else if (
      message.method === "__ipcMessage" ||
      message.method === "__browserWindowReady" ||
      message.method === "__browserWindowError" ||
      message.method === "__browserWindowClosed" ||
      message.method === "__browserWindowState" ||
      message.method === "__mainPushQuery" ||
      message.method === "__mainPushSelect"
    ) {
      if (typeof extraHostHandler === "function") extraHostHandler(message);
    }
  };

  const localDocs = new Map(Object.entries((INITIAL_DATA && INITIAL_DATA.docs) || {}));
  const localStorageMap = new Map(Object.entries((INITIAL_DATA && INITIAL_DATA.storage) || {}));
  const localAttachments = new Map(Object.entries((INITIAL_DATA && INITIAL_DATA.attachments) || {}));
  const dirtyDocs = new Set();
  const dirtyStorage = new Set();
  const dirtyAttachments = new Set();

  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function revisionGeneration(rev) {
    if (typeof rev === "number") return Number.isFinite(rev) ? Math.max(0, Math.floor(rev)) : 0;
    if (typeof rev === "string") {
      const match = /^(\d+)/.exec(rev);
      if (match) return Number(match[1]);
    }
    return 0;
  }

  function hashText(text) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0").repeat(4);
  }

  function nextRevision(previous, payload) {
    const generation = revisionGeneration(previous) + 1;
    const seed = JSON.stringify(payload == null ? null : payload) + ":" + generation;
    return `${generation}-${hashText(seed)}`;
  }

  function syncData(data) {
    if (!data) return;
    const docs = data.docs || {};
    for (const key of Array.from(localDocs.keys())) {
      if (!(key in docs) && !dirtyDocs.has(key)) localDocs.delete(key);
    }
    for (const entry of Object.entries(docs)) {
      if (!dirtyDocs.has(entry[0])) localDocs.set(entry[0], entry[1]);
    }
    const storage = data.storage || {};
    for (const key of Array.from(localStorageMap.keys())) {
      if (!(key in storage) && !dirtyStorage.has(key)) localStorageMap.delete(key);
    }
    for (const entry of Object.entries(storage)) {
      if (!dirtyStorage.has(entry[0])) localStorageMap.set(entry[0], entry[1]);
    }
    const attachments = data.attachments || {};
    for (const key of Array.from(localAttachments.keys())) {
      if (!(key in attachments) && !dirtyAttachments.has(key)) localAttachments.delete(key);
    }
    for (const entry of Object.entries(attachments)) {
      if (!dirtyAttachments.has(entry[0])) localAttachments.set(entry[0], entry[1]);
    }
  }

  function bytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function base64Length(base64) {
    const compact = String(base64 || "").replace(/\s+/g, "");
    if (!compact) return 0;
    const padding = compact.endsWith("==") ? 2 : compact.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((compact.length * 3) / 4) - padding);
  }

  function normalizeAttachment(attachment) {
    if (typeof attachment === "string") {
      const comma = attachment.indexOf(",");
      if (attachment.startsWith("data:") && comma >= 0) {
        const header = attachment.slice(5, comma);
        return {
          data: attachment.slice(comma + 1).replace(/\s+/g, ""),
          mime: header.split(";")[0] || "",
        };
      }
      return { data: attachment.replace(/\s+/g, ""), mime: "" };
    }
    if (attachment instanceof Uint8Array) {
      return { data: bytesToBase64(attachment), mime: "" };
    }
    if (attachment instanceof ArrayBuffer) {
      return { data: bytesToBase64(new Uint8Array(attachment)), mime: "" };
    }
    if (ArrayBuffer.isView(attachment)) {
      return {
        data: bytesToBase64(
          new Uint8Array(attachment.buffer, attachment.byteOffset, attachment.byteLength),
        ),
        mime: "",
      };
    }
    return null;
  }

  function attachmentKey(docId, attachmentId) {
    return attachmentId == null || attachmentId === ""
      ? String(docId)
      : `${docId}\u001f${attachmentId}`;
  }

  function decodeAttachment(key) {
    const entry = localAttachments.get(key);
    if (!entry || typeof entry.data !== "string") return null;
    try {
      return base64ToBytes(entry.data);
    } catch (_) {
      return null;
    }
  }

  function saveAttachment(docId, attachmentId, attachment, type) {
    const normalized = normalizeAttachment(attachment);
    if (!normalized) {
      return {
        id: docId,
        ok: false,
        error: true,
        name: "exception",
        message: "Attachment must be a Uint8Array, ArrayBuffer, or base64 string",
      };
    }
    const key = attachmentKey(docId, attachmentId);
    const mime = String(type || normalized.mime || "application/octet-stream");
    const info = { type: mime, data: normalized.data };
    localAttachments.set(key, info);
    dirtyAttachments.add(key);
    post({ method: "dbAttachmentPut", args: [key, info] });

    const existing = localDocs.get(docId);
    const doc = existing ? clone(existing) : { _id: docId };
    const attachmentName = attachmentId || "default";
    const rev = nextRevision(doc._rev, {
      docId,
      attachmentName,
      data: info.data,
    });
    const attachments = Object.assign({}, doc._attachments || {});
    attachments[attachmentName] = {
      content_type: mime,
      length: base64Length(info.data),
      revpos: revisionGeneration(rev),
    };
    doc._attachments = attachments;
    doc._rev = rev;
    localDocs.set(docId, doc);
    dirtyDocs.add(docId);
    post({ method: "dbPut", args: [doc] });
    return { id: docId, ok: true, rev };
  }

  function deleteAttachment(docId, attachmentId) {
    const key = attachmentKey(docId, attachmentId);
    localAttachments.delete(key);
    dirtyAttachments.add(key);
    post({ method: "dbAttachmentRemove", args: [key] });

    const existing = localDocs.get(docId);
    if (!existing) return { id: docId, ok: true };
    const doc = clone(existing);
    const attachmentName = attachmentId || "default";
    if (doc._attachments && typeof doc._attachments === "object") {
      delete doc._attachments[attachmentName];
      if (Object.keys(doc._attachments).length === 0) delete doc._attachments;
    }
    const rev = nextRevision(doc._rev, { docId, removed: attachmentName });
    doc._rev = rev;
    localDocs.set(docId, doc);
    dirtyDocs.add(docId);
    post({ method: "dbPut", args: [doc] });
    return { id: docId, ok: true, rev };
  }

  const db = {
    put(document) {
      if (!document || typeof document !== "object" || Array.isArray(document) || document._id == null) {
        throw new Error("db.put requires a document with _id");
      }
      const id = String(document._id);
      const previous = localDocs.get(id);
      const baseRev = previous && previous._rev != null ? previous._rev : document._rev;
      const rev = nextRevision(baseRev, document);
      const stored = Object.assign({}, clone(document), { _id: id, _rev: rev });
      localDocs.set(id, stored);
      dirtyDocs.add(id);
      post({ method: "dbPut", args: [stored] });
      return { id, ok: true, rev };
    },
    get(id) {
      const document = localDocs.get(String(id));
      return document ? clone(document) : null;
    },
    remove(docOrId) {
      const id = typeof docOrId === "string" ? docOrId : String((docOrId && docOrId._id) || "");
      const previous = localDocs.get(id);
      const baseRev = previous ? previous._rev : docOrId && docOrId._rev;
      const rev = nextRevision(baseRev, { _id: id, _deleted: true });
      localDocs.delete(id);
      dirtyDocs.add(id);
      for (const key of Array.from(localAttachments.keys())) {
        if (key === id || key.startsWith(id + "\u001f")) {
          localAttachments.delete(key);
          dirtyAttachments.add(key);
          post({ method: "dbAttachmentRemove", args: [key] });
        }
      }
      post({ method: "dbRemove", args: [id] });
      return { id, ok: true, rev };
    },
    post(document) {
      if (!document || typeof document !== "object" || Array.isArray(document)) {
        throw new Error("db.post requires a document");
      }
      const next = clone(document);
      if (next._id == null) {
        next._id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }
      return db.put(next);
    },
    bulkDocs(documents) {
      if (!Array.isArray(documents)) {
        throw new Error("db.bulkDocs requires an array");
      }
      return documents.map((document) => {
        if (document && document._deleted) return db.remove(document);
        if (document && document._id == null) return db.post(document);
        return db.put(document);
      });
    },
    info() {
      return { doc_count: localDocs.size, update_seq: localDocs.size };
    },
    allDocs(key) {
      if (Array.isArray(key)) {
        return key
          .map((id) => localDocs.get(String(id)))
          .filter((document) => document !== undefined)
          .map((document) => clone(document));
      }
      const match = key == null ? "" : String(key);
      const output = [];
      for (const entry of localDocs.entries()) {
        if (!match || entry[0].startsWith(match)) output.push(clone(entry[1]));
      }
      return output;
    },
    postAttachment(id, attachment, type) {
      return saveAttachment(String(id), null, attachment, type);
    },
    getAttachment(id, attachmentId) {
      if (attachmentId != null) {
        return decodeAttachment(attachmentKey(String(id), String(attachmentId)));
      }
      const direct = decodeAttachment(attachmentKey(String(id), null));
      if (direct) return direct;
      const prefix = String(id) + "\u001f";
      for (const key of localAttachments.keys()) {
        if (key.startsWith(prefix)) return decodeAttachment(key);
      }
      return null;
    },
    getAttachmentType(id, attachmentId) {
      if (attachmentId != null) {
        const entry = localAttachments.get(attachmentKey(String(id), String(attachmentId)));
        return entry && typeof entry.type === "string" ? entry.type : null;
      }
      const direct = localAttachments.get(attachmentKey(String(id), null));
      if (direct && typeof direct.type === "string") return direct.type;
      const prefix = String(id) + "\u001f";
      for (const [key, entry] of localAttachments.entries()) {
        if (key.startsWith(prefix) && entry && typeof entry.type === "string") return entry.type;
      }
      return null;
    },
    putAttachment(docId, attachmentId, attachment, type) {
      return saveAttachment(
        String(docId),
        attachmentId == null ? null : String(attachmentId),
        attachment,
        type,
      );
    },
    removeAttachment(docId, attachmentId) {
      return deleteAttachment(
        String(docId),
        attachmentId == null ? null : String(attachmentId),
      );
    },
  };
  db.promises = {
    put: (document) => Promise.resolve().then(() => db.put(document)),
    get: (id) => Promise.resolve().then(() => db.get(id)),
    remove: (docOrId) => Promise.resolve().then(() => db.remove(docOrId)),
    post: (document) => Promise.resolve().then(() => db.post(document)),
    bulkDocs: (documents) => Promise.resolve().then(() => db.bulkDocs(documents)),
    info: () => Promise.resolve().then(() => db.info()),
    allDocs: (key) => Promise.resolve().then(() => db.allDocs(key)),
    postAttachment: async (id, attachment, type) => {
      let value = attachment;
      if (typeof Blob !== "undefined" && attachment instanceof Blob) {
        value = new Uint8Array(await attachment.arrayBuffer());
      }
      return saveAttachment(
        String(id),
        null,
        value,
        type || (attachment && attachment.type),
      );
    },
    getAttachment: (id, attachmentId) =>
      Promise.resolve().then(() => db.getAttachment(id, attachmentId)),
    getAttachmentType: (id, attachmentId) =>
      Promise.resolve().then(() => db.getAttachmentType(id, attachmentId)),
    putAttachment: (docId, attachmentId, attachment, type) =>
      Promise.resolve().then(() => db.putAttachment(docId, attachmentId, attachment, type)),
    removeAttachment: (docId, attachmentId) =>
      Promise.resolve().then(() => db.removeAttachment(docId, attachmentId)),
  };
  const dbStorage = {
    setItem(key, value) {
      const name = String(key);
      localStorageMap.set(name, clone(value));
      dirtyStorage.add(name);
      post({ method: "dbStoragePut", args: [name, value === undefined ? null : value] });
    },
    getItem(key) {
      const name = String(key);
      if (!localStorageMap.has(name)) return null;
      const value = localStorageMap.get(name);
      return value === undefined ? null : clone(value);
    },
    removeItem(key) {
      const name = String(key);
      localStorageMap.delete(name);
      dirtyStorage.add(name);
      post({ method: "dbStorageRemove", args: [name] });
    },
  };

  function optionalCoordinate(value) {
    if (value == null || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : NaN;
  }

  function mousePoint(x, y) {
    const px = optionalCoordinate(x);
    const py = optionalCoordinate(y);
    if ((x != null && Number.isNaN(px)) || (y != null && Number.isNaN(py))) return null;
    if ((px === null) !== (py === null)) return null;
    return { x: px, y: py };
  }

  const apis = {
    getAppName: () => "Mewtools",
    getAppVersion: () => APP_VERSION,
    getAppPath: () => runtime.appPath || "",
    getAppId: () => PLUGIN_ID,
    getPath(name) {
      const key = String(name == null ? "" : name).toLowerCase();
      if (key === "plugindata") {
        const dataDir = runtime.paths && runtime.paths.data ? runtime.paths.data : "";
        return dataDir ? `${dataDir}/plugin-data/${PLUGIN_ID}` : "";
      }
      if (key === "module") {
        return runtime.paths && runtime.paths.module ? String(runtime.paths.module) : "";
      }
      const value = runtime.paths ? runtime.paths[key] : null;
      return value == null ? "" : String(value);
    },
    isDev: IS_DEV,
    isDevelopment: () => IS_DEV,
    isMacOs: () => window.__MEW_OS__ === "macos",
    isMacOS: () => window.__MEW_OS__ === "macos",
    isWindows: () => window.__MEW_OS__ === "windows",
    isLinux: () => window.__MEW_OS__ === "linux",
    isDarkColors: () => currentDark,
    getSystemInfo() {
      return clone(runtime.systemInfo) || {};
    },
    getCurrentFolderPath() {
      post({ method: "refreshCurrentFolder", args: [] });
      return runtime.currentFolder || null;
    },
    onPluginEnter(callback) {
      enterCallback = typeof callback === "function" ? callback : null;
      if (enterCallback && pendingEnter != null) {
        const payload = pendingEnter;
        pendingEnter = null;
        queueMicrotask(() => enterCallback(payload));
      }
      return true;
    },
    onPluginReady(callback) {
      return apis.onPluginEnter(callback);
    },
    onPluginOut(callback) {
      outCallback = typeof callback === "function" ? callback : null;
      if (outCallback && pendingOut != null) {
        const payload = pendingOut;
        pendingOut = null;
        queueMicrotask(() => outCallback(payload));
      }
      return true;
    },
    onPluginDetach(callback) {
      return apis.onPluginOut(callback);
    },
    onThemeChange(callback) {
      themeCallback = typeof callback === "function" ? callback : null;
      return true;
    },
    setSubInput(callback, placeholder, isFocus) {
      subInputCallback = typeof callback === "function" ? callback : null;
      return rpc("setSubInput", [placeholder == null ? "" : String(placeholder), isFocus !== false]);
    },
    removeSubInput() {
      subInputCallback = null;
      return rpc("removeSubInput", []);
    },
    setSubInputValue: (text) => rpc("setSubInputValue", [String(text == null ? "" : text)]),
    subInputFocus: () => rpc("subInputFocus", []),
    subInputBlur: () => rpc("subInputBlur", []),
    subInputSelect: () => rpc("subInputSelect", []),
    hideMainWindow: () => rpc("hideMainWindow", []),
    showMainWindow: () => rpc("showMainWindow", []),
    setExpendHeight: (height) => rpc("setExpendHeight", [height]),
    outPlugin: (isKill) => rpc("outPlugin", [isKill === true]),
    hidePlugin: () => rpc("outPlugin", [false]),
    getPathForFile(file) {
      if (!file) return "";
      if (typeof file === "string") return file;
      if (typeof file.path === "string" && file.path) return file.path;
      if (typeof file.webkitRelativePath === "string" && file.webkitRelativePath) {
        return file.webkitRelativePath;
      }
      return "";
    },
    db,
    dbStorage,
    copyText(text) {
      post({ method: "copyText", args: [String(text == null ? "" : text)] });
      return true;
    },
    copyImage(source) {
      post({ method: "copyImage", args: [String(source == null ? "" : source)] });
      return true;
    },
    copyFile(path) {
      const list = Array.isArray(path) ? path.map(String) : [String(path)];
      post({ method: "copyFiles", args: [list] });
      return true;
    },
    copyFiles(paths) {
      const list = Array.isArray(paths) ? paths.map(String) : [String(paths)];
      post({ method: "copyFiles", args: [list] });
      return true;
    },
    getCopyedFiles() {
      post({ method: "refreshClipboardFiles", args: [] });
      return clone(clipboardFiles) || [];
    },
    getCopyedImage: () => rpc("getCopyedImage", []),
    simulateKeyboardTap: (key, ...modifiers) => rpc("simulateKeyboardTap", [[key, ...modifiers].join("+")]),
    simulateMouseMove(x, y) {
      const px = Number(x);
      const py = Number(y);
      if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
      post({ method: "simulateMouseMove", args: [px, py] });
      return true;
    },
    simulateMouseClick(x, y) {
      const point = mousePoint(x, y);
      if (!point) return false;
      post({ method: "simulateMouseClick", args: [point.x, point.y] });
      return true;
    },
    simulateMouseDoubleClick(x, y) {
      const point = mousePoint(x, y);
      if (!point) return false;
      post({ method: "simulateMouseDoubleClick", args: [point.x, point.y] });
      return true;
    },
    simulateMouseRightClick(x, y) {
      const point = mousePoint(x, y);
      if (!point) return false;
      post({ method: "simulateMouseRightClick", args: [point.x, point.y] });
      return true;
    },
    simulateMouseScroll(deltaX, deltaY) {
      const dx = Number(deltaX) || 0;
      const dy = Number(deltaY) || 0;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
      post({ method: "simulateMouseScroll", args: [dx, dy] });
      return true;
    },
    pasteText: (text) => rpc("pasteText", [text]),
    shellOpenExternal: (url) => rpc("shellOpenExternal", [String(url)]),
    shellOpenPath: (path) => rpc("shellOpenPath", [String(path)]),
    shellOpenWithDefaultApp: (path) => rpc("shellOpenPath", [String(path)]),
    shellShowItemInFolder: (path) => rpc("shellShowItemInFolder", [String(path)]),
    shellTrashItem: (path) => rpc("shellTrashItem", [String(path)]),
    shellBeep() {
      post({ method: "shellBeep", args: [] });
      return true;
    },
    selectFile: (options) =>
      rpc("selectFile", [options || {}]).then((result) => (result == null ? undefined : result)),
    selectFiles: (options) =>
      rpc("selectFile", [Object.assign({}, options || {}, { multiple: true })]).then((result) =>
        Array.isArray(result) ? result : result == null ? [] : [result],
      ),
    selectDirectory: (options) =>
      rpc("selectDirectory", [options || {}]).then((result) => (result == null ? undefined : result)),
    selectFolder: (options) =>
      rpc("selectDirectory", [options || {}]).then((result) => (result == null ? undefined : result)),
    pickFiles: (options) =>
      rpc("showOpenDialog", [options || {}]).then((result) => result || []),
    screenColorPick(callback) {
      return rpc("screenColorPick", []).then((result) => {
        if (typeof callback === "function" && result) callback(result);
        return result;
      });
    },
    getFileIcon: (path) => rpc("getFileIcon", [String(path)]),
    showNotification: (body, options) => rpc("showNotification", [String(body == null ? "" : body), options && options.title ? String(options.title) : ""]),
    preload: new Proxy({}, {
      get: (_, method) => (...args) => rpc("preloadCall", [String(method), args]),
    }),
  };
  apis.version = APP_VERSION;
  apis.notify = apis.showNotification;
  window.__mewtoolsInstallSystem({
    apis,
    runtime,
    clone,
    rpc,
    post,
    PLUGIN_BASE,
    WINDOW_ID,
    WEB_CONTENTS_ID,
    getDark: () => currentDark,
    base64Url,
    setHostHandler: (handler) => {
      extraHostHandler = handler;
    },
  });
  delete window.__mewtoolsInstallSystem;
  const hostTargets = new Map([
    ["ztools", apis],
    ["utools", apis],
    ["mewtools", apis],
  ]);
  const preloadGlobals = new Map();
  window.mewtools = new Proxy(apis, {
    get: (target, key) => Reflect.get(target, key),
    set: (target, key, value) => Reflect.set(target, key, value),
  });
  Object.defineProperty(window, "utools", {
    get: () => hostTargets.get("utools"),
    set(value) { hostTargets.set("utools", value); },
    configurable: true,
  });
  Object.defineProperty(window, "ztools", {
    get: () => hostTargets.get("ztools"),
    set(value) { hostTargets.set("ztools", value); },
    configurable: true,
  });
  const preloadProxy = new Proxy({}, {
    has: (_, pathname) => preloadGlobals.has(String(pathname)),
    ownKeys: () => [...preloadGlobals.keys()],
    getOwnPropertyDescriptor: (_, pathname) =>
      preloadGlobals.has(String(pathname))
        ? { configurable: true, enumerable: true, value: preloadGlobals.get(String(pathname)) }
        : undefined,
    get: (_, pathname) => preloadGlobals.get(String(pathname)),
    set: (_, pathname, value) => {
      preloadGlobals.set(String(pathname), value);
      return true;
    },
  });
  window.__installPreloadGlobals = function installPreloadGlobals(globals) {
    const extensions = globals && globals.__ztoolsExtensions;
    if (extensions && typeof extensions === "object") {
      for (const [key, descriptor] of Object.entries(extensions)) {
        const proxy = createGlobalProxy(`ztools.${key}`, descriptor);
        for (const name of hostTargets.keys()) {
          const target = hostTargets.get(name);
          if (target && typeof target === "object") target[key] = proxy;
        }
      }
    }
    for (const [pathname, descriptor] of Object.entries(globals || {})) {
      if (pathname === "__ztoolsExtensions") continue;
      const value = createGlobalProxy(pathname, descriptor);
      preloadGlobals.set(pathname, value);
      if (pathname in window && !Object.getOwnPropertyDescriptor(window, pathname)?.configurable) continue;
      try {
        Object.defineProperty(window, pathname, {
          get: () => preloadGlobals.get(pathname),
          set(next) { preloadGlobals.set(pathname, next); },
          configurable: true,
        });
      } catch {
        // A browser-owned read-only global cannot be replaced by preload.
      }
    }
  };
  window.__preloadGlobals = preloadProxy;
  function handleSidecarEvent(event) {
    if (!event || event.pluginId !== PLUGIN_ID) return;
    if (event.kind === "callback") {
      const callback = sidecarCallbacks.get(event.id);
      if (callback) callback(...(event.args || []));
    }
  }
  async function handlePreloadHostCall(request) {
    if (!request || typeof request.method !== "string") return;
    const args = Array.isArray(request.args) ? request.args : [];
    try {
      const result = await dispatchHostMethod(request.method, args);
      post({
        method: "__sidecarHostReply",
        args: [{ pluginId: PLUGIN_ID, requestId: request.id, result: result === undefined ? null : result }],
      });
    } catch (error) {
      post({
        method: "__sidecarHostReply",
        args: [{
          pluginId: PLUGIN_ID,
          requestId: request.id,
          error: error && error.message ? error.message : String(error),
        }],
      });
    }
  }
  async function dispatchHostMethod(method, args) {
    switch (method) {
      case "dbStorageGet": return apis.dbStorage.getItem(args[0]);
      case "dbStoragePut": return apis.dbStorage.setItem(args[0], args[1]);
      case "dbStorageRemove": return apis.dbStorage.removeItem(args[0]);
      case "copyText": return apis.copyText(args[0]);
      case "copyImage": return apis.copyImage(args[0]);
      case "copyFiles": return apis.copyFiles(args[0]);
      case "getCopyedFiles": return apis.getCopyedFiles();
      case "screenCapture": return apis.screenCapture();
      case "ipcSendTo":
        post({ method: "ipcSendTo", args: [args[0], args[1], args[2] || []] });
        return true;
      case "sendToParent":
        post({ method: "sendToParent", args: [args[0], args[1] || []] });
        return true;
      case "dbCryptoStoragePut":
        return apis.dbCryptoStorage.setItem(args[0], args[1]);
      case "dbCryptoStorageGet":
        return apis.dbCryptoStorage.getItem(args[0]);
      case "dbCryptoStorageRemove":
        return apis.dbCryptoStorage.removeItem(args[0]);
      default: {
        const fn = apis[method];
        if (typeof fn !== "function") throw new Error(`unsupported preload host method: ${method}`);
        return fn.apply(apis, args);
      }
    }
  }
  function encodeValue(value, seen = new WeakSet()) {
    if (typeof value === "function") {
      const id = ++sidecarCallbackId;
      sidecarCallbacks.set(id, value);
      return { __callback: id };
    }
    if (!value || typeof value !== "object") return value;
    if (seen.has(value)) return null;
    seen.add(value);
    try {
      if (Array.isArray(value)) return value.map((item) => encodeValue(item, seen));
      const output = {};
      for (const [key, item] of Object.entries(value)) output[key] = encodeValue(item, seen);
      return output;
    } finally {
      seen.delete(value);
    }
  }
  function deserializeValue(value) {
    if (!value || typeof value !== "object") return value;
    if (typeof value.__mewtoolsFunctionRef === "string") {
      const ref = value.__mewtoolsFunctionRef;
      return (...args) => rpc("__invokeFunctionRef", [ref, args.map((arg) => encodeValue(arg))]).then(deserializeValue);
    }
    if (Array.isArray(value)) return value.map(deserializeValue);
    const output = {};
    for (const [key, item] of Object.entries(value)) output[key] = deserializeValue(item);
    return output;
  }
  function base64Url(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function nodePlatform() {
    if (window.__MEW_OS__ === "windows") return "win32";
    if (window.__MEW_OS__ === "macos") return "darwin";
    return "linux";
  }
  function invokeGlobalSync(pathname, encodedArgs) {
    const encoded = JSON.stringify({ path: pathname, args: encodedArgs });
    if (encoded.length > 48000) return rpc("__globalCall", [pathname, encodedArgs]);
    if (location.protocol !== "http:" && location.protocol !== "https:") {
      return rpc("__globalCall", [pathname, encodedArgs]);
    }
    const xhr = new XMLHttpRequest();
    try {
      const url = `${location.origin}${PLUGIN_BASE}__mewtools__/preload-call?data=${base64Url(encoded)}`;
      xhr.open("GET", url, false);
      xhr.send(null);
    } catch {
      return rpc("__globalCall", [pathname, encodedArgs]);
    }
    let response;
    try {
      response = JSON.parse(xhr.responseText);
    } catch {
      return rpc("__globalCall", [pathname, encodedArgs]);
    }
    if (response && response.error) throw new Error(String(response.error));
    const value = response ? response.result : null;
    if (value && typeof value === "object" && typeof value.__mewtoolsAsyncToken === "string") {
      return rpc("__globalAwait", [value.__mewtoolsAsyncToken]).then(deserializeValue);
    }
    return deserializeValue(value);
  }
  function invokeGlobal(pathname, args) {
    const encodedArgs = args.map((arg) => encodeValue(arg));
    try {
      return invokeGlobalSync(pathname, encodedArgs);
    } catch (error) {
      if (error instanceof Error) return Promise.reject(error);
      return rpc("__globalCall", [pathname, encodedArgs]);
    }
  }
  function createGlobalProxy(pathname, descriptor) {
    if (typeof descriptor === "function") return (...args) => invokeGlobal(pathname, args);
    if (!descriptor || typeof descriptor !== "object") return descriptor;
    if (descriptor.__mewtoolsFunction === true) return (...args) => invokeGlobal(pathname, args);
    return new Proxy(descriptor, {
      get: (target, key) => {
        if (typeof key !== "string") return Reflect.get(target, key);
        if (pathname === "nativeOcr" && key === "getPlatform") return () => nodePlatform();
        const childPath = `${pathname}.${String(key)}`;
        if (key in target) return createGlobalProxy(childPath, Reflect.get(target, key));
        return Reflect.get(target, key);
      },
      set: (target, key, child) => {
        Reflect.set(target, key, child);
        preloadGlobals.set(pathname, target);
        return true;
      },
    });
  }
  installPreloadGlobals = window.__installPreloadGlobals;
  installPreloadGlobals(PRELOAD_GLOBALS);
  startHostEventLoop();

  function startHostEventLoop() {
    if (location.protocol !== "http:" && location.protocol !== "https:") return;
    let since = 0;
    void (async () => {
      while (true) {
        try {
          const response = await fetch(
            `${location.origin}${PLUGIN_BASE}__mewtools__/events?since=${since}&window=${encodeURIComponent(WINDOW_ID)}`,
            { cache: "no-store" },
          );
          if (!response.ok) throw new Error("host event request failed");
          const events = await response.json();
          if (Array.isArray(events)) {
            for (const item of events) {
              if (!item || typeof item.data !== "string") continue;
              if (Number(item.seq) > since) since = Number(item.seq);
              try { deliver(JSON.parse(item.data)); } catch (_) {}
            }
          }
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }
    })();
  }
})();
