import { Image, Text, View } from "nsh";
import { colors } from "../core/theme";
import { executeListItem } from "../core/list";
import { listItems, selectedListIndex, statusMessage } from "../core/state";

function EmptyList() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingBottom: 28,
      }}
    >
      <Text style={{ fontSize: 14, fontWeight: "500", color: colors.fg() }}>
        {statusMessage() || "没有匹配的列表项"}
      </Text>
      <Text style={{ fontSize: 12, color: colors.muted() }}>输入关键词继续筛选</Text>
    </View>
  );
}

export function ListMode() {
  return (
    <If when={listItems().length > 0} else={<EmptyList />}>
      <View style={{ flex: 1, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 }}>
        <Each of={listItems().slice(0, 80)} key={(item, index) => item.id ?? index}>
          {(item, index) => {
            const selected = () => index() === selectedListIndex();
            return (
              <View
                accessibilityLabel={item().title || item().name || ""}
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
                onPress={() => void executeListItem(index())}
              >
                <If
                  when={item().icon}
                  else={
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
                      }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primaryText() }}>
                        {(item().title || item().name || "?")[0]}
                      </Text>
                    </View>
                  }
                >
                  {(icon) => (
                    <Image src={icon()} style={{ width: 34, height: 34, borderRadius: 9 }} />
                  )}
                </If>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: selected() ? "600" : "500",
                      color: colors.fg(),
                      letterSpacing: -0.1,
                    }}
                  >
                    {item().title || item().name || ""}
                  </Text>
                  <If when={item().desc || item().description}>
                    {(desc) => (
                      <Text style={{ fontSize: 12, color: colors.secondary() }}>{desc()}</Text>
                    )}
                  </If>
                </View>
                <If when={selected()}>
                  <View
                    style={{
                      paddingHorizontal: 7,
                      paddingVertical: 3,
                      borderRadius: 999,
                      backgroundColor: colors.primarySoft(),
                      borderWidth: 1,
                      borderColor: colors.activeBorder(),
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: "500", color: colors.primaryText() }}>
                      回车
                    </Text>
                  </View>
                </If>
              </View>
            );
          }}
        </Each>
      </View>
    </If>
  );
}
