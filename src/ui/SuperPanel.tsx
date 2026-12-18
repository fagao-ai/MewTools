import { effect, Image, keymap, Scroll, Text, View, type ScrollRef } from "nsh";
import { Input } from "nsh/base";
import type { SearchItem } from "../types";
import { colors } from "../core/theme";
import {
  closeSuperPanel,
  executeSelectedSuperPanelItem,
  executeSuperPanelItem,
  moveSuperPanelSelection,
  refreshSuperPanelItems,
  selectSuperPanelIndex,
  superPanelContext,
  superPanelContextLabel,
  superPanelItems,
  superPanelQuery,
  superPanelSelectedIndex,
  superPanelSourceLabel,
} from "../core/super_panel";

const ROW_HEIGHT = 56;
const ROW_GAP = 3;
const ROW_STRIDE = ROW_HEIGHT + ROW_GAP;
const VISIBLE_ROWS = 4;

const TYPE_LABELS: Record<string, string> = {
  files: "文件",
  img: "图片",
  regex: "正则",
  over: "文本",
  window: "窗口",
  text: "指令",
};

let scrollRef: ScrollRef | null = null;
let scrollOffset = 0;
let composing = false;

function ensureSelectedVisible(): void {
  if (!scrollRef) return;
  const index = superPanelSelectedIndex();
  const top = index * ROW_STRIDE;
  const bottom = top + ROW_STRIDE;
  const viewport = VISIBLE_ROWS * ROW_STRIDE;
  let next = scrollOffset;
  if (top < scrollOffset) next = top;
  else if (bottom > scrollOffset + viewport) next = bottom - viewport;
  if (next === scrollOffset) return;
  scrollOffset = Math.max(0, next);
  scrollRef.scrollTo({ y: scrollOffset, animated: false });
}

function SearchGlyph() {
  return (
    <View
      style={{
        width: 16,
        height: 16,
        alignItems: "center",
        justifyContent: "center",
        opacity: 0.75,
      }}
    >
      <View
        style={{
          position: "absolute",
          left: 1,
          top: 1,
          width: 10,
          height: 10,
          borderRadius: 5,
          borderWidth: 1.6,
          borderColor: colors.secondary(),
        }}
      />
      <View
        style={{
          position: "absolute",
          right: 1,
          bottom: 2,
          width: 5,
          height: 1.6,
          borderRadius: 1,
          backgroundColor: colors.secondary(),
          rotate: "-45deg",
        }}
      />
    </View>
  );
}

function KeyHint(props: { keys: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View
        style={{
          paddingHorizontal: 5,
          paddingVertical: 1,
          borderRadius: 4,
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
      >
        <Text style={{ fontSize: 9, fontWeight: "600", color: colors.secondary() }}>
          {props.keys}
        </Text>
      </View>
      <Text style={{ fontSize: 10, color: colors.muted() }}>{props.label}</Text>
    </View>
  );
}

function Header() {
  const context = () => superPanelContext();
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.divider(),
      }}
    >
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 9,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.primarySoft(),
          borderWidth: 1,
          borderColor: colors.activeBorder(),
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.primaryText() }}>M</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: colors.fg() }}>超级面板</Text>
          <View
            style={{
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: colors.primarySoft(),
              borderWidth: 1,
              borderColor: colors.activeBorder(),
            }}
          >
            <Text style={{ fontSize: 9, fontWeight: "600", color: colors.primaryText() }}>
              {superPanelSourceLabel(context())}
            </Text>
          </View>
        </View>
        <Text
          style={{
            fontSize: 11,
            color: colors.secondary(),
            numberOfLines: 1,
            textOverflow: "ellipsis",
          }}
        >
          {superPanelContextLabel(context())}
        </Text>
      </View>
      <View
        testID="super-panel-close"
        accessibilityLabel="关闭超级面板"
        style={{
          width: 26,
          height: 26,
          borderRadius: 7,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
        hoverStyle={{ backgroundColor: colors.controlHover() }}
        onPress={closeSuperPanel}
      >
        <Text style={{ fontSize: 14, color: colors.secondary() }}>×</Text>
      </View>
    </View>
  );
}

function SearchRow() {
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 9,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        borderBottomWidth: 1,
        borderBottomColor: colors.divider(),
      }}
    >
      <SearchGlyph />
      <Input
        autoFocus
        testID="super-panel-input"
        value={superPanelQuery()}
        placeholder="输入指令名称过滤…"
        submitBehavior="submit"
        onChange={(event) => {
          superPanelQuery.set(event.value);
          refreshSuperPanelItems();
        }}
        onCompositionChange={(event) => {
          composing = event.composing;
        }}
        onSubmit={() => executeSelectedSuperPanelItem()}
        style={{
          flex: 1,
          height: 30,
          fontSize: 14,
          color: colors.fg(),
          backgroundColor: "transparent",
          placeholderColor: colors.muted(),
        }}
      />
      <If when={superPanelItems().length > 0}>
        <View
          style={{
            paddingHorizontal: 7,
            paddingVertical: 2,
            borderRadius: 999,
            backgroundColor: colors.controlBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Text style={{ fontSize: 10, fontWeight: "500", color: colors.secondary() }}>
            {superPanelSelectedIndex() + 1}/{superPanelItems().length}
          </Text>
        </View>
      </If>
    </View>
  );
}

