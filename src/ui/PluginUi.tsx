import { Image, Text, View } from "nsh";
import { Button, Tooltip } from "nsh/base";
import type { JSX } from "nsh/types";
import type { InstalledPlugin } from "../types";
import { colors } from "../core/theme";

type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";
type ActionTone = "primary" | "secondary" | "ghost" | "danger" | "warning";

function badgePalette(tone: BadgeTone): {
  background: string;
  border: string;
  text: string;
} {
  if (tone === "primary") {
    return {
      background: colors.primarySoft(),
      border: colors.activeBorder(),
      text: colors.primaryText(),
    };
  }
  if (tone === "success") {
    return {
      background: colors.successSoft(),
      border: colors.successBorder(),
      text: colors.success(),
    };
  }
  if (tone === "warning") {
    return {
      background: colors.warningSoft(),
      border: colors.warningBorder(),
      text: colors.warning(),
    };
  }
  if (tone === "danger") {
    return {
      background: colors.dangerSoft(),
      border: colors.dangerBorder(),
      text: colors.danger(),
    };
  }
  return {
    background: colors.badgeBg(),
    border: colors.controlBorder(),
    text: colors.secondary(),
  };
}

function actionPalette(tone: ActionTone): {
  background: string;
  hover: string;
  border: string;
  text: string;
} {
  if (tone === "primary") {
    return {
      background: colors.primarySoft(),
      hover: colors.activeBg(),
      border: colors.activeBorder(),
      text: colors.primaryText(),
    };
  }
  if (tone === "danger") {
    return {
      background: colors.dangerSoft(),
      hover: colors.dangerSoft(),
      border: colors.dangerBorder(),
      text: colors.danger(),
    };
  }
  if (tone === "warning") {
    return {
      background: colors.warningSoft(),
      hover: colors.warningSoft(),
      border: colors.warningBorder(),
      text: colors.warning(),
    };
  }
  if (tone === "ghost") {
    return {
      background: "transparent",
      hover: colors.controlHover(),
      border: "transparent",
      text: colors.secondary(),
    };
  }
  return {
    background: colors.controlBg(),
    hover: colors.controlHover(),
    border: colors.controlBorder(),
    text: colors.secondary(),
  };
}

export function PluginIcon(props: {
  src?: string;
  name: string;
  size?: number;
  radius?: number;
  dimmed?: boolean;
}) {
  const size = props.size ?? 44;
  const radius = props.radius ?? 10;
  const fallback = () => props.name.trim().slice(0, 1).toUpperCase() || "🧩";
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backgroundColor: colors.controlBg(),
        backgroundImage: colors.avatarBg(),
        borderWidth: 1,
        borderColor: colors.avatarBorder(),
        opacity: props.dimmed ? 0.62 : 1,
      }}
    >
      <Text
        style={{
          fontSize: Math.max(14, Math.round(size * 0.38)),
          fontWeight: "700",
          color: colors.primaryText(),
        }}
      >
        {fallback()}
      </Text>
      <If when={props.src}>
        {(source) => (
          <Image
            src={source()}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: size,
              height: size,
              borderRadius: radius,
              objectFit: "cover",
            }}
          />
        )}
      </If>
    </View>
  );
}

export function Badge(props: {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
}) {
  const palette = () => badgePalette(props.tone || "neutral");
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 5,
        backgroundColor: palette().background,
        borderWidth: 1,
        borderColor: palette().border,
      }}
    >
      <If when={props.dot}>
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: palette().text,
            animationName: props.pulse ? "pulse" : undefined,
            animationDuration: 1400,
          }}
        />
      </If>
      <Text style={{ fontSize: 10, fontWeight: "600", color: palette().text }}>
        {props.label}
      </Text>
    </View>
  );
}

export function HintTooltip(props: { label: string }) {
  return (
    <Tooltip
      style={{
        paddingHorizontal: 7,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: colors.popoverBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
        boxShadow: colors.popoverShadow(),
      }}
    >
      <Text style={{ fontSize: 11, color: colors.fg() }}>{props.label}</Text>
    </Tooltip>
  );
}

export function IconButton(props: {
  glyph: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "default" | "primary" | "warning" | "danger";
  size?: number;
  testID?: string;
}) {
  const size = props.size ?? 30;
  const tone = props.tone || "default";
  const color = () => {
    if (tone === "primary") return colors.primaryText();
    if (tone === "warning") return colors.warning();
    if (tone === "danger") return colors.danger();
    return colors.secondary();
  };
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.label}
      disabled={props.disabled}
      onPress={props.onPress}
      tooltip={<HintTooltip label={props.label} />}
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "transparent",
        borderWidth: 1,
        borderColor: "transparent",
        opacity: props.disabled ? 0.35 : 1,
      }}
      hoverStyle={{
        backgroundColor: colors.controlHover(),
        borderColor: colors.controlBorder(),
      }}
      activeStyle={{ backgroundColor: colors.controlBg() }}
    >
      <Text style={{ fontSize: 13, fontWeight: "700", color: color() }}>
        {props.glyph}
      </Text>
    </Button>
  );
}

