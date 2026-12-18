const PINYIN: Record<string, string> = {
  计: "ji", 算: "suan", 器: "qi", 格: "ge", 式: "shi", 化: "hua", 文: "wen", 本: "ben",
  图: "tu", 片: "pian", 颜: "yan", 色: "se", 编: "bian", 码: "ma", 解: "jie", 生: "sheng",
  成: "cheng", 工: "gong", 具: "ju", 系: "xi", 统: "tong", 信: "xin", 息: "xi", 翻: "fan",
  译: "yi", 剪: "jian", 贴: "tie", 板: "ban", 快: "kuai", 捷: "jie", 键: "jian", 搜: "sou",
  索: "suo", 网: "wang", 络: "luo", 音: "yin", 乐: "yue", 视: "shi", 频: "pin", 截: "jie",
  录: "lu", 屏: "ping", 日: "ri", 历: "li", 待: "dai", 办: "ban", 笔: "bi", 记: "ji",
  天: "tian", 气: "qi", 汇: "hui", 率: "lv", 单: "dan", 位: "wei", 密: "mi", 二: "er",
  维: "wei", 基: "ji", 础: "chu", 转: "zhuan", 换: "huan", 查: "cha", 看: "kan", 管: "guan",
  理: "li", 进: "jin", 程: "cheng", 书: "shu", 签: "qian", 命: "ming", 令: "ling", 行: "xing",
  终: "zhong", 端: "duan", 件: "jian", 夹: "jia", 浏: "liu", 览: "lan", 邮: "you", 箱: "xiang",
  地: "di", 址: "zhi", 导: "dao", 航: "hang", 播: "bo", 放: "fang", 主: "zhu", 题: "ti",
  桌: "zhuo", 面: "mian", 窗: "chuang", 口: "kou", 应: "ying", 用: "yong", 序: "xu", 设: "she",
  置: "zhi", 帮: "bang", 助: "zhu", 关: "guan", 于: "yu", 更: "geng", 新: "xin", 检: "jian",
  安: "an", 装: "zhuang", 卸: "xie", 载: "zai", 出: "chu", 入: "ru", 备: "bei", 份: "fen",
  同: "tong", 步: "bu", 云: "yun", 数: "shu", 据: "ju", 库: "ku", 存: "cun", 储: "chu",
  读: "du", 取: "qu", 写: "xie", 删: "shan", 除: "chu", 清: "qing", 空: "kong", 复: "fu",
  制: "zhi", 粘: "zhan", 打: "da", 印: "yin", 预: "yu", 保: "bao", 开: "kai", 闭: "bi",
  刷: "shua", 重: "zhong", 默: "mo", 认: "ren", 自: "zi", 定: "ding", 义: "yi", 高: "gao",
  级: "ji", 简: "jian", 速: "su", 批: "pi", 量: "liang", 全: "quan", 部: "bu", 个: "ge",
  多: "duo", 选: "xuan", 择: "ze", 确: "que", 消: "xiao", 中: "zhong", 英: "ying", 汉: "han",
  字: "zi", 符: "fu", 串: "chuan", 达: "da", 学: "xue", 验: "yan", 证: "zheng", 校: "jiao",
  对: "dui", 比: "bi", 易: "yi", 项: "xiang", 目: "mu", 时: "shi", 间: "jian", 戳: "chuo",
  引: "yin", 擎: "qing", 微: "wei", 识: "shi", 别: "bie", 分: "fen", 享: "xiang", 下: "xia",
  占: "zhan", 辑: "ji",
};

export function normalizeSearchText(text: string): string {
  return text
    .replace(/[\uFF01-\uFF5E]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function compact(value: string): string {
  return value.replace(/\s+/g, "");
}

export function pinyinInitials(text: string): string {
  let output = "";
  for (const character of text) {
    output += PINYIN[character]?.[0] ?? character;
  }
  return output.toLowerCase();
}

interface PinyinText {
  text: string;
  boundaries: Set<number>;
}

function pinyinText(text: string): PinyinText {
  let output = "";
  const boundaries = new Set<number>([0]);
  for (const character of text) {
    if (/\s/.test(character)) continue;
    const syllable = PINYIN[character];
    if (syllable) {
      output += syllable;
      boundaries.add(output.length);
    } else if (/[a-z0-9]/i.test(character)) {
      output += character.toLowerCase();
      boundaries.add(output.length);
    } else {
      output += character;
      boundaries.add(output.length);
    }
  }
  return { text: output, boundaries };
}

function shapeScore(source: string, query: string): number | null {
  const position = source.indexOf(query);
  if (position < 0) return null;
  const shape = position === 0 ? 1000 : 100;
  return shape - position * 2 - source.length;
}

function pronunciationScore(source: PinyinText, query: string): number | null {
  const position = source.text.indexOf(query);
  if (position < 0) return null;
  const end = position + query.length;
  const shape = position === 0 ? 1000 : 100;
  const partial = source.boundaries.has(end) ? 0 : 30;
  return shape - partial - position * 2 - source.text.length;
}

export function scoreSearchText(text: string, normalizedQuery: string): number | null {
  const query = normalizeSearchText(normalizedQuery);
  if (!query) return 0;
  const source = normalizeSearchText(text);
  if (!source) return null;

  let best = shapeScore(source, query);
  const compactSource = compact(source);
  const compactQuery = compact(query);
  if (compactSource !== source || compactQuery !== query) {
    const score = shapeScore(compactSource, compactQuery);
    if (score !== null) best = Math.max(best ?? -Infinity, score - 10);
  }

  if (/[a-z0-9]/.test(compactQuery)) {
    const fullScore = pronunciationScore(pinyinText(source), compactQuery);
    if (fullScore !== null) best = Math.max(best ?? -Infinity, fullScore);

    const initials = pinyinInitials(source).replace(/[^a-z0-9]/g, "");
    if (initials) {
      const initialText: PinyinText = {
        text: initials,
        boundaries: new Set(initials.split("").map((_, index) => index + 1)),
      };
      const initialScore = pronunciationScore(initialText, compactQuery);
      if (initialScore !== null) best = Math.max(best ?? -Infinity, initialScore - 20);
    }
  }

  return Number.isFinite(best) ? best : null;
}

export function matchesSearch(text: string, normalizedQuery: string): boolean {
  return scoreSearchText(text, normalizedQuery) !== null;
}
