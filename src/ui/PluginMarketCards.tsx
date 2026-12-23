import { effect, Image, Text, View } from "nsh";
import { Button } from "nsh/base";
import type {
  MarketBanner,
  MarketNavigationItem,
  MarketPlugin,
} from "../types";
import { colors } from "../core/theme";
import {
  cancelMarketDownload,
  comparePluginVersions,
  findInstalledPluginForMarket,
  installMarketPlugin,
  isMarketPluginSupported,
  marketDownloadStates,
  marketInstallingPlugin,
  marketNotice,
  openMarketLink,
  openMarketPlugin,
} from "../core/plugin_market";
import { PluginActionButton, PluginIcon } from "./PluginUi";
import {
  marketBannerIndex,
  marketSelectedPluginName,
} from "./plugin_ui_state";

function SkeletonBlock(props: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
}) {
  return (
    <View
      style={{
        width: props.width ?? "100%",
        height: props.height ?? 10,
        borderRadius: props.radius ?? 5,
        backgroundColor: colors.controlBg(),
        animationName: "pulse",
        animationDuration: 1400,
      }}
    />
  );
}

export function MarketSkeleton() {
  return (
    <View style={{ gap: 18 }}>
      <SkeletonBlock height={168} radius={14} />
      <View style={{ gap: 10 }}>
        <SkeletonBlock width={92} height={16} />
        <View
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 8,
          }}
        >
          <Each of={[0, 1, 2, 3]} key="index">
            {() => (
              <View
                style={{
                  height: 62,
                  paddingHorizontal: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderRadius: 11,
                  backgroundColor: colors.pluginBg(),
                  borderWidth: 1,
                  borderColor: colors.controlBorder(),
                }}
              >
                <SkeletonBlock width={36} height={36} radius={9} />
                <View style={{ flex: 1, gap: 7 }}>
                  <SkeletonBlock width={84} height={12} />
                  <SkeletonBlock width="72%" height={9} />
                </View>
              </View>
            )}
          </Each>
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <SkeletonBlock width={84} height={16} />
        <View
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 8,
          }}
        >
          <Each of={[0, 1, 2, 3, 4, 5]} key="index">
            {() => (
              <View
                style={{
                  height: 76,
                  paddingHorizontal: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderRadius: 11,
                  backgroundColor: colors.pluginBg(),
                  borderWidth: 1,
                  borderColor: colors.controlBorder(),
                }}
              >
                <SkeletonBlock width={48} height={48} radius={10} />
                <View style={{ flex: 1, gap: 8 }}>
                  <SkeletonBlock width="58%" height={12} />
                  <SkeletonBlock width="92%" height={9} />
                </View>
                <SkeletonBlock width={32} height={28} radius={8} />
              </View>
            )}
          </Each>
        </View>
      </View>
    </View>
  );
}

