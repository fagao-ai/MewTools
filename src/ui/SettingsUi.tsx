import { Text, View } from "nsh";
import { Button } from "nsh/base";
import type { JSX } from "nsh/types";
import { colors } from "../core/theme";

export function Card(props: { children?: JSX.Element }) {
  return (
    <View
      style={{
        padding: 16,
        gap: 12,
        borderRadius: 12,
        backgroundColor: colors.controlBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
      }}
    >
      {props.children}
    </View>
  );
}

export function SectionTitle(props: { title: string; desc?: string }) {
  return (
    <View style={{ gap: 3 }}>
      <Text style={{ fontSize: 14, fontWeight: "600", color: colors.fg() }}>{props.title}</Text>
      <If when={props.desc}>
        <Text style={{ fontSize: 11, color: colors.secondary() }}>{props.desc}</Text>
      </If>
    </View>
  );
}

export function PillButton(props: {
  label: string;
  onPress: () => void;
  tone?: "default" | "primary" | "danger";
  selected?: boolean;
  disabled?: boolean;
}) {
  const tone = props.tone || "default";
  const accent = tone === "primary" || props.selected === true;
  return (
    <Button
      disabled={props.disabled}
      selected={props.selected}
      onPress={props.onPress}
      style={{
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: accent ? colors.primarySoft() : colors.controlBg(),
        borderWidth: 1,
        borderColor: accent ? colors.activeBorder() : colors.controlBorder(),
        opacity: props.disabled ? 0.45 : 1,
      }}
    >
      <Text
        style={{
          fontSize: 11,
          fontWeight: "600",
          color: accent
            ? colors.primaryText()
            : tone === "danger"
              ? colors.warning()
              : colors.secondary(),
        }}
      >
        {props.label}
      </Text>
    </Button>
  );
}
