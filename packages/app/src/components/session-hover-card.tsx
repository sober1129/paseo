import { SessionColorDots, useSessionTitleStyle } from "@/home-overview/session-colors";
import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { Pressable, Text, View, type GestureResponderEvent } from "react-native";
import { Folder, Globe, Mail, MailOpen, Star, StarOff, X } from "lucide-react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useSessionStore } from "@/stores/session-store";
import { Button } from "@/components/ui/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  useHoverCardClose,
} from "@/components/ui/hover-card";
import { EditingTextInput, type EditingTextInputHandle } from "@/components/ui/text-input";
import { isWeb } from "@/constants/platform";

interface SessionHoverCardProps {
  agentId?: string;
  title: string;
  serverId: string;
  hostLabel: string;
  workspaceId?: string | null;
  cwd?: string;
  lastActivityAt?: Date;
  disabled?: boolean;
  trigger?: "hover" | "contextMenu";
  /** Inline rename: double-click the name and press Enter to save. */
  onRename?: (value: string) => Promise<void> | void;
  isUnread?: boolean;
  onToggleUnread?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}

export function SessionHoverCard({
  children,
  disabled,
  trigger = "hover",
  ...details
}: PropsWithChildren<SessionHoverCardProps>) {
  return (
    <HoverCard disabled={disabled} trigger={trigger}>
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

function SessionHoverTitle({
  title,
  titleStyle,
  onRename,
}: {
  title: string;
  titleStyle: ReturnType<typeof useSessionTitleStyle>;
  onRename?: (value: string) => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<EditingTextInputHandle>(null);

  useEffect(() => {
    if (!editing) setDraft(title);
  }, [title, editing]);

  useEffect(() => {
    if (!editing) return;
    const timeout = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelection({ start: 0, end: title.length });
    }, 30);
    return () => clearTimeout(timeout);
  }, [editing, title]);

  const startEditing = useCallback(() => {
    if (!onRename) return;
    setError(null);
    setDraft(title);
    setEditing(true);
  }, [onRename, title]);
  const cancel = useCallback(() => {
    if (pending) return;
    setEditing(false);
    setError(null);
  }, [pending]);
  const submit = useCallback(async () => {
    if (!onRename || pending) return;
    const value = draft.trim();
    if (!value) {
      setError(t("common.errors.nameRequired"));
      return;
    }
    if (value === title) {
      setEditing(false);
      return;
    }
    try {
      setPending(true);
      await onRename(value);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("common.errors.unableToSave"));
    } finally {
      setPending(false);
    }
  }, [onRename, pending, draft, title, t]);
  const handleSubmit = useCallback(() => {
    void submit();
  }, [submit]);
  const handleKeyPress = useCallback(
    (event: { nativeEvent: { key: string } }) => {
      if (event.nativeEvent.key === "Escape") cancel();
    },
    [cancel],
  );
  const handleChange = useCallback((value: string) => {
    setDraft(value);
    setError(null);
  }, []);
  const handleTitlePress = useCallback(
    (event: GestureResponderEvent) => {
      if (isWeb && "detail" in event.nativeEvent && event.nativeEvent.detail === 2) {
        startEditing();
      }
    },
    [startEditing],
  );

  if (editing) {
    return (
      <View style={styles.titleEditor}>
        <EditingTextInput
          ref={inputRef}
          initialValue={title}
          editable={!pending}
          maxLength={200}
          onChangeText={handleChange}
          onSubmitEditing={handleSubmit}
          onKeyPress={handleKeyPress}
          onBlur={cancel}
          accessibilityLabel={t("workspace.tabs.menu.renameAgent")}
          testID="sidebar-session-hover-title-input"
          style={styles.titleInput}
        />
        {error ? (
          <Text accessibilityRole="alert" style={styles.titleError}>
            {error}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.titleRow}>
      <Pressable
        onPress={handleTitlePress}
        accessibilityLabel={title}
        testID="sidebar-session-hover-title"
        style={styles.titlePressable}
      >
        <Text numberOfLines={2} style={[styles.cardTitle, titleStyle]}>
          {title}
        </Text>
      </Pressable>
    </View>
  );
}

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
  isFavorite = false,
  onToggleFavorite,
  onRemove,
  removeLabel,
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
        <SessionHoverTitle title={title} titleStyle={titleStyle} onRename={onRename} />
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
      {agentId ? <SessionColorDots serverId={serverId} agentId={agentId} /> : null}
      <SessionHoverActions
        isUnread={isUnread}
        onToggleUnread={onToggleUnread}
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        onRemove={onRemove}
        removeLabel={removeLabel}
      />
    </>
  );
}

function SessionHoverActions({
  isUnread,
  onToggleUnread,
  isFavorite,
  onToggleFavorite,
  onRemove,
  removeLabel,
}: {
  isUnread: boolean;
  onToggleUnread?: () => void;
  isFavorite: boolean;
  onToggleFavorite?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const { t } = useTranslation();
  const closeCard = useHoverCardClose();
  const handleRemove = useCallback(() => {
    onRemove?.();
    closeCard?.();
  }, [closeCard, onRemove]);
  if (!onToggleUnread && !onToggleFavorite && !onRemove) return null;
  const unreadLabel = t(isUnread ? "homeOverview.markRead" : "homeOverview.markUnread");
  const favoriteLabel = t(isFavorite ? "homeOverview.removeFavorite" : "homeOverview.addFavorite");
  return (
    <View style={styles.cardActions} testID="sidebar-session-hover-actions">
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
      ) : (
        <View />
      )}
      <View style={styles.cardTrailingActions}>
        {onToggleFavorite ? (
          <Button
            size="xs"
            variant={isFavorite ? "secondary" : "ghost"}
            leftIcon={isFavorite ? StarOff : Star}
            onPress={onToggleFavorite}
            accessibilityLabel={favoriteLabel}
            testID="sidebar-session-hover-favorite"
          >
            {favoriteLabel}
          </Button>
        ) : null}
        {onRemove ? (
          <Button
            size="xs"
            variant="ghost"
            leftIcon={X}
            onPress={handleRemove}
            accessibilityLabel={removeLabel}
            testID="sidebar-session-hover-remove"
          >
            {removeLabel}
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
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
  },
  titlePressable: { flexShrink: 1, minWidth: 0 },
  titleEditor: { flex: 1, minWidth: 0, gap: theme.spacing[1] },
  titleInput: {
    minWidth: 0,
    paddingVertical: 2,
    paddingHorizontal: theme.spacing[2],
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
    backgroundColor: theme.colors.surface2,
    borderWidth: 1,
    borderColor: theme.colors.borderAccent,
    borderRadius: theme.borderRadius.md,
  },
  titleError: { color: theme.colors.palette.red[500], fontSize: theme.fontSize.sm },
  cardTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
  },
  cardTime: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm, flexShrink: 0 },
  cardInfo: { flexDirection: "row", alignItems: "center", gap: theme.spacing[2] },
  cardText: { flex: 1, minWidth: 0, color: theme.colors.foreground, fontSize: theme.fontSize.base },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
    marginTop: theme.spacing[1],
    paddingTop: theme.spacing[2],
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  cardTrailingActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
  },
}));