export function BannerCarousel(props: { items: MarketBanner[] }) {
  const currentIndex = () => {
    const count = props.items.length;
    if (count <= 0) return 0;
    return ((marketBannerIndex() % count) + count) % count;
  };
  const current = () => props.items[currentIndex()];

  effect(() => {
    for (const banner of props.items) {
      if (banner.imageUrl) {
        void Image.prefetch(banner.imageUrl).catch(() => undefined);
      }
    }
  });

  effect(() => {
    const count = props.items.length;
    if (count <= 1) return;
    const timer = setInterval(() => {
      marketBannerIndex.update((index) => (index + 1) % count);
    }, 5000);
    return () => clearInterval(timer);
  });

  return (
    <If when={current()}>
      {(banner) => (
        <View
          style={{
            position: "relative",
            height: 172,
            borderRadius: 14,
            overflow: "hidden",
            backgroundColor: colors.controlBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Image
            src={banner().imageUrl}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: 172,
              objectFit: "cover",
              zIndex: 0,
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              zIndex: 1,
              backgroundImage:
                "linear-gradient(180deg, rgba(0,0,0,0) 42%, rgba(0,0,0,0.58) 100%)",
            }}
          />
          <If when={banner().linkUrl}>
            <Button
              accessibilityLabel={`打开横幅：${banner().title || "插件活动"}`}
              onPress={() => {
                if (!openMarketLink(banner().linkUrl)) {
                  marketNotice.set({ text: "无法打开活动链接", tone: "error" });
                }
              }}
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                zIndex: 2,
                backgroundColor: "transparent",
              }}
              hoverStyle={{ backgroundColor: "rgba(255,255,255,0.04)" }}
            />
          </If>
          <If when={banner().title}>
            <Text
              style={{
                position: "absolute",
                left: 16,
                bottom: 12,
                zIndex: 3,
                fontSize: 16,
                fontWeight: "700",
                color: "#ffffff",
                textShadow: "0 1px 4px rgba(0,0,0,0.55)",
              }}
            >
              {banner().title}
            </Text>
          </If>
          <If when={props.items.length > 1}>
            <View
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 10,
                zIndex: 4,
                flexDirection: "row",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <Each of={props.items} key={(item) => item.id}>
                {(item, index) => {
                  const active = () => index() === currentIndex();
                  return (
                    <Button
                      accessibilityLabel={`切换到第 ${index() + 1} 张横幅`}
                      onPress={() => marketBannerIndex.set(index())}
                      style={{
                        width: 16,
                        height: 16,
                        padding: 0,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: "transparent",
                      }}
                    >
                      <View
                        style={{
                          width: active() ? 18 : 7,
                          height: 7,
                          borderRadius: 999,
                          backgroundColor: active()
                            ? "rgba(255,255,255,0.95)"
                            : "rgba(255,255,255,0.55)",
                        }}
                      />
                    </Button>
                  );
                }}
              </Each>
            </View>
          </If>
        </View>
      )}
    </If>
  );
}

export function CategoryCard(props: {
  item: MarketNavigationItem;
  onPress: () => void;
}) {
  return (
    <Button
      testID={`market-category-${props.item.key}`}
      accessibilityLabel={`${props.item.title} 分类`}
      onPress={props.onPress}
      style={{
        width: "100%",
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 11,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: colors.pluginBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
        boxShadow: colors.cardShadow(),
      }}
      hoverStyle={{
        backgroundColor: colors.controlHover(),
        borderColor: colors.activeBorder(),
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 9,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          backgroundColor: colors.controlBg(),
          backgroundImage: colors.avatarBg(),
          borderWidth: 1,
          borderColor: colors.avatarBorder(),
        }}
      >
        <Text style={{ fontSize: 14, fontWeight: "700", color: colors.primaryText() }}>
          {props.item.title.trim().slice(0, 1).toUpperCase() || "•"}
        </Text>
        <If when={props.item.icon}>
          {(icon) => (
          <Image
            src={icon()}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: 36,
              height: 36,
              borderRadius: 9,
              objectFit: "cover",
            }}
          />
          )}
        </If>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: colors.fg() }}>
          {props.item.title}
        </Text>
        <If when={props.item.showDescription && props.item.description}>
          <Text
            style={{
              fontSize: 11,
              color: colors.secondary(),
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {props.item.description}
          </Text>
        </If>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <If when={props.item.count !== undefined}>
          <Text style={{ fontSize: 12, color: colors.secondary() }}>
            {props.item.count}
          </Text>
        </If>
        <Text style={{ fontSize: 16, color: colors.muted() }}>›</Text>
      </View>
    </Button>
  );
}

