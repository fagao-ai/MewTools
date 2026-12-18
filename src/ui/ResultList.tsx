import { Image, Scroll, Text, View } from "nsh";
import type { SearchItem } from "../types";
import { colors } from "../core/theme";
import { items, recentExpanded, selectedIndex, statusMessage } from "../core/state";
import { executeItem } from "../core/actions";
import { appIcon } from "../core/app_icons";
import { RECENT_VISIBLE } from "../core/usage";

const BADGES: Record<SearchItem["type"], string> = {
  app: "应用",
  plugin: "插件",
  command: "命令",
  clipboard: "剪贴板",
  calculator: "计算",
};

function EmptyState() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingBottom: 28,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: 18, color: colors.muted() }}>⌕</Text>
      </View>
      <Text style={{ fontSize: 14, fontWeight: "500", color: colors.fg() }}>
        {statusMessage() || "没有匹配结果"}
      </Text>
      <Text style={{ fontSize: 12, color: colors.muted() }}>
        试试应用名称、插件关键字或数学表达式
      </Text>
    </View>
  );
}

export function ResultList() {
  return (
    <If when={items().length > 0} else={<EmptyState />}>
      <Scroll
        style={{ flex: 1 }}
        contentStyle={{ paddingHorizontal: 8, paddingTop: 2, paddingBottom: 4 }}
      >
        <Each of={items().slice(0, 80)} key={(item) => item.id}>
          {(item) => <ResultRow item={item} />}
        </Each>
      </Scroll>
    </If>
  );
}

function SectionHeader(props: { item: () => SearchItem }) {
  const item = () => props.item();
  if (!item().sectionFirst) return null;
  const title =
    item().section === "recent"
      ? "最近使用"
      : item().section === "plugins"
        ? "插件推荐"
        : "剪贴板";
  const total = item().sectionTotal || 0;
  return (
    <View
      style={{
        height: 30,
        paddingHorizontal: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: "600", color: colors.secondary() }}>
        {title}
      </Text>
      <If when={item().section === "recent" && total > RECENT_VISIBLE}>
        <View
          accessibilityLabel={recentExpanded() ? "收起最近使用" : "展开最近使用"}
          style={{ paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 }}
          onPress={() => recentExpanded.update((expanded) => !expanded)}
        >
          <Text style={{ fontSize: 10, fontWeight: "500", color: colors.secondary() }}>
            {recentExpanded() ? "收起" : `展开 (${total})`}
          </Text>
        </View>
      </If>
    </View>
  );
}

function ResultRow(props: { item: () => SearchItem }) {
  const item = () => props.item();
  const selected = () => items()[selectedIndex()]?.id === item().id;
  const appPath = item().type === "app" ? item().path : undefined;
  const loadedAppIcon = appPath ? appIcon(appPath) : null;
  const icon = () => item().icon || (loadedAppIcon ? loadedAppIcon() : undefined);
  return (
    <>
      <SectionHeader item={item} />
      <View
        accessibilityLabel={item().name}
        style={{
          height: 56,
          paddingHorizontal: 10,
          marginBottom: 3,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: selected() ? colors.activeBorder() : "transparent",
          backgroundColor: selected() ? colors.activeBg() : "transparent",
        }}
        onPress={() => {
          const index = items().findIndex((candidate) => candidate.id === item().id);
          if (index >= 0) executeItem(index);
        }}
      >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 9,
          backgroundColor: colors.controlBg(),
          backgroundImage: colors.avatarBg(),
          borderWidth: 1,
          borderColor: colors.avatarBorder(),
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <If
          when={icon()}
          else={
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primaryText() }}>
              {(item().name || "?")[0]}
            </Text>
          }
        >
          {(icon) => <Image src={icon()} style={{ width: 30, height: 30 }} />}
        </If>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: selected() ? "600" : "500",
            color: colors.fg(),
            letterSpacing: -0.1,
          }}
        >
          {item().name}
        </Text>
        <If when={item().desc}>
          {(desc) => (
            <Text style={{ fontSize: 12, color: colors.secondary() }}>{desc()}</Text>
          )}
        </If>
      </View>
      <View
        style={{
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 999,
          backgroundColor: selected() ? colors.primarySoft() : colors.badgeBg(),
          borderWidth: 1,
          borderColor: selected() ? colors.activeBorder() : colors.controlBorder(),
        }}
      >
        <Text
          style={{
            fontSize: 10,
            fontWeight: "500",
            color: selected() ? colors.primaryText() : colors.secondary(),
          }}
        >
          {BADGES[item().type]}
        </Text>
      </View>
      </View>
    </>
  );
}
