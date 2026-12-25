import { pinyin } from "pinyin-pro";

/**
 * 拼音搜索内核，做法对齐 ZTools 前端的 pinyin-pro 方案
 * （ZToolsTeam/ZTools frontend/src/utils/pinyinSearch.js）
 *
 * - 读音来自 pinyin-pro：每个汉字按上下文取常用读音（如 音乐 → yin yue），
 *   同时保留该字的全部读音，多音字的非常用读音也能命中，但同档排在后面。
 * - 支持全拼、首字母缩写与末尾半个音节（ji-suan-qi / jsq）。
 * - 英文按单词（驼峰处断开）处理；命中分档：别名 > 原文全等 > 原文前缀 /
 *   原文词首 > 拼音全等（两字缩写单独降档）> 拼音前缀 > 中间命中。
 * - 查询含空格时依次尝试：整句 → 去空格 → 逐词都必须命中。
 */

const PINYIN_ARRAY_OPTIONS = Object.freeze({
  toneType: "none",
  type: "array",
  v: true,
} as const);
const PINYIN_ALL_READINGS_OPTIONS = Object.freeze({
  toneType: "none",
  type: "array",
  v: true,
  multiple: true,
} as const);

const READING_RE = /^[a-z]+$/;
const PINYIN_QUERY_RE = /^[a-z0-9]+$/;
const ASCII_ALNUM_RE = /^[a-z0-9]$/i;
const HAN_CHAR_RE = /\p{Script=Han}/u;
/** 超过这个长度的查询只做原文匹配（拼音展开对长句没有意义） */
const MAX_PINYIN_QUERY_LENGTH = 64;
const TOKEN_CACHE_LIMIT = 5000;

// 匹配档：数值越大越相关
const TIER_NONE = 0;
const TIER_INNER = 2;
const TIER_PREFIX = 3;
const TIER_EXACT = 4;

interface Token {
  /** 原文中的 UTF-16 起始下标 */
  start: number;
  /** 原文中的 UTF-16 结束下标（不含） */
  end: number;
  /** 按重要性排序的读音：汉字为上下文读音 + 其余读音，英文单词为小写单词 */
  readings: string[];
  han: boolean;
}

interface TextMatch {
  tier: number;
  secondary: boolean;
  range: [number, number];
  literal: boolean;
  shortAcronym: boolean;
}

interface MatchState {
  failed: Set<number> | null;
}

interface SourceText {
  source: string;
  lower: string;
}

interface QueryInfo {
  query: string;
  compactQuery: string;
  singleAscii: boolean;
}

export interface ScoreSearchOptions {
  /** 描述/关键词等字段不做单词内子序列匹配，只有名称匹配允许（对齐 ZTools） */
  allowSubsequence?: boolean;
}

const charReadingsCache = new Map<string, string[]>();
const tokenCache = new Map<string, Token[]>();
const sourceCache = new Map<string, SourceText>();
const queryCache = new Map<string, QueryInfo>();
const SOURCE_CACHE_LIMIT = 5000;
const QUERY_CACHE_LIMIT = 500;

function cacheSet<K, V>(cache: Map<K, V>, limit: number, key: K, value: V): void {
  if (cache.size >= limit) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, value);
}

function isHan(character: string): boolean {
  return HAN_CHAR_RE.test(character);
}

/** 单个汉字的全部读音（无声调，ü 写作 v），常用读音在前 */
function readingsOfChar(character: string): string[] {
  let readings = charReadingsCache.get(character);
  if (readings) return readings;
  readings = [];
  try {
    for (const raw of pinyin(character, PINYIN_ALL_READINGS_OPTIONS)) {
      const value = String(raw || "").toLowerCase();
      if (READING_RE.test(value) && !readings.includes(value)) readings.push(value);
    }
  } catch {
    readings = [];
  }
  charReadingsCache.set(character, readings);
  return readings;
}

