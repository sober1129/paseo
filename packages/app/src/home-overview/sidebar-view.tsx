import { useSessionTitleStyle } from "./session-colors";
import { FavoriteButton, useFavorites } from "./favorites";
import { favoriteKey, type Favorite } from "@/hosts/shared-favorites";
import { Button } from "@/components/ui/button";
import { AdaptiveRenameModal } from "@/components/rename-modal";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { isNative, isWeb } from "@/constants/platform";
import { Mail, MailOpen, Pencil, X } from "lucide-react-native";
import { SessionHoverCard } from "@/components/session-hover-card";
import { useDismissedSessions } from "./sidebar-dismissed";
import { useUnreadSessions } from "./sidebar-unread";
import { ResizeHandle } from "@/components/resize-handle";
import { resolveActiveSessionHeight, useActiveSessionHeight } from "./sidebar-height";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { useStableEvent } from "@/hooks/use-stable-event";
import {
  AppState,
  FlatList,
  SectionList,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { groupSessionsByDate, recentSessions, type HomeSession } from "./model";

export function ActiveSessionSidebarView({
  sessions,
  favorites = [],
  favoritesError = null,
  selectedKey = null,
  loading,
  openSession,
  compact = false,
  onBeforeNavigate,
}: {
  sessions: readonly HomeSession[];
  favorites?: readonly Favorite[];
  favoritesError?: string | null;
  selectedKey?: string | null;
  loading: boolean;
  compact?: boolean;
  onBeforeNavigate?: () => void;
  openSession(serverId: string, agentId: string): void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"recent" | "favorites">("recent");
  const recentTabState = useMemo(() => ({ selected: tab === "recent" }), [tab]);
  const favoritesTabState = useMemo(() => ({ selected: tab === "favorites" }), [tab]);
  const showRecent = useStableEvent(() => setTab("recent"));
  const showFavorites = useStableEvent(() => {
    setTab("favorites");
    void useFavorites.getState().refresh();
  });
  const { height: windowHeight } = useWindowDimensions();
  const savedHeight = useActiveSessionHeight((state) => state.height);
  const saveHeight = useActiveSessionHeight((state) => state.setHeight);
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);
  const sectionHeight = resolveActiveSessionHeight(previewHeight ?? savedHeight, windowHeight);
  const splitSizes = useMemo(
    () => [sectionHeight / windowHeight, 1 - sectionHeight / windowHeight],
    [sectionHeight, windowHeight],
  );
  const previewResize = useStableEvent((_groupId: string, sizes: number[]) => {
    setPreviewHeight(resolveActiveSessionHeight(sizes[0]! * windowHeight, windowHeight));
  });
  const commitResize = useStableEvent((_groupId: string, sizes: number[]) => {
    saveHeight(resolveActiveSessionHeight(sizes[0]! * windowHeight, windowHeight));
    setPreviewHeight(null);
  });
  const sectionStyle = useMemo(
    () => [
      styles.section,
      compact ? styles.compactSection : { height: sectionHeight, maxHeight: sectionHeight },
    ],
    [compact, sectionHeight],
  );
  const [signalFilter, setSignalFilter] = useState<DisplayStatus | null>(null);
  const toggleSignal = useStableEvent((state: DisplayStatus) => {
    setSignalFilter((current) =>
      current !== null && signalGroup(current) === signalGroup(state) ? null : state,
    );
  });
  const clearSignal = useStableEvent(() => setSignalFilter(null));
  const [day, setDay] = useState(() => new Date().toDateString());
  const dismissals = useDismissedSessions();
  const unreadKeys = useUnreadSessions((state) => state.unread);
  const dismissSession = useStableEvent((key: string) => {
    const session = sessions.find((row) => sessionKey(row) === key);
    dismissals.dismiss(day, key, session?.agent.lastActivityAt.getTime() ?? 0);
  });
  useEffect(() => {
    if (dismissals.day !== day || dismissals.hidden.length === 0) return;
    const keys = sessions
      .filter((row) => {
        const key = sessionKey(row);
        if (!dismissals.hidden.includes(key)) return false;
        const previous = dismissals.activityAtDismissal?.[key];
        return previous === undefined
          ? row.state === "running" || row.state === "starting"
          : row.agent.lastActivityAt.getTime() > previous;
      })
      .map(sessionKey);
    if (keys.length) dismissals.restore(keys);
  }, [day, dismissals, sessions]);
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const refreshDay = () => setDay(new Date().toDateString());
    const timer = setTimeout(refreshDay, midnight.getTime() - now.getTime() + 50);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshDay();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [day]);
  const favoriteKeys = useMemo(() => new Set(favorites.map(favoriteKey)), [favorites]);
  const missingFavorites = useMemo(
    () =>
      favorites.filter(
        (entry) => !sessions.some((session) => sessionKey(session) === favoriteKey(entry)),
      ),
    [favorites, sessions],
  );
  const visibleSessions = useMemo(() => {
    const filtered = sessions.filter((row) => {
      const included =
        tab === "favorites"
          ? favoriteKeys.has(sessionKey(row))
          : !(dismissals.day === day && dismissals.hidden.includes(sessionKey(row)));
      const displayState = resolveDisplayState(row, unreadKeys.includes(sessionKey(row)));
      return (
        included &&
        (signalFilter === null || signalGroup(displayState) === signalGroup(signalFilter))
      );
    });
    return tab === "recent"
      ? recentSessions(filtered)
      : filtered.sort(
          (a, b) => b.agent.lastActivityAt.getTime() - a.agent.lastActivityAt.getTime(),
        );
  }, [signalFilter, dismissals, day, tab, sessions, favoriteKeys, unreadKeys]);
  const empty = useMemo(() => {
    let message = t(tab === "favorites" ? "homeOverview.favoritesEmpty" : "homeOverview.empty");
    if (tab === "favorites" && missingFavorites.length) return null;
    if (loading) message = t("homeOverview.loading");
    return <Text style={styles.empty}>{message}</Text>;
  }, [loading, t, tab, missingFavorites.length]);
  const unavailableFavorites = useMemo(
    () =>
      tab === "favorites" ? (
        <View>
          {missingFavorites.map((entry) => (
            <UnavailableFavorite key={favoriteKey(entry)} entry={entry} />
          ))}
        </View>
      ) : null,
    [tab, missingFavorites],
  );
  const handleOpenSession = useStableEvent((serverId: string, agentId: string) => {
    onBeforeNavigate?.();
    openSession(serverId, agentId);
  });
  const renderItem = useStableEvent(({ item }: { item: HomeSession }) => (
    <ActiveSessionRow
      item={item}
      selected={sessionKey(item) === selectedKey}
      favoriteMode={tab === "favorites"}
      isFavorite={favoriteKeys.has(sessionKey(item))}
      compact={compact}
      openSession={handleOpenSession}
      toggleSignal={toggleSignal}
      signalFilter={signalFilter}
      dismissSession={dismissSession}
    />
  ));
  return (
    <View style={sectionStyle} testID="sidebar-cross-host-active">
      <View style={styles.heading}>
        <View style={styles.tabs} accessibilityRole="tablist">
          <Pressable
            accessibilityRole="tab"
            accessibilityState={recentTabState}
            testID="sidebar-tab-recent"
            onPress={showRecent}
            style={[styles.tab, tab === "recent" && styles.tabSelected]}
          >
            <Text style={styles.label}>{t("homeOverview.recent")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={favoritesTabState}
            testID="sidebar-tab-favorites"
            onPress={showFavorites}
            style={[styles.tab, tab === "favorites" && styles.tabSelected]}
          >
            <Text style={styles.label}>{t("homeOverview.favorites")}</Text>
          </Pressable>
        </View>
        {signalFilter !== null && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("homeOverview.clearSignalFilter")}
            testID="sidebar-clear-signal-filter"
            onPress={clearSignal}
            style={styles.signalFilter}
          >
            <Text numberOfLines={1} style={[styles.signal, signalStyle(signalFilter)]}>
              {t(`homeOverview.signal.${signalGroup(signalFilter)}`)}
            </Text>
          </Pressable>
        )}
      </View>
      {tab === "favorites" && favoritesError && (
        <Text accessibilityRole="alert" style={styles.empty}>
          {favoritesError}
        </Text>
      )}
      {tab === "recent" ? (
        <RecentSessionsList
          sessions={visibleSessions}
          day={day}
          selectedKey={selectedKey}
          empty={empty}
          renderItem={renderItem}
        />
      ) : (
        <FlatList
          nestedScrollEnabled
          data={visibleSessions}
          extraData={`${selectedKey}:${tab}`}
          style={styles.list}
          keyExtractor={sessionKey}
          ListEmptyComponent={empty}
          ListFooterComponent={unavailableFavorites}
          renderItem={renderItem}
        />
      )}
      {!compact && (
        <View style={styles.resizeBoundary}>
          <ResizeHandle
            testID="active-session-sidebar-resize"
            direction="vertical"
            groupId="active-session-sidebar"
            index={0}
            sizes={splitSizes}
            containerSize={windowHeight}
            onPreviewResizeSplit={previewResize}
            onResizeSplit={commitResize}
          />
        </View>
      )}
    </View>
  );
}
function RecentSessionsList({
  sessions,
  day,
  selectedKey,
  empty,
  renderItem,
}: {
  sessions: readonly HomeSession[];
  day: string;
  selectedKey: string | null;
  empty: ReactElement | null;
  renderItem: (input: { item: HomeSession }) => ReactElement;
}) {
  const { t, i18n } = useTranslation();
  const [visibleCount, setVisibleCount] = useState(30);
  const sections = useMemo(
    () => groupSessionsByDate(sessions.slice(0, visibleCount)),
    [sessions, visibleCount],
  );
  const loadMore = useStableEvent(() => {
    setVisibleCount((count) => (count < sessions.length ? count + 30 : count));
  });
  const renderHeader = useCallback(
    ({ section }: { section: (typeof sections)[number] }) => (
      <Text accessibilityRole="header" style={styles.dateHeader} testID="recent-date-header">
        {section.key === day
          ? t("agentList.dateSections.today")
          : section.date.toLocaleDateString(i18n.language, {
              year:
                section.date.getFullYear() === new Date(day).getFullYear() ? undefined : "numeric",
              month: "long",
              day: "numeric",
            })}
      </Text>
    ),
    [day, i18n.language, t],
  );
  const footer = useMemo(
    () =>
      visibleCount < sessions.length ? (
        <Button variant="ghost" size="sm" onPress={loadMore} testID="recent-load-more">
          {t("sessions.actions.loadMore")}
        </Button>
      ) : null,
    [visibleCount, sessions.length, loadMore, t],
  );
  return (
    <SectionList
      testID="recent-sessions-list"
      nestedScrollEnabled
      sections={sections}
      extraData={`${selectedKey}:${day}`}
      style={styles.list}
      keyExtractor={sessionKey}
      renderItem={renderItem}
      renderSectionHeader={renderHeader}
      stickySectionHeadersEnabled
      initialNumToRender={30}
      maxToRenderPerBatch={30}
      onEndReached={loadMore}
      onEndReachedThreshold={0.3}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
    />
  );
}

