const INITIALS: Record<string, string> = {
  计: "j", 算: "s", 器: "q", 格: "g", 式: "s", 化: "h", 文: "w", 本: "b", 图: "t", 片: "p",
  颜: "y", 色: "s", 编: "b", 码: "m", 解: "j", 生: "s", 成: "c", 工: "g", 具: "j", 系: "x",
  统: "t", 信: "x", 息: "x", 翻: "f", 译: "y", 剪: "j", 贴: "t", 板: "b", 快: "k", 捷: "j",
  键: "j", 搜: "s", 索: "s", 网: "w", 络: "l", 音: "y", 乐: "l", 视: "s", 频: "p", 截: "j",
  录: "l", 屏: "p", 日: "r", 历: "l", 待: "d", 办: "b", 笔: "b", 记: "j", 天: "t", 气: "q",
  汇: "h", 率: "l", 单: "d", 位: "w", 密: "m", 二: "e", 维: "w", 基: "j", 础: "c", 转: "z",
  换: "h", 查: "c", 看: "k", 管: "g", 理: "l", 进: "j", 程: "c", 书: "s", 签: "q", 命: "m",
  令: "l", 行: "h", 终: "z", 端: "d", 件: "j", 夹: "j", 浏: "l", 览: "l", 邮: "y", 箱: "x",
  地: "d", 址: "z", 导: "d", 航: "h", 播: "b", 放: "f", 主: "z", 题: "t", 桌: "z", 面: "m",
  窗: "c", 口: "k", 应: "y", 用: "y", 序: "x", 设: "s", 置: "z", 帮: "b", 助: "z",
  关: "g", 于: "y", 更: "g", 新: "x", 检: "j", 安: "a", 装: "z", 卸: "x", 载: "z",
  出: "c", 入: "r", 备: "b", 份: "f", 同: "t", 步: "b", 云: "y", 数: "s", 据: "j", 库: "k",
  存: "c", 储: "c", 读: "d", 取: "q", 写: "x", 删: "s", 除: "c", 清: "q", 空: "k", 复: "f",
  制: "z", 粘: "z", 打: "d", 印: "y", 预: "y", 保: "b", 开: "k", 闭: "b", 刷: "s", 重: "c",
  默: "m", 认: "r", 自: "z", 定: "d", 义: "y", 高: "g", 级: "j", 简: "j", 速: "s",
  批: "p", 量: "l", 全: "q", 部: "b", 个: "g", 多: "d", 选: "x", 择: "z", 确: "q",
  消: "x", 中: "z", 英: "y", 汉: "h", 字: "z", 符: "f", 串: "c", 达: "d",
  学: "x", 验: "y", 证: "z", 校: "j", 对: "d", 比: "b",
};

export function pinyinInitials(text: string): string {
  let output = "";
  for (const character of text) {
    output += INITIALS[character] ?? character;
  }
  return output.toLowerCase();
}

export function matchesSearch(text: string, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const lower = text.toLowerCase();
  if (lower.includes(normalizedQuery)) return true;
  if (/[a-z]/.test(normalizedQuery)) {
    const initials = pinyinInitials(text);
    if (initials.includes(normalizedQuery)) return true;
  }
  return false;
}