/**
 * 把文本切成匹配单元：每个汉字一个单元（带全部读音，上下文读音放第一位）；
 * 连续英文字母数字一个单元（驼峰处断开，如 WeChat → we / chat）；空格与标点只作分隔。
 */
function tokenize(text: string): Token[] {
  const cached = tokenCache.get(text);
  if (cached) return cached;

  const tokens: Token[] = [];
  let hanRun: Array<{ character: string; start: number }> = [];
  let word: { start: number; end: number; text: string } | null = null;

  const flushHan = () => {
    if (hanRun.length === 0) return;
    let context: string[] | null = null;
    try {
      const raw = pinyin(
        hanRun.map((entry) => entry.character).join(""),
        PINYIN_ARRAY_OPTIONS,
      );
      context = raw.map((item) => String(item || "").toLowerCase());
    } catch {
      context = null;
    }
    if (!context || context.length !== hanRun.length) context = null;
    hanRun.forEach((entry, index) => {
      const all = readingsOfChar(entry.character);
      const contextual = context?.[index] ?? "";
      const primary = READING_RE.test(contextual) ? contextual : all[0];
      const readings = primary
        ? [primary, ...all.filter((reading) => reading !== primary)]
        : [];
      tokens.push({
        start: entry.start,
        end: entry.start + entry.character.length,
        readings,
        han: true,
      });
    });
    hanRun = [];
  };
  const flushWord = () => {
    if (!word) return;
    tokens.push({
      start: word.start,
      end: word.end,
      readings: [word.text.toLowerCase()],
      han: false,
    });
    word = null;
  };

  let offset = 0;
  let previous = "";
  for (const character of text) {
    if (isHan(character)) {
      flushWord();
      hanRun.push({ character, start: offset });
    } else if (ASCII_ALNUM_RE.test(character)) {
      flushHan();
      const camelBreak =
        word !== null && /[a-z]/.test(previous) && /[A-Z]/.test(character);
      if (camelBreak) flushWord();
      if (!word) word = { start: offset, end: offset, text: "" };
      word.text += character;
      word.end = offset + character.length;
    } else {
      flushHan();
      flushWord();
    }
    previous = character;
    offset += character.length;
  }
  flushHan();
  flushWord();

  cacheSet(tokenCache, TOKEN_CACHE_LIMIT, text, tokens);
  return tokens;
}

/**
 * 从第 startIndex 个单元开始，用全拼、首字母或末尾的半个读音依次消费查询。
 * allowSecondary 为 false 时每个字只用按上下文的常用读音。
 */
function matchTokensFrom(
  tokens: Token[],
  query: string,
  startIndex: number,
  allowSecondary: boolean,
  state: MatchState,
): { end: number; partial: boolean } | null {
  const walk = (
    index: number,
    position: number,
  ): { end: number; partial: boolean } | null => {
    if (position >= query.length) return { end: index, partial: false };
    if (index >= tokens.length) return null;
    const memoKey =
      position > 0 ? index * (MAX_PINYIN_QUERY_LENGTH + 1) + position : -1;
    if (memoKey >= 0 && state.failed?.has(memoKey)) return null;
    const readings = tokens[index]!.readings;
    const count = allowSecondary
      ? readings.length
      : Math.min(1, readings.length);
    const queryChar = query[position]!;
    for (let i = 0; i < count; i++) {
      const reading = readings[i]!;
      if (reading[0] !== queryChar) continue;
      if (query.startsWith(reading, position)) {
        const next = walk(index + 1, position + reading.length);
        if (next) return next;
      }
      if (
        reading.length > query.length - position &&
        reading.startsWith(query.slice(position))
      ) {
        // 只剩一个字母时等同于首字母，不算半个读音（wx → 微信 是完全一致）
        return { end: index + 1, partial: query.length - position > 1 };
      }
      if (reading.length > 1) {
        const next = walk(index + 1, position + 1);
        if (next) return next;
      }
    }
    if (memoKey >= 0) {
      if (!state.failed) state.failed = new Set();
      state.failed.add(memoKey);
    }
    return null;
  };
  return walk(startIndex, 0);
}

