import { SessionColorDots, useSessionTitleStyle } from "@/home-overview/session-colors";
import type { PropsWithChildren } from "react";
import { Text, View } from "react-native";
import { Folder, Globe, Mail, MailOpen, Pencil } from "lucide-react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useSessionStore } from "@/stores/session-store";
import { Button } from "@/components/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";

interface SessionHoverCardProps {
  agentId?: string;
  title: string;
  serverId: string;
  hostLabel: string;
  workspaceId?: string | null;
  cwd?: string;
  lastActivityAt?: Date;
  disabled?: boolean;
  onRename?: () => void;
  isUnread?: boolean;
  onToggleUnread?: () => void;
}

export function SessionHoverCard({
  children,
  disabled,
  ...details
}: PropsWithChildren<SessionHoverCardProps>) {
  return (
    <HoverCard disabled={disabled}>
      <HoverCardTrigger>{children}</HoverCardTrigger>
      <HoverCardContent
        placement="right"
        alignment="start"
        style={styles.sessionCard}
        testID="sidebar-session-hover-card"
      >
        <SessionHoverDetails {...details} />
      </HoverCardContent>
    </HoverCard>
  );
}

const ThemedFolder = withUnistyles(Folder);
const ThemedGlobe = withUnistyles(Globe);
const cardIconColor = (theme: import("@/styles/theme").Theme) => ({
  color: theme.colors.foregroundMuted,
});

function SessionHoverDetails({
  agentId,
  title,
  serverId,
  hostLabel,
  workspaceId,
  cwd,
  lastActivityAt: activityOverride,
  onRename,
  isUnread = false,
  onToggleUnread,
}: SessionHoverCardProps) {
  const { t, i18n } = useTranslation();
  const titleStyle = useSessionTitleStyle(serverId, agentId);
  const agent = useSessionStore((state) => state.sessions[serverId]?.agents.get(agentId ?? ""));
  const lastActivityAt = activityOverride ?? agent?.lastActivityAt;
  const workspace = useSessionStore((state) =>
    state.sessions[serverId]?.workspaces.get(agent?.workspaceId ?? workspaceId ?? ""),
  );
  const workspaceName =
    workspace?.projectCustomName ||
    workspace?.projectDisplayName ||
    workspace?.name ||
    cwd ||
    agent?.cwd;
  return (
    <>
      <View style={styles.cardHeading}>
        <Text style={[styles.cardTitle, titleStyle]}>{title}</Text>
        {lastActivityAt && (
          <Text
            style={styles.cardTime}
            accessibilityLabel={`${t("homeOverview.lastActivity")}: ${lastActivityAt.toLocaleString(i18n.language)}`}
          >
            {lastActivityAt.toLocaleString(i18n.language, {
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        )}
      </View>
      <View style={styles.cardInfo}>
        <ThemedFolder size={16} uniProps={cardIconColor} />
        <Text style={styles.cardText}>{workspaceName}</Text>
      </View>
      <View style={styles.cardInfo}>
        <ThemedGlobe size={16} uniProps={cardIconColor} />
        <Text style={styles.cardText}>{hostLabel}</Text>
      </View>
      <SessionHoverFooter
        serverId={serverId}
        agentId={agentId}
        onRename={onRename}
        isUnread={isUnread}
        onToggleUnread={onToggleUnread}
      />
    </>
  );
}

function SessionHoverFooter({
  serverId,
  agentId,
  onRename,
  isUnread,
  onToggleUnread,
}: {
  serverId: string;
  agentId?: string;
  onRename?: () => void;
  isUnread: boolean;
  onToggleUnread?: () => void;
}) {
  const { t } = useTranslation();
  if (!agentId && !onRename && !onToggleUnread) return null;
  const unreadLabel = t(isUnread ? "homeOverview.markRead" : "homeOverview.markUnread");
  return (
    <View style={styles.cardFooter}>
      {agentId ? <SessionColorDots serverId={serverId} agentId={agentId} /> : <View />}
      <View style={styles.cardActions}>
        {onToggleUnread ? (
          <Button
            size="xs"
            variant="ghost"
            leftIcon={isUnread ? MailOpen : Mail}
            onPress={onToggleUnread}
            accessibilityLabel={unreadLabel}
            testID="sidebar-session-hover-unread"
          >
            {unreadLabel}
          </Button>
        ) : null}
        {onRename ? (
          <Button
            size="xs"
            variant="ghost"
            leftIcon={Pencil}
            onPress={onRename}
            accessibilityLabel={t("workspace.tabs.menu.rename")}
            testID="sidebar-session-hover-rename"
          >
            {t("workspace.tabs.menu.rename")}
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  sessionCard: {
    width: 380,
    maxWidth: "90%",
    padding: theme.spacing[3],
    gap: theme.spacing[2],
    backgroundColor: theme.colors.surface1,
    borderWidth: 1,
    borderColor: theme.colors.borderAccent,
    borderRadius: theme.borderRadius.lg,
  },
  cardHeading: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing[3] },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
  },
  cardTime: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm, flexShrink: 0 },
  cardInfo: { flexDirection: "row", alignItems: "center", gap: theme.spacing[2] },
  cardText: { flex: 1, minWidth: 0, color: theme.colors.foreground, fontSize: theme.fontSize.base },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
  },
  cardActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
  },
}));