export function MarketPluginActionButton(props: {
  plugin: MarketPlugin;
  compact?: boolean;
}) {
  const plugin = () => props.plugin;
  const installed = () => findInstalledPluginForMarket(plugin());
  const update = () => {
    const local = installed();
    if (!local) return false;
    return comparePluginVersions(local.manifest.version || "0.0.0", plugin().version) < 0;
  };
  const downloadState = () => marketDownloadStates()[plugin().name];
  const busyOther = () =>
    !!marketInstallingPlugin() && marketInstallingPlugin() !== plugin().name;
  const unsupported = () => !isMarketPluginSupported(plugin());
  const status = () => downloadState()?.status;

  const onInstall = () => {
    void installMarketPlugin(plugin());
  };
  const onOpen = () => {
    const result = openMarketPlugin(plugin());
    if (!result.ok) {
      marketNotice.set({ text: result.error || "无法打开插件", tone: "error" });
    }
  };
  const onCancel = () => {
    cancelMarketDownload(plugin().name);
  };

  if (status() === "downloading") {
    const progress = downloadState()?.progress;
    return (
      <Button
        accessibilityLabel="取消下载"
        onPress={onCancel}
        style={{
          paddingHorizontal: props.compact ? 9 : 12,
          paddingVertical: props.compact ? 6 : 8,
          borderRadius: props.compact ? 7 : 8,
          backgroundColor: colors.warningSoft(),
          borderWidth: 1,
          borderColor: colors.warningBorder(),
        }}
        hoverStyle={{ backgroundColor: colors.warningSoft() }}
      >
        <Text
          style={{
            fontSize: props.compact ? 10 : 12,
            fontWeight: "600",
            color: colors.warning(),
          }}
        >
          {progress === null || progress === undefined
            ? "取消"
            : `取消 ${progress}%`}
        </Text>
      </Button>
    );
  }

  if (status() === "installing") {
    return (
      <PluginActionButton
        label="安装中…"
        tone="primary"
        small={props.compact}
        disabled
        onPress={() => undefined}
      />
    );
  }

  if (unsupported()) {
    return (
      <PluginActionButton
        label="不支持"
        small={props.compact}
        disabled
        onPress={() => undefined}
      />
    );
  }

  if (installed() && update()) {
    return (
      <PluginActionButton
        testID={`market-update-${plugin().name}`}
        label={props.compact ? "更新" : `更新到 v${plugin().version}`}
        glyph="↑"
        tone="primary"
        small={props.compact}
        disabled={busyOther()}
        onPress={onInstall}
      />
    );
  }

  if (installed()) {
    return (
      <PluginActionButton
        testID={`market-open-${plugin().name}`}
        label={props.compact ? "打开" : "打开插件"}
        glyph="▶"
        tone="primary"
        small={props.compact}
        onPress={onOpen}
      />
    );
  }

  return (
    <PluginActionButton
      testID={`market-install-${plugin().name}`}
      label={props.compact ? "安装" : "安装插件"}
      glyph="↓"
      tone="primary"
      small={props.compact}
      disabled={busyOther()}
      onPress={onInstall}
    />
  );
}

export function MarketPluginCard(props: { plugin: () => MarketPlugin }) {
  const plugin = () => props.plugin();
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderRadius: 12,
        backgroundColor: colors.pluginBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
        boxShadow: colors.cardShadow(),
        minWidth: 0,
      }}
      hoverStyle={{
        backgroundColor: colors.controlHover(),
        borderColor: colors.activeBorder(),
      }}
    >
      <Button
        testID={`market-plugin-${plugin().name}`}
        accessibilityLabel={`${plugin().title} 插件详情`}
        onPress={() => marketSelectedPluginName.set(plugin().name)}
        style={{
          flex: 1,
          minWidth: 0,
          padding: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: "transparent",
        }}
        hoverStyle={{ backgroundColor: "transparent" }}
      >
        <PluginIcon
          src={plugin().logo}
          name={plugin().title || plugin().name}
          size={48}
          radius={10}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text
            style={{
              fontSize: 14,
              fontWeight: "700",
              color: colors.fg(),
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {plugin().title || plugin().name}
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: colors.secondary(),
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {plugin().description || "暂无描述"}
          </Text>
        </View>
      </Button>
      <View style={{ flexShrink: 0 }}>
        <MarketPluginActionButton plugin={plugin()} compact />
      </View>
    </View>
  );
}

export function MarketGrid(props: { plugins: MarketPlugin[] }) {
  return (
    <View
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: 8,
      }}
    >
      <Each of={props.plugins} key={(plugin) => plugin.name}>
        {(plugin) => <MarketPluginCard plugin={plugin} />}
      </Each>
    </View>
  );
}