/**
 * 拼音与英文单词首字母匹配：从第一个单元开始的是「开头一致 / 完全一致」，
 * 从中间开始的是「中间一致」。
 */
function pinyinMatch(
  text: string,
  query: string,
  allowInner: boolean,
): TextMatch | null {
  if (
    query.length > MAX_PINYIN_QUERY_LENGTH ||
    !PINYIN_QUERY_RE.test(query)
  ) {
    return null;
  }
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;
  const hasPolyphone = tokens.some((token) => token.readings.length > 1);
  const toMatch = (
    startIndex: number,
    found: { end: number; partial: boolean },
    secondary: boolean,
  ): TextMatch => {
    const exact =
      startIndex === 0 && !found.partial && found.end === tokens.length;
    const shortAcronym =
      exact &&
      tokens.length === 2 &&
      query.length === 2 &&
      tokens.every(
        (token) => token.han && (token.readings[0]?.length ?? 0) > 1,
      );
    const range: [number, number] = [
      tokens[startIndex]!.start,
      tokens[found.end - 1]!.end,
    ];
    return {
      tier: exact ? TIER_EXACT : startIndex === 0 ? TIER_PREFIX : TIER_INNER,
      secondary,
      range,
      literal: false,
      shortAcronym,
    };
  };
  const primaryState: MatchState = { failed: null };
  const foundPrimary = matchTokensFrom(tokens, query, 0, false, primaryState);
  if (foundPrimary) return toMatch(0, foundPrimary, false);

  let secondaryState: MatchState | null = null;
  if (hasPolyphone) {
    secondaryState = { failed: null };
    const foundSecondary = matchTokensFrom(
      tokens,
      query,
      0,
      true,
      secondaryState,
    );
    if (foundSecondary) return toMatch(0, foundSecondary, true);
  }

  if (!allowInner) return null;

  for (let start = 1; start < tokens.length; start++) {
    const found = matchTokensFrom(tokens, query, start, false, primaryState);
    if (found) return toMatch(start, found, false);
  }
  if (hasPolyphone && secondaryState) {
    for (let start = 1; start < tokens.length; start++) {
      const found = matchTokensFrom(tokens, query, start, true, secondaryState);
      if (found) return toMatch(start, found, true);
    }
  }
  return null;
}

/**
 * 名称中间的原文命中。英文名里后面单词的开头（含驼峰处）算开头一致
 * （Google Chrome 输入 chrome）；其余位置：中文任意位置，英文要求查询至少 3 个字符。
 */
function innerLiteralMatch(
  text: string,
  lower: string,
  query: string,
  allowInner: boolean,
): { index: number; wordStart: boolean } | null {
  if (!allowInner) return null;
  const startsWithHan = isHan(query[0] ?? "");
  let fallback = -1;
  let index = lower.indexOf(query, 1);
  while (index > 0) {
    const before = text[index - 1] ?? "";
    const current = text[index] ?? "";
    const wordStart =
      ASCII_ALNUM_RE.test(current) &&
      (!ASCII_ALNUM_RE.test(before) ||
        (/[a-z]/.test(before) && /[A-Z]/.test(current)));
    if (wordStart) return { index, wordStart: true };
    if (fallback < 0 && (startsWithHan || query.length >= 3)) fallback = index;
    index = lower.indexOf(query, index + 1);
  }
  return fallback > 0 ? { index: fallback, wordStart: false } : null;
}

/**
 * 转小写但保持 UTF-16 长度，避免某些字符（如 İ）变大写/小写后长度变化导致下标错位。
 * 与 ZTools 的 lowerKeepLength 一致。
 */
function lowerKeepLength(text: string): string {
  const lower = text.toLowerCase();
  if (lower.length === text.length) return lower;
  let result = "";
  for (const character of text) {
    const lowered = character.toLowerCase();
    result += lowered.length === character.length ? lowered : character;
  }
  return result;
}

