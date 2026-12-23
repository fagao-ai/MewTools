import { effect, Text, View } from "nsh";
import { Input } from "nsh/base";
import type { MarketStorefrontSection } from "../types";
import { colors } from "../core/theme";
import {
  ensureMarketCatalog,
  marketError,
  marketLoading,
  marketNotice,
  marketPlugins,
  marketStorefront,
  refreshMarketRecommendations,
  searchMarketPlugins,
} from "../core/plugin_market";
import {
  EmptyState,
  NoticeBanner,
  PluginActionButton,
  SectionHeader,
} from "./PluginUi";
import {
  BannerCarousel,
  CategoryCard,
  MarketGrid,
  MarketSkeleton,
} from "./PluginMarketCards";
import {
  MarketCategoryDetail,
  MarketPluginDetail,
} from "./PluginMarketDetail";
import {
  marketCategoryKey,
  marketQuery,
  marketSelectedPluginName,
  showMarketCategory,
} from "./plugin_ui_state";

function MarketNotice() {
  return (
    <If when={marketNotice()}>
      {(notice) => (
        <NoticeBanner
          text={notice().text}
          tone={notice().tone}
          onDismiss={() => marketNotice.set(null)}
        />
      )}
    </If>
  );
}

function MarketSection(props: { section: () => MarketStorefrontSection }) {
  const section = () => props.section();
  return (
    <View style={{ gap: 10 }}>
      <If when={section().type === "banner"}>
        <BannerCarousel items={section().items || []} />
      </If>
      <If when={section().type === "navigation"}>
        <View style={{ gap: 10 }}>
          <If when={section().title}>
            <SectionHeader title={section().title || ""} />
          </If>
          <View
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 8,
            }}
          >
            <Each of={section().categories || []} key={(category) => category.key}>
              {(category) => (
                <CategoryCard
                  item={category()}
                  onPress={() => showMarketCategory(category().key)}
                />
              )}
            </Each>
          </View>
        </View>
      </If>
      <If when={section().type === "fixed" || section().type === "random"}>
        <View style={{ gap: 10 }}>
          <SectionHeader
            title={
              section().title ||
              (section().type === "random" ? "探索发现" : "插件推荐")
            }
            actionLabel={section().type === "random" ? "换一批" : undefined}
            actionGlyph="↻"
            actionDisabled={marketLoading()}
            onAction={() => void refreshMarketRecommendations()}
          />
          <MarketGrid plugins={section().plugins || []} />
        </View>
      </If>
    </View>
  );
}

function MarketHome() {
  const queryText = () => marketQuery().trim();
  const results = () => searchMarketPlugins(queryText());
  const storefront = () => marketStorefront();
  const hasData = () => !!storefront() && marketPlugins().length > 0;

  return (
    <View style={{ gap: 16 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <View
          style={{
            flex: 1,
            height: 36,
            paddingHorizontal: 11,
            borderRadius: 9,
            justifyContent: "center",
            backgroundColor: colors.pluginBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Input
            testID="plugin-market-search"
            value={marketQuery()}
            placeholder="搜索插件市场..."
            onChange={(event) => marketQuery.set(event.value)}
            style={{
              height: 32,
              fontSize: 12,
              color: colors.fg(),
              backgroundColor: "transparent",
              placeholderColor: colors.muted(),
            }}
          />
        </View>
        <PluginActionButton
          label={marketLoading() ? "刷新中" : "刷新市场"}
          glyph="↻"
          small
          disabled={marketLoading()}
          onPress={() => void ensureMarketCatalog(true)}
          testID="plugin-market-refresh"
        />
      </View>

      <MarketNotice />

      <If when={marketLoading() && !hasData()}>
        <MarketSkeleton />
      </If>

      <If when={!marketLoading() && !!marketError() && !hasData()}>
        <EmptyState
          glyph="!"
          title="插件市场加载失败"
          desc={marketError()}
          actionLabel="重试"
          onAction={() => void ensureMarketCatalog(true)}
        />
      </If>

      <If when={hasData() && !!marketError()}>
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 9,
            backgroundColor: colors.warningSoft(),
            borderWidth: 1,
            borderColor: colors.warningBorder(),
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <Text style={{ flex: 1, fontSize: 11, color: colors.warning() }}>
            {marketError()}
          </Text>
          <PluginActionButton
            label="重试"
            small
            tone="warning"
            onPress={() => void ensureMarketCatalog(true)}
          />
        </View>
      </If>

      <If when={queryText().length > 0 && hasData()}>
        <View style={{ gap: 10 }}>
          <If when={results().length > 0}>
            <SectionHeader
              title={`搜索结果 (${results().length})`}
              subtitle={`关键词：${queryText()}`}
            />
            <MarketGrid plugins={results()} />
          </If>
          <If when={results().length === 0}>
            <EmptyState
              glyph="⌕"
              title="未找到匹配的插件"
              desc="换个关键词试试，或刷新市场数据。"
              actionLabel="刷新市场"
              onAction={() => void ensureMarketCatalog(true)}
            />
          </If>
        </View>
      </If>

      <If when={queryText().length === 0 && hasData()}>
        <View style={{ gap: 20 }}>
          <Each of={storefront()?.sections || []} key={(section) => section.key}>
            {(section) => <MarketSection section={section} />}
          </Each>
        </View>
      </If>

      <If when={!marketLoading() && !marketError() && !hasData()}>
        <EmptyState
          glyph="🧩"
          title="暂无插件"
          desc="插件市场暂时没有返回可用插件。"
          actionLabel="重新加载"
          onAction={() => void ensureMarketCatalog(true)}
        />
      </If>
    </View>
  );
}

export function PluginMarketTab() {
  effect(() => {
    const timer = setTimeout(() => {
      void ensureMarketCatalog();
    }, 0);
    return () => clearTimeout(timer);
  });

  const selected = () => {
    const name = marketSelectedPluginName();
    return name ? marketPlugins().find((plugin) => plugin.name === name) : undefined;
  };
  const category = () => {
    const key = marketCategoryKey();
    return key ? marketStorefront()?.categories[key] : undefined;
  };

  return (
    <View style={{ gap: 14 }}>
      <If when={selected()}>
        {(plugin) => <MarketPluginDetail plugin={plugin} />}
      </If>
      <If when={!selected()}>
        <If when={category()}>
          {(current) => <MarketCategoryDetail category={current} />}
        </If>
        <If when={!category()}>
          <MarketHome />
        </If>
      </If>
    </View>
  );
}