function UnavailableFavorite({ entry }: { entry: Favorite }) {
  const titleStyle = useSessionTitleStyle(entry.serverId, entry.agentId);
  const { t } = useTranslation();
  return (
    <View style={styles.unavailable}>
      <View style={styles.unavailableText}>
        <Text numberOfLines={1} style={[styles.label, titleStyle]}>
          {entry.title}
        </Text>
        <Text style={styles.label}>
          {entry.hostLabel} · {t("homeOverview.favoriteUnavailable")}
        </Text>
      </View>
      <FavoriteButton {...entry} />
    </View>
  );
}

type DisplayStatus = HomeSession["state"] | "unread";

function resolveDisplayState(item: HomeSession, manuallyUnread: boolean): DisplayStatus {
  if (manuallyUnread && (item.state === "idle" || item.state === "unknown")) {
    return "unread";
  }
  return item.state;
}

function resolveHoverCardActions(input: {
  enabled: boolean;
  canRename: boolean;
  favoriteMode: boolean;
  isFavorite: boolean;
  saveName: (value: string) => Promise<void>;
  toggleUnread: () => void;
  toggleFavorite: () => void;
  remove: () => void;
  removeLabel: string;
}) {
  if (!input.enabled) return {};
  return {
    onRename: input.canRename ? input.saveName : undefined,
    onToggleUnread: input.toggleUnread,
    ...(input.favoriteMode
      ? {}
      : {
          isFavorite: input.isFavorite,
          onToggleFavorite: input.toggleFavorite,
        }),
    onRemove: input.remove,
    removeLabel: input.removeLabel,
  };
}