/** 英文单词内按顺序出现查询的每个字母（首字母必须相同），如 ps → Photoshop */
function wordSubsequenceRange(
  text: string,
  query: string,
): [number, number] | null {
  if (query.length < 2 || !/^[a-z]+$/.test(query)) return null;
  for (const token of tokenize(text)) {
    const word = token.readings[0];
    if (token.han || !word || word.length <= query.length) continue;
    if (word[0] !== query[0]) continue;
    let position = 1;
    for (let i = 1; i < word.length && position < query.length; i++) {
      if (word[i] === query[position]) position++;
    }
    if (position === query.length) return [token.start, token.end];
  }
  return null;
}

function matchSingleTerm(
  text: string,
  lower: string,
  query: string,
  allowInner: boolean,
  allowSubsequence: boolean,
): TextMatch | null {
  if (lower === query) {
    return {
      tier: TIER_EXACT,
      secondary: false,
      range: [0, text.length],
      literal: true,
      shortAcronym: false,
    };
  }
  if (lower.startsWith(query)) {
    return {
      tier: TIER_PREFIX,
      secondary: false,
      range: [0, query.length],
      literal: true,
      shortAcronym: false,
    };
  }
  const fromPinyin = pinyinMatch(text, query, allowInner);
  if (
    fromPinyin &&
    fromPinyin.tier >= TIER_PREFIX &&
    !fromPinyin.secondary &&
    !fromPinyin.shortAcronym
  ) {
    return fromPinyin;
  }
  const inner = innerLiteralMatch(text, lower, query, allowInner);
  if (inner && (inner.wordStart || !fromPinyin || fromPinyin.tier < TIER_PREFIX)) {
    return {
      tier: inner.wordStart ? TIER_PREFIX : TIER_INNER,
      secondary: false,
      range: [inner.index, inner.index + query.length],
      literal: true,
      shortAcronym: false,
    };
  }
  if (fromPinyin && fromPinyin.tier > TIER_NONE) return fromPinyin;
  if (allowSubsequence && allowInner) {
    const range = wordSubsequenceRange(text, query);
    if (range) {
      return {
        tier: TIER_INNER,
        secondary: false,
        range,
        literal: false,
        shortAcronym: false,
      };
    }
  }
  return null;
}

function tierScore(match: TextMatch): number {
  let base: number;
  if (match.tier === TIER_EXACT) {
    base = match.literal ? 800 : match.shortAcronym ? 550 : 700;
  } else if (match.tier === TIER_PREFIX) {
    // 原文前缀 / 英文词首（如 Google Chrome 的 Chrome）同档，对齐 ZTools
    base = match.literal ? 600 : 520;
  } else if (match.tier === TIER_INNER) {
    base = 300;
  } else {
    base = 0;
  }
  return match.secondary ? base - 20 : base;
}

function betterTextMatch(
  left: TextMatch | null,
  right: TextMatch | null,
): TextMatch | null {
  if (!left) return right;
  if (!right) return left;
  const leftScore = tierScore(left);
  const rightScore = tierScore(right);
  if (rightScore !== leftScore) return rightScore > leftScore ? right : left;
  if (right.tier !== left.tier) return right.tier > left.tier ? right : left;
  return left.secondary && !right.secondary ? right : left;
}

function matchText(
  text: string,
  lower: string,
  query: string,
  allowInner: boolean,
  allowSubsequence = false,
): TextMatch | null {
  if (!text || !query) return null;
  if (!query.includes(" ")) {
    return matchSingleTerm(text, lower, query, allowInner, allowSubsequence);
  }
  let best = matchSingleTerm(text, lower, query, allowInner, false);
  if (best && best.tier >= TIER_PREFIX) return best;
  best = betterTextMatch(
    best,
    matchSingleTerm(text, lower, query.replace(/ /g, ""), allowInner, false),
  );
  if (best && best.tier > TIER_NONE) return best;

  let combined: TextMatch | null = null;
  for (const term of query.split(" ")) {
    const termMatch = matchSingleTerm(text, lower, term, true, false);
    if (!termMatch) return null;
    combined = combineTermMatch(combined, termMatch);
  }
  return combined;
}

