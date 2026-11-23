import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { CalendarClock } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { BOUND_SCHEDULE_ID_LABEL } from "@getpaseo/protocol/agent-labels";
import type { ScheduleSummary, StoredSchedule } from "@getpaseo/protocol/schedule/types";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import { useHostFeature } from "@/runtime/host-features";
import { useHostRuntimeClient, useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { useSessionStore } from "@/stores/session-store";
import { useStableEvent } from "@/hooks/use-stable-event";
import { useFetchQuery } from "@/data/query";
import { Button } from "@/components/ui/button";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { formatCadence, resolveScheduleTitle } from "@/utils/schedule-format";

export function ConversationScheduleAction({
  target,
  serverId,
}: {
  target?: WorkspaceTabTarget;
  serverId: string;
}) {
  const hostId = target?.kind === "scoped" ? target.serverId : serverId;
  const localTarget = target?.kind === "scoped" ? target.target : target;
  if (localTarget?.kind !== "agent") return null;
  return (
    <ConversationSchedule
      key={`${hostId}:${localTarget.agentId}`}
      serverId={hostId}
      agentId={localTarget.agentId}
    />
  );
}

function ConversationSchedule({ serverId, agentId }: { serverId: string; agentId: string }) {
  const { t } = useTranslation();
  const client = useHostRuntimeClient(serverId);
  const connected = useHostRuntimeIsConnected(serverId);
  const supported = useHostFeature(serverId, "conversationScheduleBinding");
  const boundId = useSessionStore((state) => {
    const session = state.sessions[serverId];
    return (
      (session?.agents.get(agentId) ?? session?.agentDetails.get(agentId))?.labels?.[
        BOUND_SCHEDULE_ID_LABEL
      ] || null
    );
  });
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const list = useFetchQuery({
    queryKey: ["conversation-schedules", serverId],
    enabled: open && picking && connected && supported,
    dataShape: "list",
    staleTimeMs: 5_000,
    queryFn: async () => {
      if (!client) throw new Error(t("scheduleBinding.offline"));
      const result = await client.scheduleList();
      if (result.error) throw new Error(result.error);
      return result.schedules.filter((schedule) => schedule.target.type === "new-agent");
    },
  });
  const detail = useFetchQuery({
    queryKey: ["conversation-schedule", serverId, boundId],
    enabled: !!boundId && connected && supported,
    dataShape: "value",
    staleTimeMs: 5_000,
    refetchInterval: open && !picking ? 5_000 : false,
    queryFn: async () => {
      if (!client || !boundId) throw new Error(t("scheduleBinding.offline"));
      const result = await client.scheduleInspect({ id: boundId });
      if (result.error || !result.schedule)
        throw new Error(result.error || t("scheduleBinding.missing"));
      return result.schedule;
    },
  });
  const binding = useMutation({
    mutationFn: async (id: string | null) => {
      if (!client || !connected) throw new Error(t("scheduleBinding.offline"));
      if (id) {
        const result = await client.scheduleInspect({ id });
        if (result.error || result.schedule?.target.type !== "new-agent") {
          throw new Error(result.error || t("scheduleBinding.missing"));
        }
      }
      await client.updateAgent(agentId, { labels: { [BOUND_SCHEDULE_ID_LABEL]: id ?? "" } });
    },
    onSuccess: (_, id) => {
      setPicking(!id);
      setSelectedId(null);
    },
  });
  let unavailable: string | null = null;
  if (!supported) unavailable = t("scheduleBinding.upgrade");
  if (!connected) unavailable = t("scheduleBinding.offline");
  let label = t(boundId ? "scheduleBinding.details" : "scheduleBinding.bind");
  if (boundId && detail.data) label = resolveScheduleTitle(detail.data);
  const close = useStableEvent(() => {
    if (!binding.isPending) setOpen(false);
  });
  const openSheet = useStableEvent(() => {
    setPicking(!boundId);
    setSelectedId(null);
    setSearch("");
    binding.reset();
    setOpen(true);
    if (boundId && connected && supported) void detail.refetch();
  });
  const save = useStableEvent(() => binding.mutate(selectedId));
  const unbind = useStableEvent(() => binding.mutate(null));
  const replace = useStableEvent(() => {
    setPicking(true);
    binding.reset();
  });
  const retryList = useStableEvent(() => void list.refetch());
  const retryDetail = useStableEvent(() => void detail.refetch());
  const header = useMemo(
    () => ({
      title: t(picking ? "scheduleBinding.bind" : "scheduleBinding.details"),
      subtitle: picking ? t("scheduleBinding.pick") : undefined,
      search: picking
        ? { onChange: setSearch, placeholder: t("scheduleBinding.search") }
        : undefined,
    }),
    [picking, t],
  );
  const footer = useMemo(
    () => (
      <View style={styles.footer}>
        {binding.error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {binding.error.message}
          </Text>
        )}
        {binding.isSuccess && (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {t("scheduleBinding.saved")}
          </Text>
        )}
        {picking ? (
          <Button
            disabled={!selectedId || !!unavailable}
            loading={binding.isPending}
            testID="conversation-schedule-bind"
            onPress={save}
          >
            {t("scheduleBinding.save")}
          </Button>
        ) : (
          <>
            <Button onPress={close}>{t("scheduleBinding.back")}</Button>
            <View style={styles.actions}>
              <Button
                variant="ghost"
                disabled={binding.isPending || !!unavailable}
                onPress={replace}
              >
                {t("scheduleBinding.replace")}
              </Button>
              <Button
                variant="ghost"
                disabled={!!unavailable}
                loading={binding.isPending}
                testID="conversation-schedule-unbind"
                onPress={unbind}
              >
                {t("scheduleBinding.unbind")}
              </Button>
            </View>
          </>
        )}
      </View>
    ),
    [
      binding.error,
      binding.isSuccess,
      binding.isPending,
      picking,
      selectedId,
      unavailable,
      save,
      close,
      replace,
      unbind,
      t,
    ],
  );

  return (
    <>
      <Button
        size="xs"
        variant="ghost"
        leftIcon={CalendarClock}
        testID="conversation-schedule-open"
        accessibilityLabel={t("scheduleBinding.bind")}
        style={styles.trigger}
        onPress={openSheet}
      >
        {label}
      </Button>
      {open && (
        <AdaptiveModalSheet
          visible
          onClose={close}
          testID="conversation-schedule-sheet"
          desktopMaxWidth={560}
          header={header}
          footer={footer}
        >
          <View style={styles.body}>
            {unavailable && <Text style={styles.muted}>{unavailable}</Text>}
            {!unavailable && picking && (
              <SchedulePicker
                schedules={list.data}
                isPending={list.isPending}
                error={list.error}
                retry={retryList}
                selectedId={selectedId}
                setSelectedId={setSelectedId}
                search={search}
              />
            )}
            {!unavailable && !picking && (
              <ScheduleDetails
                schedule={detail.data}
                isPending={detail.isPending}
                error={detail.error}
                retry={retryDetail}
              />
            )}
          </View>
        </AdaptiveModalSheet>
      )}
    </>
  );
}