function hasAttentionUnread(item: HomeSession): boolean {
  return (
    item.state === "finished" || item.state === "attention" || Boolean(item.agent.requiresAttention)
  );
}

function ActiveSessionActions({
  item,
  favoriteMode,
  compact,
  showActions,
  canRename,
  isUnread,
  onToggleUnread,
  onOpenRename,
  onDismiss,
  onFocus,
  onBlur,
}: {
  item: HomeSession;
  favoriteMode: boolean;
  compact: boolean;
  showActions: boolean;
  canRename: boolean;
  isUnread: boolean;
  onToggleUnread: () => void;
  onOpenRename: () => void;
  onDismiss: () => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  const { t } = useTranslation();
  const unreadLabel = t(isUnread ? "homeOverview.markRead" : "homeOverview.markUnread");
  return (
    <View
      style={[
        styles.removeSlot,
        compact && styles.compactRemoveSlot,
        !showActions && styles.hiddenActions,
      ]}
      pointerEvents={showActions ? "auto" : "none"}
    >
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <Button
            size="xs"
            variant="ghost"
            leftIcon={isUnread ? MailOpen : Mail}
            accessibilityLabel={unreadLabel}
            testID={`sidebar-active-unread-${item.agent.serverId}-${item.agent.id}`}
            onPress={onToggleUnread}
            onFocus={onFocus}
            onBlur={onBlur}
            disabled={!showActions}
          />
        </TooltipTrigger>
        <TooltipContent side="top">
          <Text>{unreadLabel}</Text>
        </TooltipContent>
      </Tooltip>
      {canRename ? (
        <Tooltip delayDuration={200}>
          <TooltipTrigger asChild>
            <Button
              size="xs"
              variant="ghost"
              leftIcon={Pencil}
              accessibilityLabel={t("workspace.tabs.menu.rename")}
              testID={`sidebar-active-rename-${item.agent.serverId}-${item.agent.id}`}
              onPress={onOpenRename}
              onFocus={onFocus}
              onBlur={onBlur}
              disabled={!showActions}
            />
          </TooltipTrigger>
          <TooltipContent side="top">
            <Text>{t("workspace.tabs.menu.rename")}</Text>
          </TooltipContent>
        </Tooltip>
      ) : null}
      <FavoriteButton
        serverId={item.agent.serverId}
        agentId={item.agent.id}
        title={item.agent.title || item.agent.provider}
        hostLabel={item.agent.serverLabel}
      />
      {favoriteMode ? null : (
        <Tooltip delayDuration={200}>
          <TooltipTrigger asChild>
            <Button
              size="xs"
              variant="ghost"
              leftIcon={X}
              accessibilityLabel={t("homeOverview.removeRecent", {
                name: item.agent.title || item.agent.provider,
              })}
              onPress={onDismiss}
              onFocus={onFocus}
              onBlur={onBlur}
              disabled={!showActions}
            />
          </TooltipTrigger>
          <TooltipContent side="right">
            <Text>{t("homeOverview.removeRecentHint")}</Text>
          </TooltipContent>
        </Tooltip>
      )}
    </View>
  );
}

const sessionKey = (row: HomeSession) => JSON.stringify([row.agent.serverId, row.agent.id]);
const rowStyle = ({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
  styles.row,
  (hovered || pressed) && styles.hover,
];
function ActiveSessionRow({
  item,
  selected: sessionSelected,
  favoriteMode,
  isFavorite,
  compact,
  openSession,
  toggleSignal,
  signalFilter,
  dismissSession,
}: {
  item: HomeSession;
  selected: boolean;
  favoriteMode: boolean;
  isFavorite: boolean;
  dismissSession(key: string): void;
  compact: boolean;
  signalFilter: DisplayStatus | null;
  toggleSignal(state: DisplayStatus): void;
  openSession(serverId: string, agentId: string): void;
}) {
  const { t } = useTranslation();
  const key = sessionKey(item);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const enter = useStableEvent(() => setHovered(true));
  const leave = useStableEvent(() => setHovered(false));
  const focus = useStableEvent(() => setFocused(true));
  const blur = useStableEvent(() => setFocused(false));
  const showActions = hovered || focused || compact || isNative;
  const manuallyUnread = useUnreadSessions((state) => state.unread.includes(key));
  const attentionUnread = hasAttentionUnread(item);
  const isUnread = manuallyUnread || attentionUnread;
  const displayState = resolveDisplayState(item, manuallyUnread);
  const dismiss = useStableEvent(() => dismissSession(key));
  const hoverActions = !compact && !isNative;
  const toggleFavorite = useStableEvent(() => {
    const target = favoriteKey({ serverId: item.agent.serverId, agentId: item.agent.id });
    const store = useFavorites.getState();
    const saved = store.document?.entries.find((entry) => favoriteKey(entry) === target);
    const entry = saved ?? {
      serverId: item.agent.serverId,
      agentId: item.agent.id,
      title: (item.agent.title || item.agent.provider).slice(0, 500),
      hostLabel: item.agent.serverLabel.slice(0, 200),
      addedAt: Date.now(),
    };
    void store.save(entry, Boolean(saved ?? isFavorite)).catch(() => {});
  });
  const removeFavorite = useStableEvent(() => {
    const target = favoriteKey({ serverId: item.agent.serverId, agentId: item.agent.id });
    const store = useFavorites.getState();
    const saved = store.document?.entries.find((entry) => favoriteKey(entry) === target);
    if (saved) void store.save(saved, true).catch(() => {});
  });
  const filterSignal = useStableEvent(() => toggleSignal(displayState));
  const selected = signalFilter !== null && signalGroup(signalFilter) === signalGroup(displayState);
  const signalAccessibilityState = useMemo(() => ({ selected }), [selected]);
  const sessionAccessibilityState = useMemo(
    () => ({ selected: sessionSelected }),
    [sessionSelected],
  );
  const titleStyle = useSessionTitleStyle(item.agent.serverId, item.agent.id);
  const client = useHostRuntimeClient(item.agent.serverId);
  const toggleUnread = useStableEvent(() => {
    if (isUnread) {
      useUnreadSessions.getState().markRead(key);
      if (client && attentionUnread) {
        client.clearAgentAttention(item.agent.id).catch(() => {});
      }
      return;
    }
    useUnreadSessions.getState().markUnread(key);
  });
  const [editing, setEditing] = useState(false);
  const openRename = useStableEvent(() => setEditing(true));
  const closeRename = useStableEvent(() => setEditing(false));
  const saveName = useStableEvent(async (value: string) => {
    if (!client) throw new Error("Host disconnected");
    await client.updateAgent(item.agent.id, { name: value.trim() });
  });
  const open = useStableEvent((event: GestureResponderEvent) => {
    if (isWeb && client && "detail" in event.nativeEvent && event.nativeEvent.detail === 2) {
      setEditing(true);
      return;
    }
    openSession(item.agent.serverId, item.agent.id);
  });
  const hoverCardActions = resolveHoverCardActions({
    enabled: hoverActions,
    canRename: Boolean(client),
    favoriteMode,
    isFavorite,
    saveName,
    toggleUnread,
    toggleFavorite,
    remove: favoriteMode ? removeFavorite : dismiss,
    removeLabel: t(favoriteMode ? "homeOverview.removeFavorite" : "homeOverview.removeRecentShort"),
  });
  const pressableStyle = useStableEvent((state: Parameters<typeof rowStyle>[0]) => [
    rowStyle(state),
    compact && styles.compactRow,
    sessionSelected && styles.selectedRow,
  ]);
  return (
    <>
      <SessionHoverCard
        disabled={compact || editing}
        trigger="contextMenu"
        agentId={item.agent.id}
        title={item.agent.title || item.agent.provider}
        serverId={item.agent.serverId}
        hostLabel={item.agent.serverLabel}
        workspaceId={item.agent.workspaceId}
        cwd={item.agent.cwd}
        lastActivityAt={item.agent.lastActivityAt}
        isUnread={isUnread}
        {...hoverCardActions}
      >
        <View style={styles.rowContainer} onPointerEnter={enter} onPointerLeave={leave}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.agent.serverLabel} · ${item.agent.title || item.agent.provider} · ${t(`homeOverview.state.${displayState}`)}`}
            testID={`sidebar-active-session-${item.agent.serverId}-${item.agent.id}`}
            accessibilityState={sessionAccessibilityState}
            onPress={open}
            onFocus={focus}
            onBlur={blur}
            style={pressableStyle}
          >
            <View style={styles.line}>
              <View
                style={[styles.statusDot, statusDotStyle(displayState)]}
                testID="sidebar-active-status-dot"
              />
              <Text
                selectable={false}
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.title, titleStyle ?? titleStatusStyle(displayState)]}
                testID="sidebar-active-title"
              >
                {item.agent.title || item.agent.provider}
              </Text>
              <Text
                selectable={false}
                numberOfLines={1}
                ellipsizeMode="tail"
                style={styles.meta}
                testID="sidebar-active-host"
              >
                {item.agent.serverLabel}
              </Text>
            </View>
          </Pressable>
          {hoverActions ? null : (
            <ActiveSessionActions
              item={item}
              favoriteMode={favoriteMode}
              compact={compact}
              showActions={showActions}
              canRename={Boolean(client)}
              isUnread={isUnread}
              onToggleUnread={toggleUnread}
              onOpenRename={openRename}
              onDismiss={dismiss}
              onFocus={focus}
              onBlur={blur}
            />
          )}
          <Tooltip delayDuration={200}>
            <TooltipTrigger asChild>
              <Pressable
                testID={`sidebar-signal-${item.agent.serverId}-${item.agent.id}`}
                accessibilityRole="button"
                accessibilityLabel={t("homeOverview.filterSignal", {
                  state: t(`homeOverview.state.${displayState}`),
                })}
                accessibilityState={signalAccessibilityState}
                onPress={filterSignal}
                style={[styles.signalSlot, compact && styles.compactSignalSlot]}
              >
                <Text
                  selectable={false}
                  numberOfLines={1}
                  style={[styles.signal, signalStyle(displayState)]}
                >
                  {t(`homeOverview.signal.${signalGroup(displayState)}`)}
                </Text>
              </Pressable>
            </TooltipTrigger>
            <TooltipContent side="right">
              <Text>{t(`homeOverview.state.${displayState}`)}</Text>
            </TooltipContent>
          </Tooltip>
        </View>
      </SessionHoverCard>
      <AdaptiveRenameModal
        visible={editing}
        title={t("workspace.tabs.menu.renameAgent")}
        initialValue={item.agent.title || item.agent.provider}
        maxLength={200}
        onClose={closeRename}
        onSubmit={saveName}
        testID="sidebar-active-rename-modal"
      />
    </>
  );
}
function signalGroup(state: DisplayStatus) {
  if (state === "running" || state === "starting") return "running";
  if (state === "waiting" || state === "attention") return "waiting";
  if (state === "unread") return "unread";
  if (state === "finished" || state === "failed") return state;
  return "idle";
}
function signalStyle(state: DisplayStatus) {
  switch (state) {
    case "finished":
      return styles.signalSuccess;
    case "running":
    case "starting":
      return styles.signalRunning;
    case "failed":
      return styles.signalDanger;
    case "waiting":
    case "attention":
    case "unread":
      return styles.signalWarning;
    default:
      return styles.signalUnknown;
  }
}
function statusDotStyle(state: DisplayStatus) {
  switch (state) {
    case "finished":
      return styles.dotSuccess;
    case "running":
    case "starting":
      return styles.dotRunning;
    case "failed":
      return styles.dotDanger;
    case "waiting":
    case "attention":
    case "unread":
      return styles.dotWarning;
    default:
      return styles.dotIdle;
  }
}
function titleStatusStyle(state: DisplayStatus) {
  switch (state) {
    case "finished":
      return styles.signalSuccess;
    case "running":
    case "starting":
      return styles.signalRunning;
    case "failed":
      return styles.signalDanger;
    case "waiting":
    case "attention":
    case "unread":
      return styles.signalWarning;
    default:
      return undefined;
  }
}
const styles = StyleSheet.create((theme) => ({
  dateHeader: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
    backgroundColor: theme.colors.surfaceSidebar,
  },
  tabs: { flexDirection: "row", gap: 16 },
  tab: { paddingVertical: 6, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabSelected: { borderBottomColor: theme.colors.foreground },
  unavailable: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  unavailableText: { flex: 1, minWidth: 0 },
  section: {
    maxHeight: 300,
    flexShrink: 1,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: 8,
  },
  resizeBoundary: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 10 },
  compactSection: { maxHeight: "40%" },
  compactRow: { minHeight: 48, paddingRight: 152 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  rowContainer: { position: "relative" },
  signalFilter: {
    minWidth: 48,
    paddingHorizontal: 8,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 16,
  },
  label: { fontSize: theme.fontSize.sm, color: theme.colors.foregroundMuted },
  meta: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
    flexGrow: 1,
    flexBasis: theme.fontSize.sm,
    minWidth: 0,
    textAlign: "right",
  },
  list: { flexGrow: 0, flexShrink: 1 },
  row: {
    marginHorizontal: 8,
    borderRadius: 8,
    paddingLeft: 10,
    paddingRight: 72,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: "center",
  },
  selectedRow: { backgroundColor: theme.colors.surfaceSidebarSelected },
  hover: { backgroundColor: theme.colors.surface2 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  hiddenActions: { opacity: 0 },
  removeSlot: {
    position: "absolute",
    right: 48,
    top: 0,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
  },
  compactRemoveSlot: { right: 56, height: 48, gap: 4 },
  signalSlot: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 48,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  compactSignalSlot: { width: 52, height: 48, right: 4 },
  signal: { fontSize: theme.fontSize.sm },
  signalSuccess: { color: theme.colors.statusDotSuccess },
  signalRunning: { color: theme.colors.statusDotRunning },
  signalDanger: { color: theme.colors.statusDotDanger },
  signalWarning: { color: theme.colors.statusDotWarning },
  signalUnknown: { color: theme.colors.foregroundExtraMuted },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },
  dotSuccess: { backgroundColor: theme.colors.statusDotSuccess },
  dotRunning: { backgroundColor: theme.colors.statusDotRunning },
  dotDanger: { backgroundColor: theme.colors.statusDotDanger },
  dotWarning: { backgroundColor: theme.colors.statusDotWarning },
  dotIdle: { backgroundColor: theme.colors.foregroundExtraMuted, opacity: 0.45 },
  title: {
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    flexGrow: 3,
    flexBasis: 0,
    minWidth: 0,
  },
  empty: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
}));
