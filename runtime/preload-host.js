// Sidecar loader: loads a plugin's preload script and answers JSON-RPC over stdin.
const path = require("path");
const readline = require("readline");
const util = require("util");

const RPC_PREFIX = "__MEWTOOLS_RPC__";
const pluginDir = process.argv[2];
const preloadArg = process.argv[3] || "preload.js";
const preloadPath = path.isAbsolute(preloadArg) ? preloadArg : path.join(pluginDir, preloadArg);

// Keep the RPC channel clean: plugin output on stdout is redirected to stderr.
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

const METHOD_ALIASES = {
  list: ["list", "getList", "search"],
  select: ["select", "onSelect", "onEnter", "enter"],
};

let preload = {};
try {
  const loaded = require(preloadPath);
  preload = loaded && typeof loaded === "object" && loaded.default ? loaded.default : loaded || {};
} catch (error) {
  process.stderr.write(`preload load failed: ${error.message}\n`);
}

const lineReader = readline.createInterface({ input: process.stdin });
let idleTimer;

function resetIdleTimer() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => process.exit(0), 5 * 60 * 1000);
}

function resolveMethod(name) {
  if (!preload) return null;
  for (const key of [name, ...(METHOD_ALIASES[name] || [])]) {
    if (typeof preload[key] === "function") return preload[key];
  }
  return null;
}

lineReader.on("line", async (line) => {
  resetIdleTimer();
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    return;
  }
  const id = request && request.id;
  const method = resolveMethod(request && request.method);
  if (!method) {
    respond({ id, result: null });
    return;
  }
  try {
    const result = await method(...(request.args || []));
    respond({ id, result });
  } catch (error) {
    respond({ id, error: error && error.message ? error.message : String(error) });
  }
});

lineReader.on("close", () => process.exit(0));

resetIdleTimer();