function combineTermMatch(
  combined: TextMatch | null,
  termMatch: TextMatch,
): TextMatch {
  if (!combined) return termMatch;
  if (termMatch.tier < combined.tier) {
    return { ...termMatch, range: combined.range };
  }
  if (termMatch.secondary) return { ...combined, secondary: true };
  return combined;
}

function normalizeTextKeepCase(text: string): string {
  return text
    .replace(/[\uFF01-\uFF5E]/g, (character) =>
      String.fromCharCode(character.charCodeAt(0) - 0xfee0),
    )
    .replace(/\u3000/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSearchText(text: string): string {
  return normalizeTextKeepCase(text).toLowerCase();
}

function prepareSource(text: string): SourceText {
  const cached = sourceCache.get(text);
  if (cached) return cached;
  const source = normalizeTextKeepCase(text);
  const prepared = { source, lower: lowerKeepLength(source) };
  cacheSet(sourceCache, SOURCE_CACHE_LIMIT, text, prepared);
  return prepared;
}

function prepareQuery(normalizedQuery: string): QueryInfo {
  const cached = queryCache.get(normalizedQuery);
  if (cached) return cached;
  const query = normalizeSearchText(normalizedQuery);
  const info: QueryInfo = {
    query,
    compactQuery: query.replace(/ /g, ""),
    singleAscii: query.length === 1 && ASCII_ALNUM_RE.test(query),
  };
  cacheSet(queryCache, QUERY_CACHE_LIMIT, normalizedQuery, info);
  return info;
}

export function pinyinInitials(text: string): string {
  let output = "";
  for (const token of tokenize(text)) {
    const reading = token.readings[0];
    if (!reading) continue;
    output += token.han ? reading[0]! : reading;
  }
  return output.toLowerCase();
}

export function scoreSearchText(
  text: string,
  normalizedQuery: string,
  options: ScoreSearchOptions = {},
): number | null {
  const queryInfo = prepareQuery(normalizedQuery);
  if (!queryInfo.query) return 0;

  const { source, lower } = prepareSource(text);
  if (!source) return null;

  // 只输入一个英文字母或数字时只认开头一致，避免名称中间、描述里碰巧出现的字母刷屏
  const allowInner = !queryInfo.singleAscii;
  const allowSubsequence = options.allowSubsequence ?? true;

  const match = matchText(
    source,
    lower,
    queryInfo.query,
    allowInner,
    allowSubsequence,
  );
  let best = match ? tierScore(match) : null;

  // 去掉空格后再试一次（如原文 ActivityMonitor，查询 activity monitor）
  const compactSource = source.replace(/\s+/g, "");
  if (compactSource !== source || queryInfo.compactQuery !== queryInfo.query) {
    const compactLower = lower.replace(/\s+/g, "");
    const compactMatch = matchText(
      compactSource,
      compactLower,
      queryInfo.compactQuery,
      allowInner,
      allowSubsequence,
    );
    if (compactMatch) {
      best = Math.max(best ?? -Infinity, tierScore(compactMatch) - 10);
    }
  }

  return Number.isFinite(best) ? best : null;
}

/** 描述、作者、分类等说明字段：允许拼音，但不做英文单词内子序列匹配 */
export function scoreDescriptionText(
  text: string,
  normalizedQuery: string,
): number | null {
  return scoreSearchText(text, normalizedQuery, { allowSubsequence: false });
}

export function matchesSearch(text: string, normalizedQuery: string): boolean {
  return scoreSearchText(text, normalizedQuery) !== null;
}
