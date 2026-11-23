import type { AgentFeature } from "@getpaseo/protocol/agent-types";
import { Zap } from "lucide-react-native";
import { useUnistyles } from "react-native-unistyles";
import { isFeatureActive } from "./utils";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

export function ComposerToolbarGlyph({ children, size }: { children: ReactNode; size: number }) {
  return (
    <View
      style={size >= 20 ? styles.native : styles.web}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {children}
    </View>
  );
}

export function ComposerSpeedGlyph({
  speed,
  indicator = false,
}: {
  speed?: AgentFeature;
  indicator?: boolean;
}) {
  const { theme } = useUnistyles();
  const active = speed && isFeatureActive(speed);
  if (indicator && !active) return null;
  const accent = theme.colors.palette.blue[400];
  return (
    <Zap
      size={indicator ? 14 : 16}
      color={active ? accent : theme.colors.foregroundMuted}
      fill={active ? accent : "none"}
    />
  );
}

const styles = StyleSheet.create({
  web: {
    width: 16,
    height: 16,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  native: {
    width: 20,
    height: 20,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