function PanelRow(props: { item: () => SearchItem; index: () => number }) {
  const item = () => props.item();
  const selected = () => superPanelSelectedIndex() === props.index();
  return (
    <View
      testID={`super-panel-item-${props.index()}`}
      accessibilityLabel={item().name}
      accessibilityState={{ selected: selected() }}
      style={{
        height: ROW_HEIGHT,
        marginBottom: ROW_GAP,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: selected() ? colors.activeBorder() : "transparent",
        backgroundColor: selected() ? colors.activeBg() : "transparent",
      }}
      hoverStyle={{ backgroundColor: selected() ? colors.activeBg() : colors.controlBg() }}
      onMouseEnter={() => selectSuperPanelIndex(props.index())}
      onPress={() => executeSuperPanelItem(item())}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 9,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.controlBg(),
          backgroundImage: colors.avatarBg(),
          borderWidth: 1,
          borderColor: colors.avatarBorder(),
          overflow: "hidden",
        }}
      >
        <If
          when={item().icon}
          else={
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primaryText() }}>
              {(item().name || "?")[0]}
            </Text>
          }
        >
          {(source) => (
            <Image src={source()} style={{ width: 28, height: 28, borderRadius: 6 }} />
          )}
        </If>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          style={{
            fontSize: 13,
            fontWeight: selected() ? "600" : "500",
            color: colors.fg(),
            numberOfLines: 1,
            textOverflow: "ellipsis",
          }}
        >
          {item().name}
        </Text>
        <If when={item().desc}>
          {(desc) => (
            <Text
              style={{
                fontSize: 11,
                color: colors.secondary(),
                numberOfLines: 1,
                textOverflow: "ellipsis",
              }}
            >
              {desc()}
            </Text>
          )}
        </If>
      </View>
      <View
        style={{
          paddingHorizontal: 7,
          paddingVertical: 3,
          borderRadius: 999,
          backgroundColor: selected() ? colors.primarySoft() : colors.badgeBg(),
          borderWidth: 1,
          borderColor: selected() ? colors.activeBorder() : colors.controlBorder(),
        }}
      >
        <Text
          style={{
            fontSize: 9,
            fontWeight: "600",
            color: selected() ? colors.primaryText() : colors.secondary(),
          }}
        >
          {TYPE_LABELS[item().cmdType || "text"] || "指令"}
        </Text>
      </View>
    </View>
  );
}

function EmptyState() {
  const context = () => superPanelContext();
  const queryText = () => superPanelQuery().trim();
  const title = () => {
    if (queryText()) return `没有匹配「${queryText()}」的指令`;
    if (context().source === "none") return "未获取到选中内容或剪贴板内容";
    return "没有匹配当前上下文的指令";
  };
  const hint = () => {
    if (queryText()) return "换个关键词，或清空后查看上下文指令";
    if (context().source === "none") return "选中文本、复制文件或图片后再试";
    return "启用支持超级面板的 ZTools 插件后会自动出现在这里";
  };
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 24,
        paddingBottom: 10,
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
      >
        <Text style={{ fontSize: 16, color: colors.muted() }}>⌕</Text>
      </View>
      <Text style={{ fontSize: 13, fontWeight: "500", color: colors.fg(), textAlign: "center" }}>
        {title()}
      </Text>
      <Text style={{ fontSize: 11, color: colors.muted(), textAlign: "center" }}>
        {hint()}
      </Text>
    </View>
  );
}

function Footer() {
  return (
    <View
      style={{
        height: 34,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderTopWidth: 1,
        borderTopColor: colors.divider(),
      }}
    >
      <Text style={{ fontSize: 10, color: colors.muted() }}>Mewtools 超级面板</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <KeyHint keys="↑ ↓" label="选择" />
        <KeyHint keys="↵" label="打开" />
        <KeyHint keys="esc" label="关闭" />
      </View>
    </View>
  );
}

export function SuperPanel() {
  effect(() => {
    const remove = keymap.bind(
      {
        up: () => {
          if (!composing) moveSuperPanelSelection(-1);
        },
        down: () => {
          if (!composing) moveSuperPanelSelection(1);
        },
        escape: () => {
          if (!composing) closeSuperPanel();
        },
      },
      { when: "always", passThrough: true },
    );
    return () => {
      remove();
      scrollRef = null;
      scrollOffset = 0;
      composing = false;
    };
  });

  effect(() => {
    superPanelSelectedIndex();
    superPanelItems();
    ensureSelectedVisible();
  });

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.pluginBg(),
        backgroundImage: colors.windowHighlight(),
        flexDirection: "column",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.windowBorder(),
        overflow: "hidden",
      }}
    >
      <Header />
      <SearchRow />
      <If when={superPanelItems().length > 0} else={<EmptyState />}>
        <Scroll
          ref={(node) => {
            scrollRef = node;
            scrollOffset = 0;
            node?.scrollTo({ y: 0, animated: false });
          }}
          style={{ flex: 1 }}
          contentStyle={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 }}
        >
          <Each of={superPanelItems()} key={(item) => item.id}>
            {(item, index) => <PanelRow item={item} index={index} />}
          </Each>
        </Scroll>
      </If>
      <Footer />
    </View>
  );
}