export function PluginActionButton(props: {
  label: string;
  onPress: () => void;
  tone?: ActionTone;
  disabled?: boolean;
  glyph?: string;
  small?: boolean;
  testID?: string;
}) {
  const palette = () => actionPalette(props.tone || "secondary");
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.label}
      disabled={props.disabled}
      onPress={props.onPress}
      style={{
        paddingHorizontal: props.small ? 9 : 12,
        paddingVertical: props.small ? 5 : 7,
        borderRadius: props.small ? 7 : 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: palette().background,
        borderWidth: 1,
        borderColor: palette().border,
        opacity: props.disabled ? 0.45 : 1,
      }}
      hoverStyle={{
        backgroundColor: palette().hover,
        borderColor: palette().border,
      }}
    >
      <If when={props.glyph}>
        <Text style={{ fontSize: props.small ? 10 : 11, fontWeight: "700", color: palette().text }}>
          {props.glyph}
        </Text>
      </If>
      <Text
        style={{
          fontSize: props.small ? 11 : 12,
          fontWeight: "600",
          color: palette().text,
        }}
      >
        {props.label}
      </Text>
    </Button>
  );
}

export function BackBar(props: {
  label: string;
  onPress: () => void;
  trailing?: JSX.Element;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      <PluginActionButton
        label={props.label}
        glyph="‹"
        tone="ghost"
        onPress={props.onPress}
      />
      <If when={props.trailing}>{props.trailing}</If>
    </View>
  );
}

export function SectionHeader(props: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  actionGlyph?: string;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        paddingHorizontal: 2,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: colors.fg() }}>
          {props.title}
        </Text>
        <If when={props.subtitle}>
          <Text style={{ fontSize: 11, color: colors.secondary() }}>{props.subtitle}</Text>
        </If>
      </View>
      <If when={props.actionLabel}>
        <PluginActionButton
          label={props.actionLabel || ""}
          glyph={props.actionGlyph}
          tone="ghost"
          small
          disabled={props.actionDisabled}
          onPress={props.onAction || (() => undefined)}
        />
      </If>
    </View>
  );
}

function noticePalette(tone: "info" | "ok" | "error"): {
  background: string;
  border: string;
  text: string;
} {
  if (tone === "ok") {
    return {
      background: colors.successSoft(),
      border: colors.successBorder(),
      text: colors.success(),
    };
  }
  if (tone === "error") {
    return {
      background: colors.dangerSoft(),
      border: colors.dangerBorder(),
      text: colors.danger(),
    };
  }
  return {
    background: colors.primarySoft(),
    border: colors.activeBorder(),
    text: colors.primaryText(),
  };
}

export function NoticeBanner(props: {
  text: string;
  tone: "info" | "ok" | "error";
  onDismiss: () => void;
}) {
  const palette = () => noticePalette(props.tone);
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        backgroundColor: palette().background,
        borderWidth: 1,
        borderColor: palette().border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      <Text style={{ flex: 1, fontSize: 11, color: palette().text }}>
        {props.text}
      </Text>
      <Button
        accessibilityLabel="关闭提示"
        onPress={props.onDismiss}
        style={{ paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 }}
        hoverStyle={{ backgroundColor: colors.controlHover() }}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: palette().text }}>
          ×
        </Text>
      </Button>
    </View>
  );
}

export function EmptyState(props: {
  glyph: string;
  title: string;
  desc?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View
      style={{
        paddingVertical: 42,
        paddingHorizontal: 20,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: 14,
        backgroundColor: colors.controlBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
      }}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 16,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.pluginBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
      >
        <Text style={{ fontSize: 22, color: colors.muted() }}>{props.glyph}</Text>
      </View>
      <Text style={{ fontSize: 15, fontWeight: "600", color: colors.fg() }}>
        {props.title}
      </Text>
      <If when={props.desc}>
        <Text style={{ fontSize: 12, color: colors.secondary(), textAlign: "center" }}>
          {props.desc}
        </Text>
      </If>
      <If when={props.actionLabel}>
        <View style={{ marginTop: 4 }}>
          <PluginActionButton
            label={props.actionLabel || ""}
            tone="primary"
            onPress={props.onAction || (() => undefined)}
          />
        </View>
      </If>
    </View>
  );
}

export function InfoTile(props: { label: string; value: string }) {
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 3,
        borderRadius: 9,
        backgroundColor: colors.pluginBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
      }}
    >
      <Text style={{ fontSize: 10, color: colors.muted() }}>{props.label}</Text>
      <Text
        style={{
          fontSize: 12,
          fontWeight: "500",
          color: colors.fg(),
          numberOfLines: 1,
          textOverflow: "ellipsis",
        }}
      >
        {props.value}
      </Text>
    </View>
  );
}

export function InfoGrid(props: { children?: JSX.Element }) {
  return (
    <View
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: 8,
      }}
    >
      {props.children}
    </View>
  );
}

export function pluginDisplayName(plugin: InstalledPlugin): string {
  return (
    plugin.manifest.pluginName ||
    plugin.manifest.title ||
    plugin.manifest.name ||
    plugin.id
  );
}

export function formatPluginSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatPluginCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 10000) return `${(count / 10000).toFixed(1)} 万`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(Math.round(count));
}

export function formatPluginDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "—";
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