function ScheduleOption({
  schedule,
  selected,
  onSelect,
}: {
  schedule: ScheduleSummary;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const select = useStableEvent(() => onSelect(schedule.id));
  const accessibilityState = useMemo(() => ({ selected }), [selected]);
  return (
    <Button
      variant={selected ? "secondary" : "ghost"}
      onPress={select}
      accessibilityState={accessibilityState}
      testID={`conversation-schedule-option-${schedule.id}`}
    >
      {resolveScheduleTitle(schedule)}
    </Button>
  );
}

function SchedulePicker({
  schedules,
  isPending,
  error,
  retry,
  selectedId,
  setSelectedId,
  search,
}: {
  schedules?: ScheduleSummary[];
  isPending: boolean;
  error: Error | null;
  retry: () => void;
  selectedId: string | null;
  setSelectedId: (id: string) => void;
  search: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      {isPending && <Text style={styles.muted}>{t("scheduleBinding.loading")}</Text>}
      {error && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>
            {error.message}
          </Text>
          <Button variant="outline" onPress={retry}>
            {t("scheduleBinding.retry")}
          </Button>
        </>
      )}
      {schedules?.length === 0 && <Text style={styles.muted}>{t("scheduleBinding.empty")}</Text>}
      {schedules
        ?.filter((item) =>
          `${resolveScheduleTitle(item)} ${item.prompt}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .map((item) => (
          <ScheduleOption
            key={item.id}
            schedule={item}
            selected={selectedId === item.id}
            onSelect={setSelectedId}
          />
        ))}
    </>
  );
}

function ScheduleDetails({
  schedule,
  isPending,
  error,
  retry,
}: {
  schedule?: StoredSchedule;
  isPending: boolean;
  error: Error | null;
  retry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {isPending && <Text style={styles.muted}>{t("scheduleBinding.loading")}</Text>}
      {error && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>
            {t("scheduleBinding.missing")}
          </Text>
          <Button variant="outline" onPress={retry}>
            {t("scheduleBinding.retry")}
          </Button>
        </>
      )}
      {schedule && (
        <>
          <Text style={styles.title}>{resolveScheduleTitle(schedule)}</Text>
          <Text style={styles.text}>
            {t(`scheduleBinding.${schedule.status}`)} · {formatCadence(schedule.cadence)}
          </Text>
          {schedule.nextRunAt && (
            <Text style={styles.muted}>
              {t("scheduleBinding.next")} · {new Date(schedule.nextRunAt).toLocaleString()}
            </Text>
          )}
          <Text style={styles.muted}>{t("scheduleBinding.hint")}</Text>
          {schedule.target.type === "new-agent" && (
            <>
              <Text style={styles.text}>
                {t("scheduleBinding.directory")} · {schedule.target.config.cwd}
              </Text>
              <Text style={styles.text}>
                {t("scheduleBinding.model")} ·{" "}
                {schedule.target.config.model ?? schedule.target.config.provider}
              </Text>
            </>
          )}
          <Text style={styles.title}>{t("scheduleBinding.prompt")}</Text>
          <Text selectable style={styles.text}>
            {schedule.prompt}
          </Text>
          <Text style={styles.title}>{t("scheduleBinding.history")}</Text>
          {schedule.runs.length === 0 && (
            <Text style={styles.muted}>{t("scheduleBinding.noRuns")}</Text>
          )}
          {[...schedule.runs]
            .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
            .slice(0, 5)
            .map((run) => (
              <View key={run.id} style={styles.run}>
                <Text style={styles.text}>
                  {new Date(run.startedAt).toLocaleString()} ·{" "}
                  {t(
                    run.status === "failed"
                      ? "scheduleBinding.runFailed"
                      : `scheduleBinding.${run.status}`,
                  )}
                </Text>
                {run.error && <Text style={styles.error}>{run.error}</Text>}
              </View>
            ))}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  trigger: { maxWidth: 180, flexShrink: 1 },
  body: { padding: 16, gap: 16 },
  footer: { gap: 8 },
  actions: { flexDirection: "row", justifyContent: "space-between" },
  run: { gap: 4 },
  title: { color: theme.colors.foreground, fontSize: 16, fontWeight: "600" },
  text: { color: theme.colors.foreground, fontSize: 14, lineHeight: 22 },
  muted: { color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 20 },
  error: { color: theme.colors.destructive, fontSize: 13 },
}));
