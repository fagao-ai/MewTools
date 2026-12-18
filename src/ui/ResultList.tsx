import { Image, Scroll, Text, View } from "nsh";
import type { SearchItem } from "../types";
import { colors } from "../core/theme";
import { items, query, recentExpanded, selectedIndex, statusMessage } from "../core/state";
import { executeItem } from "../core/actions";
import { appIcon } from "../core/app_icons";
import { RECENT_VISIBLE } from "../core/usage";

const BADGES: Record<SearchItem["type"], string> = {
  app: "应用",
  plugin: "插件",
  command: "命令",
  mainpush: "动态",
  clipboard: "剪贴板",
  calculator: "计算",
  setting: "设置",
};

interface ItemGroup {
  key: string;
  section?: SearchItem["section"];
  items: SearchItem[];
}

function EmptyState() {
  const emptyTitle = () => statusMessage() || (query().trim() ? "没有匹配结果" : "暂无最近使用");
  const emptyHint = () =>
    query().trim()
      ? "试试应用名称、插件关键字或数学表达式"
      : "搜索应用、插件或命令，使用后会出现在这里";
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
        {emptyTitle()}
      </Text>
      <Text style={{ fontSize: 12, color: colors.muted() }}>
        {emptyHint()}
      </Text>
    </View>
  );
}

function groupItems(list: SearchItem[]): ItemGroup[] {
  const groups: ItemGroup[] = [];
  for (const item of list) {
    const section = item.section;
    const last = groups[groups.length - 1];
    if (last && last.section === section) last.items.push(item);
    else groups.push({ key: section ?? "results", section, items: [item] });
  }
  return groups;
}

function isCardSection(section: SearchItem["section"] | undefined): boolean {
  return section === "recent" || section === "plugins";
}

function itemIcon(item: () => SearchItem) {
  const appPath = item().type === "app" ? item().path : undefined;
  const loadedAppIcon = appPath ? appIcon(appPath) : null;
  return () => item().icon || (loadedAppIcon ? loadedAppIcon() : undefined);
}

export function ResultList() {
  return (
    <If when={items().length > 0} else={<EmptyState />}>
      <Scroll
        style={{ flex: 1 }}
        contentStyle={{ paddingHorizontal: 8, paddingTop: 2, paddingBottom: 4 }}
      >
        <Each of={groupItems(items().slice(0, 80))} key={(group) => group.key}>
          {(group) => (
            <View>
              <SectionHeader group={group} />
              <If
                when={isCardSection(group().section)}
                else={
                  <Each of={group().items} key={(item) => item.id}>
                    {(item) => <ResultRow item={item} />}
                  </Each>
                }
              >
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    columnGap: 5,
                    rowGap: 4,
                    paddingHorizontal: 2,
                  }}
                >
                  <Each of={group().items} key={(item) => item.id}>
                    {(item) => <ResultCard item={item} />}
                  </Each>
                </View>
              </If>
            </View>
          )}
        </Each>
      </Scroll>
    </If>
  );
}

function SectionHeader(props: { group: () => ItemGroup }) {
  const group = () => props.group();
  const section = group().section;
  if (!section) return null;
  const title =
    section === "recent"
      ? "最近使用"
      : section === "plugins"
        ? "插件推荐"
        : section === "dynamic"
          ? "插件动态"
          : "剪贴板";
  const total = group().items[0]?.sectionTotal || 0;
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
      <Text style={{ fontSize: 11, fontWeight: "600", color: colors.secondary() }}>{title}</Text>
      <If when={section === "recent" && total > RECENT_VISIBLE}>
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

function ResultCard(props: { item: () => SearchItem }) {
  const item = () => props.item();
  const selected = () => items()[selectedIndex()]?.id === item().id;
  const icon = itemIcon(item);
  return (
    <View
      accessibilityLabel={item().name}
      accessibilityState={{ selected: selected() }}
      tooltip={item().desc || item().name}
      style={{
        width: 72,
        height: 74,
        paddingHorizontal: 3,
        paddingVertical: 5,
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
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
          width: 40,
          height: 40,
          borderRadius: 10,
          backgroundColor: colors.controlBg(),
          backgroundImage: colors.avatarBg(),
          borderWidth: 1,
          borderColor: selected() ? colors.activeBorder() : colors.avatarBorder(),
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <If
          when={icon()}
          else={
            <Text style={{ fontSize: 16, fontWeight: "600", color: colors.primaryText() }}>
              {(item().name || "?")[0]}
            </Text>
          }
        >
          {(icon) => <Image src={icon()} style={{ width: 30, height: 30 }} />}
        </If>
      </View>
      <Text
        style={{
          width: 64,
          numberOfLines: 1,
          textOverflow: "ellipsis",
          fontSize: 11,
          fontWeight: selected() ? "600" : "500",
          color: selected() ? colors.primaryText() : colors.fg(),
          textAlign: "center",
        }}
      >
        {item().name}
      </Text>
    </View>
  );
}

function ResultRow(props: { item: () => SearchItem }) {
  const item = () => props.item();
  const selected = () => items()[selectedIndex()]?.id === item().id;
  const icon = itemIcon(item);
  return (
    <View
      accessibilityLabel={item().name}
      accessibilityState={{ selected: selected() }}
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
  );
}
