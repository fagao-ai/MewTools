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
    const { apis, runtime, clone, rpc, post, PLUGIN_BASE, getDark, base64Url } = ctx;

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
