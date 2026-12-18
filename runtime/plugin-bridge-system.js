(function () {
  "use strict";

  function boundsOf(display) {
    const bounds = display && display.bounds;
    if (!bounds) return null;
    if (typeof bounds.x === "number" && typeof bounds.width === "number") {
      return {
        x: Number(bounds.x) || 0,
        y: Number(bounds.y) || 0,
        width: Number(bounds.width) || 0,
        height: Number(bounds.height) || 0,
      };
    }
    if (bounds.origin && bounds.size) {
      return {
        x: Number(bounds.origin.x) || 0,
        y: Number(bounds.origin.y) || 0,
        width: Number(bounds.size.width) || 0,
        height: Number(bounds.size.height) || 0,
      };
    }
    return null;
  }

  function centerOf(display) {
    const bounds = boundsOf(display);
    if (!bounds) return null;
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  }

  function intersectionArea(left, right) {
    const x = Math.max(left.x, right.x);
    const y = Math.max(left.y, right.y);
    const rightEdge = Math.min(left.x + left.width, right.x + right.width);
    const bottomEdge = Math.min(left.y + left.height, right.y + right.height);
    if (rightEdge <= x || bottomEdge <= y) return 0;
    return (rightEdge - x) * (bottomEdge - y);
  }

  window.__mewtoolsInstallSystem = function installSystem(ctx) {
    const {
      apis,
      runtime,
      clone,
      rpc,
      post,
      PLUGIN_BASE,
      WINDOW_ID,
      WEB_CONTENTS_ID,
      getDark,
      base64Url,
      setHostHandler,
    } = ctx;

    function invokeHostSync(method, args) {
      if (location.protocol !== "http:" && location.protocol !== "https:") {
        throw new Error("synchronous host call requires loopback origin");
      }
      const encoded = base64Url(JSON.stringify({ method, args: args || [] }));
      const xhr = new XMLHttpRequest();
      xhr.open(
        "GET",
        `${location.origin}${PLUGIN_BASE}__mewtools__/host-call?data=${encoded}`,
        false,
      );
      xhr.send(null);
      let response;
      try {
        response = JSON.parse(xhr.responseText);
      } catch (_) {
        throw new Error("invalid host call response");
      }
      if (response && response.error) throw new Error(String(response.error));
      return response ? response.result : null;
    }

    function displayList() {
      return Array.isArray(runtime.displays)
        ? runtime.displays.filter((display) => display && typeof display === "object")
        : [];
    }

    function nearestDisplay(point) {
      const x = Number(point && point.x) || 0;
      const y = Number(point && point.y) || 0;
      let best = null;
      let bestDistance = Infinity;
      for (const display of displayList()) {
        const bounds = boundsOf(display);
        if (!bounds) continue;
        if (
          x >= bounds.x &&
          x <= bounds.x + bounds.width &&
          y >= bounds.y &&
          y <= bounds.y + bounds.height
        ) {
          return display;
        }
        const center = centerOf(display);
        if (!center) continue;
        const dx = x - center.x;
        const dy = y - center.y;
        const distance = dx * dx + dy * dy;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = display;
        }
      }
      return best;
    }

    function convertPoint(point, toDip) {
      const x = Number(point && point.x);
      const y = Number(point && point.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
      if (window.__MEW_OS__ === "macos") return { x, y };
      const display = nearestDisplay({ x, y });
      const scale = Number(display && display.scaleFactor) || 1;
      if (!Number.isFinite(scale) || scale <= 0 || scale === 1) return { x, y };
      return toDip
        ? { x: Math.round(x / scale), y: Math.round(y / scale) }
        : { x: Math.round(x * scale), y: Math.round(y * scale) };
    }

    function convertRect(rect, toDip) {
      const x = Number(rect && rect.x) || 0;
      const y = Number(rect && rect.y) || 0;
      const width = Number(rect && rect.width) || 0;
      const height = Number(rect && rect.height) || 0;
      if (window.__MEW_OS__ === "macos") return { x, y, width, height };
      const display = nearestDisplay({ x, y });
      const scale = Number(display && display.scaleFactor) || 1;
      if (!Number.isFinite(scale) || scale <= 0 || scale === 1) {
        return { x, y, width, height };
      }
      if (toDip) {
        return {
          x: Math.round(x / scale),
          y: Math.round(y / scale),
          width: Math.round(width / scale),
          height: Math.round(height / scale),
        };
      }
      return {
        x: Math.round(x * scale),
        y: Math.round(y * scale),
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      };
    }

    apis.getAllDisplays = () => clone(displayList()) || [];
    apis.getPrimaryDisplay = () => {
      const displays = displayList();
      const primary = displays.find((display) => display.primary) || displays[0];
      return primary ? clone(primary) : null;
    };
    apis.getDisplayNearestPoint = (point) => {
      const display = nearestDisplay(point);
      return display ? clone(display) : null;
    };
    apis.getDisplayMatching = (rect) => {
      const x = Number(rect && rect.x) || 0;
      const y = Number(rect && rect.y) || 0;
      const width = Number(rect && rect.width) || 0;
      const height = Number(rect && rect.height) || 0;
      const target = { x, y, width, height };
      let best = null;
      let bestArea = 0;
      for (const display of displayList()) {
        const bounds = boundsOf(display);
        if (!bounds) continue;
        const area = intersectionArea(target, bounds);
        if (area > bestArea) {
          bestArea = area;
          best = display;
        }
      }
      if (best) return clone(best);
      const fallback = nearestDisplay({ x: x + width / 2, y: y + height / 2 });
      return fallback ? clone(fallback) : null;
    };
    apis.dipToScreenPoint = (point) => convertPoint(point, false);
    apis.screenToDipPoint = (point) => convertPoint(point, true);
    apis.dipToScreenRect = (rect) => convertRect(rect, false);
    apis.screenToDipRect = (rect) => convertRect(rect, true);

    apis.getCursorScreenPoint = () => {
      try {
        const point = invokeHostSync("getCursorScreenPoint", []);
        if (point && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y))) {
          runtime.cursor = { x: Number(point.x), y: Number(point.y) };
          return clone(runtime.cursor);
        }
      } catch (_) {
        // Fall back to the snapshot embedded when the page was created.
      }
      return clone(runtime.cursor) || { x: 0, y: 0 };
    };

    apis.showOpenDialog = (options) => {
      try {
        const result = invokeHostSync("showOpenDialog", [options || {}]);
        return Array.isArray(result) ? result : [];
      } catch (_) {
        return rpc("showOpenDialog", [options || {}]).then((result) =>
          Array.isArray(result) ? result : [],
        );
      }
    };
    apis.showSaveDialog = (options) => {
      try {
        const result = invokeHostSync("showSaveDialog", [options || {}]);
        return result == null ? undefined : result;
      } catch (_) {
        return rpc("showSaveDialog", [options || {}]).then((result) =>
          result == null ? undefined : result,
        );
      }
    };

    apis.screenCapture = (callback) =>
      rpc("screenCapture", []).then((result) => {
        const image =
          typeof result === "string" ? result : (result && (result.url || result.image)) || "";
        if (typeof callback === "function") callback(image, result && result.bounds);
        return image;
      });

    apis.getFileIcon = (path) => {
      try {
        const result = invokeHostSync("getFileIcon", [String(path == null ? "" : path)]);
        return result || "";
      } catch (_) {
        return rpc("getFileIcon", [String(path == null ? "" : path)]).then((result) => result || "");
      }
    };

    apis.getNativeId = () => String(runtime.nativeId || "");
    apis.getWindowType = () => String(runtime.windowType || "main");
    apis.getWebContentsId = () => Number(runtime.webContentsId || WEB_CONTENTS_ID || 1);
    apis.sendToParent = (channel, ...args) => {
      post({ method: "sendToParent", args: [String(channel), args] });
    };
    apis.getThemeInfo = () => {
      const dark = !!getDark();
      return {
        isDark: dark,
        primaryColor: dark ? "#34d399" : "#059669",
        customColor: null,
        windowMaterial: "none",
      };
    };
    apis.getUser = () => null;
    apis.isPurchasedUser = () => false;
    apis.fetchUserServerTemporaryToken = () => Promise.reject(new Error("Mewtools 未登录"));
    apis.getUserTempToken = () => Promise.reject(new Error("Mewtools 未登录"));

    apis.readCurrentFolderPath = () => rpc("readCurrentFolderPath", []);
    apis.readCurrentBrowserUrl = () => rpc("readCurrentBrowserUrl", []);

    apis.hideMainWindowPasteText = (text) => {
      post({ method: "hideMainWindowPasteText", args: [String(text == null ? "" : text)] });
      return true;
    };
    apis.hideMainWindowPasteImage = (image) => {
      post({ method: "hideMainWindowPasteImage", args: [String(image == null ? "" : image)] });
      return true;
    };
    apis.hideMainWindowPasteFile = (file) => {
      const paths = Array.isArray(file) ? file.map(String) : [String(file == null ? "" : file)];
      post({ method: "hideMainWindowPasteFile", args: [paths] });
      return true;
    };
    apis.hideMainWindowTypeString = (text) => {
      post({ method: "hideMainWindowTypeString", args: [String(text == null ? "" : text)] });
      return true;
    };

    const browserWindows = new Map();
    const browserWindowReadyCallbacks = new Map();
    let browserWindowSequence = 0;
    let windowSeed = 0;
    for (let index = 0; index < WINDOW_ID.length; index += 1) {
      windowSeed = (windowSeed * 31 + WINDOW_ID.charCodeAt(index)) >>> 0;
    }

    function windowNumber(value, fallback) {
      const number = Number(value);
      return Number.isFinite(number) ? number : fallback;
    }

    function browserWindowState(options) {
      return {
        destroyed: false,
        visible: options.show !== false,
        focused: false,
        maximized: false,
        minimized: false,
        fullscreen: false,
        alwaysOnTop: options.alwaysOnTop === true,
        resizable: options.resizable !== false,
        movable: options.movable !== false,
        minimizable: options.minimizable !== false,
        maximizable: options.maximizable !== false,
        closable: options.closable !== false,
        focusable: options.focusable !== false,
        hasShadow: options.hasShadow !== false,
        enabled: true,
        kiosk: false,
        opacity: windowNumber(options.opacity, 1),
        backgroundColor: typeof options.backgroundColor === "string" ? options.backgroundColor : "",
        title: options.title == null ? "" : String(options.title),
        bounds: {
          x: windowNumber(options.x ?? (options.bounds && options.bounds.x), 0),
          y: windowNumber(options.y ?? (options.bounds && options.bounds.y), 0),
          width: Math.max(200, windowNumber(options.width ?? (options.bounds && options.bounds.width), 800)),
          height: Math.max(120, windowNumber(options.height ?? (options.bounds && options.bounds.height), 600)),
        },
        minimumSize: null,
        maximumSize: null,
      };
    }

    function buildBrowserWindow(windowId, webContentsId, state) {
      const listeners = new Map();
      const postCall = (method, args) =>
        post({ method: "browserWindowCall", args: [windowId, method, args || []] });
      const emit = (event, payload) => {
        const handlers = listeners.get(event);
        if (!handlers) return;
        for (const listener of [...handlers]) {
          try {
            listener(payload);
          } catch (_) {
            // Plugin listeners must not break the bridge.
          }
        }
      };
      const updateBounds = (bounds) => {
        if (!bounds || typeof bounds !== "object") return;
        for (const key of ["x", "y", "width", "height"]) {
          if (bounds[key] != null && Number.isFinite(Number(bounds[key]))) {
            state.bounds[key] = Number(bounds[key]);
          }
        }
        postCall("setBounds", [clone(state.bounds)]);
      };
      const updateSize = (width, height) => {
        if (Number.isFinite(Number(width))) state.bounds.width = Math.max(1, Number(width));
        if (Number.isFinite(Number(height))) state.bounds.height = Math.max(1, Number(height));
        postCall("setBounds", [clone(state.bounds)]);
      };
      const updatePosition = (x, y) => {
        if (Number.isFinite(Number(x))) state.bounds.x = Number(x);
        if (Number.isFinite(Number(y))) state.bounds.y = Number(y);
        postCall("setBounds", [clone(state.bounds)]);
      };
      const markClosed = () => {
        if (state.destroyed) return;
        state.destroyed = true;
        emit("closed", {});
      };

      const handle = {
        id: webContentsId,
        get windowId() {
          return windowId;
        },
        isDestroyed: () => state.destroyed,
        destroy: () => {
          if (state.destroyed) return;
          state.destroyed = true;
          postCall("close", []);
          emit("closed", {});
        },
        close: () => {
          if (state.destroyed) return;
          state.destroyed = true;
          postCall("close", []);
          emit("closed", {});
        },
        focus: () => {
          state.focused = true;
          postCall("focus", []);
        },
        blur: () => {
          state.focused = false;
          postCall("blur", []);
        },
        isFocused: () => state.focused,
        show: () => {
          state.visible = true;
          postCall("show", []);
        },
        showInactive: () => {
          state.visible = true;
          postCall("showInactive", []);
        },
        hide: () => {
          state.visible = false;
          postCall("hide", []);
        },
        isVisible: () => state.visible,
        maximize: () => {
          state.maximized = true;
          state.minimized = false;
          postCall("maximize", []);
        },
        unmaximize: () => {
          state.maximized = false;
          postCall("unmaximize", []);
        },
        isMaximized: () => state.maximized,
        minimize: () => {
          state.minimized = true;
          postCall("minimize", []);
        },
        restore: () => {
          state.minimized = false;
          postCall("restore", []);
        },
        isMinimized: () => state.minimized,
        setFullScreen: (flag) => {
          state.fullscreen = !!flag;
          postCall("setFullScreen", [!!flag]);
        },
        isFullScreen: () => state.fullscreen,
        setSimpleFullScreen: (flag) => {
          state.fullscreen = !!flag;
          postCall("setFullScreen", [!!flag]);
        },
        isSimpleFullScreen: () => state.fullscreen,
        isNormal: () => !state.maximized && !state.minimized && !state.fullscreen,
        setBounds: (bounds) => updateBounds(bounds),
        getBounds: () => clone(state.bounds),
        getNormalBounds: () => clone(state.bounds),
        getContentBounds: () => clone(state.bounds),
        setContentBounds: (bounds) => updateBounds(bounds),
        setSize: (width, height) => updateSize(width, height),
        getSize: () => [state.bounds.width, state.bounds.height],
        setContentSize: (width, height) => updateSize(width, height),
        getContentSize: () => [state.bounds.width, state.bounds.height],
        setPosition: (x, y) => updatePosition(x, y),
        getPosition: () => [state.bounds.x, state.bounds.y],
        setMinimumSize: (width, height) => {
          state.minimumSize = [windowNumber(width, 0), windowNumber(height, 0)];
          postCall("setMinimumSize", state.minimumSize);
        },
        getMinimumSize: () => clone(state.minimumSize) || [0, 0],
        setMaximumSize: (width, height) => {
          state.maximumSize = [windowNumber(width, 0), windowNumber(height, 0)];
          postCall("setMaximumSize", state.maximumSize);
        },
        getMaximumSize: () => clone(state.maximumSize) || [0, 0],
        setTitle: (title) => {
          state.title = title == null ? "" : String(title);
          postCall("setTitle", [state.title]);
        },
        getTitle: () => state.title,
        setAlwaysOnTop: (flag) => {
          state.alwaysOnTop = !!flag;
          postCall("setAlwaysOnTop", [!!flag]);
        },
        isAlwaysOnTop: () => state.alwaysOnTop,
        setResizable: (flag) => {
          state.resizable = !!flag;
          postCall("setResizable", [!!flag]);
        },
        isResizable: () => state.resizable,
        setMovable: (flag) => {
          state.movable = !!flag;
          postCall("setMovable", [!!flag]);
        },
        isMovable: () => state.movable,
        setMinimizable: (flag) => {
          state.minimizable = !!flag;
          postCall("setMinimizable", [!!flag]);
        },
        isMinimizable: () => state.minimizable,
        setMaximizable: (flag) => {
          state.maximizable = !!flag;
          postCall("setMaximizable", [!!flag]);
        },
        isMaximizable: () => state.maximizable,
        setClosable: (flag) => {
          state.closable = !!flag;
          postCall("setClosable", [!!flag]);
        },
        isClosable: () => state.closable,
        setFocusable: (flag) => {
          state.focusable = !!flag;
          postCall("setFocusable", [!!flag]);
        },
        setSkipTaskbar: (flag) => postCall("setSkipTaskbar", [!!flag]),
        setHasShadow: (flag) => {
          state.hasShadow = !!flag;
          postCall("setHasShadow", [!!flag]);
        },
        hasShadow: () => state.hasShadow,
        setOpacity: (value) => {
          state.opacity = windowNumber(value, state.opacity);
          postCall("setOpacity", [state.opacity]);
        },
        getOpacity: () => state.opacity,
        setEnabled: (flag) => {
          state.enabled = !!flag;
          postCall("setEnabled", [!!flag]);
        },
        isEnabled: () => state.enabled,
        center: () => postCall("center", []),
        moveTop: () => postCall("focus", []),
        moveAbove: () => postCall("focus", []),
        flashFrame: () => {},
        setKiosk: (flag) => {
          state.kiosk = !!flag;
        },
        isKiosk: () => state.kiosk,
        isTabletMode: () => false,
        setFullScreenable: () => {},
        isFullScreenable: () => true,
        setAspectRatio: () => {},
        setBackgroundColor: (color) => {
          state.backgroundColor = String(color || "");
        },
        getBackgroundColor: () => state.backgroundColor,
        setVibrancy: () => {},
        setTrafficLightPosition: () => {},
        getTrafficLightPosition: () => ({ x: 0, y: 0 }),
        setRepresentedFilename: () => {},
        getRepresentedFilename: () => "",
        setDocumentEdited: () => {},
        isDocumentEdited: () => false,
        setWindowButtonVisibility: () => {},
        setVisibleOnAllWorkspaces: () => {},
        isVisibleOnAllWorkspaces: () => false,
        setIgnoreMouseEvents: () => {},
        setContentProtection: () => {},
        setAutoHideCursor: () => {},
        setIcon: () => {},
        previewFile: () => {},
        closeFilePreview: () => {},
        setProgressBar: () => {},
        setShape: () => {},
        setSheetOffset: () => {},
        showDefinitionForSelection: () => {},
        getNativeWindowHandle: () => webContentsId,
        capturePage: () => Promise.resolve(null),
        on: (event, listener) => {
          if (typeof listener !== "function") return handle;
          const key = String(event);
          if (!listeners.has(key)) listeners.set(key, new Set());
          listeners.get(key).add(listener);
          return handle;
        },
        once: (event, listener) => {
          if (typeof listener !== "function") return handle;
          const wrapper = (...args) => {
            handle.off(event, wrapper);
            listener(...args);
          };
          return handle.on(event, wrapper);
        },
        off: (event, listener) => {
          const key = String(event);
          const handlers = listeners.get(key);
          if (handlers) {
            handlers.delete(listener);
            if (handlers.size === 0) listeners.delete(key);
          }
          return handle;
        },
        removeListener: (event, listener) => handle.off(event, listener),
        webContents: {
          id: webContentsId,
          send: (channel, ...args) =>
            post({
              method: "browserWindowWebContentsSend",
              args: [windowId, String(channel), args],
            }),
          isDestroyed: () => state.destroyed,
          isFocused: () => state.focused,
          focus: () => handle.focus(),
          openDevTools: () => {},
          closeDevTools: () => {},
          toggleDevTools: () => {},
          reload: () => {},
          isLoading: () => false,
        },
      };

      browserWindows.set(windowId, { state, emit, markClosed });
      return handle;
    }

    apis.createBrowserWindow = (url, options, callback) => {
      const rawUrl = String(url == null ? "" : url).trim();
      if (!rawUrl) {
        throw new Error("createBrowserWindow: url 必须是非空字符串");
      }
      if (/^[a-z][a-z0-9+.-]*:/i.test(rawUrl)) {
        throw new Error("createBrowserWindow: 仅支持插件内本地页面");
      }
      const normalizedOptions =
        options && typeof options === "object" ? clone(options) : {};
      const windowId = `browser-${Date.now().toString(36)}-${++browserWindowSequence}`;
      const webContentsId = 1000 + (windowSeed % 100000) * 100 + browserWindowSequence;
      const state = browserWindowState(normalizedOptions);
      const handle = buildBrowserWindow(windowId, webContentsId, state);
      if (typeof callback === "function") {
        browserWindowReadyCallbacks.set(windowId, callback);
      }
      post({
        method: "createBrowserWindow",
        args: [
          {
            windowId,
            webContentsId,
            url: rawUrl,
            options: normalizedOptions,
          },
        ],
      });
      return handle;
    };

    setHostHandler((message) => {
      if (message.method === "__browserWindowReady") {
        const payload = message.payload || {};
        const record = browserWindows.get(String(payload.windowId || ""));
        if (record) {
          record.state.visible = true;
          record.emit("ready-to-show", {});
        }
        const callback = browserWindowReadyCallbacks.get(String(payload.windowId || ""));
        if (callback) {
          browserWindowReadyCallbacks.delete(String(payload.windowId || ""));
          queueMicrotask(() => {
            try {
              callback();
            } catch (_) {
              // Plugin callbacks are best-effort.
            }
          });
        }
        return;
      }
      if (message.method === "__browserWindowClosed") {
        const payload = message.payload || {};
        const record = browserWindows.get(String(payload.windowId || ""));
        if (record) {
          record.markClosed();
          browserWindows.delete(String(payload.windowId || ""));
        }
        return;
      }
      if (message.method === "__browserWindowState") {
        const payload = message.payload || {};
        const record = browserWindows.get(String(payload.windowId || ""));
        if (record && payload.state && typeof payload.state === "object") {
          Object.assign(record.state, payload.state);
        }
        return;
      }
      if (message.method === "__browserWindowError") {
        const payload = message.payload || {};
        const windowId = String(payload.windowId || "");
        browserWindowReadyCallbacks.delete(windowId);
        console.error("createBrowserWindow failed:", payload.error || "unknown error");
        return;
      }
      if (message.method === "__ipcMessage") {
        const payload = message.payload || {};
        const detail = {
          channel: String(payload.channel || ""),
          args: Array.isArray(payload.args) ? payload.args : [],
          senderId: windowNumber(payload.senderId, 0),
        };
        try {
          window.dispatchEvent(new CustomEvent("mewtools-ipc-message", { detail }));
        } catch (_) {
          // CustomEvent is optional in minimal webviews.
        }
        void rpc("preloadHostEvent", ["ipcMessage", detail]).catch(() => {});
      }
    });

    function currentFeatures() {
      return Array.isArray(runtime.features) ? runtime.features : [];
    }

    apis.getFeatures = (codes) => {
      const list = currentFeatures();
      const filtered = Array.isArray(codes)
        ? list.filter((feature) => feature && codes.includes(feature.code))
        : list;
      return clone(filtered) || [];
    };
    apis.setFeature = (feature) => {
      if (
        !feature ||
        typeof feature !== "object" ||
        typeof feature.code !== "string" ||
        !feature.code.trim() ||
        !Array.isArray(feature.cmds)
      ) {
        return { success: false, error: "Invalid feature structure" };
      }
      const normalized = clone(feature);
      normalized.code = String(normalized.code).trim();
      let response;
      try {
        response = invokeHostSync("setFeature", [normalized]);
      } catch (_) {
        post({ method: "setFeature", args: [normalized] });
        response = { success: true };
      }
      if (!response || response.success === false) {
        return response || { success: false, error: "setFeature failed" };
      }
      const list = currentFeatures().filter((item) => item.code !== normalized.code);
      list.push(normalized);
      runtime.features = list;
      return response;
    };
    apis.removeFeature = (code) => {
      const key = String(code == null ? "" : code);
      let removed = false;
      try {
        removed = invokeHostSync("removeFeature", [key]) === true;
      } catch (_) {
        post({ method: "removeFeature", args: [key] });
        removed = currentFeatures().some((item) => item.code === key);
      }
      if (removed) {
        runtime.features = currentFeatures().filter((item) => item.code !== key);
      }
      return removed;
    };
    apis.redirect = (label, payload) => {
      post({ method: "redirect", args: [label, payload] });
      return true;
    };
  };
})();
