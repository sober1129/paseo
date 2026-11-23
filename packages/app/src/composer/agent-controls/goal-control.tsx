import { useCallback, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Target } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useAgentCommandsQuery } from "@/hooks/use-agent-commands-query";
import { useHostRuntimeClient, useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { Field, FormTextInput } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { toErrorMessage } from "@/utils/error-messages";
import { AgentControlTrigger } from "./control";
import { useIsCompactFormFactor } from "@/constants/layout";

export interface AgentGoalTarget {
  serverId: string;
  agentId: string;
}

export function AgentGoalControl({
  target,
  surface,
}: {
  target?: AgentGoalTarget;
  surface: "toolbar" | "sheet";
}) {
  return target ? (
    <LiveAgentGoalControl
      key={`${target.serverId}:${target.agentId}`}
      {...target}
      surface={surface}
    />
  ) : null;
}

function LiveAgentGoalControl({
  serverId,
  agentId,
  surface,
}: AgentGoalTarget & { surface: "toolbar" | "sheet" }) {
  const { t } = useTranslation();
  const { commands } = useAgentCommandsQuery({ serverId, agentId });
  const connected = useHostRuntimeIsConnected(serverId);
  const [open, setOpen] = useState(false);
  const openGoal = useCallback(() => setOpen(true), []);
  const closeGoal = useCallback(() => setOpen(false), []);
  if (!commands.some((command) => command.name === "goal" && command.kind === "command")) {
    return null;
  }
  return (
    <>
      <AgentControlTrigger
        icon={Target}
        surface={surface}
        label={t("agentControls.goal.title")}
        value={surface === "sheet" ? "" : undefined}
        onPress={openGoal}
        disabled={!connected}
        open={open}
        accessibilityLabel={t("agentControls.goal.title")}
        testID="agent-goal-control"
      />
      {open ? (
        <AgentGoalDialog
          key={`${serverId}:${agentId}`}
          serverId={serverId}
          agentId={agentId}
          onClose={closeGoal}
        />
      ) : null}
    </>
  );
}

function AgentGoalDialog({
  serverId,
  agentId,
  onClose,
}: AgentGoalTarget & { onClose: () => void }) {
  const { t } = useTranslation();
  const client = useHostRuntimeClient(serverId);
  const connected = useHostRuntimeIsConnected(serverId);
  const compact = useIsCompactFormFactor();
  const size = compact ? "md" : "sm";
  const [objective, setObjective] = useState("");
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const header = useMemo(() => ({ title: t("agentControls.goal.title") }), [t]);
  const disabled = pending || !connected || !client;
  const reserved = ["pause", "resume", "clear"].includes(objective.trim().toLowerCase());
  const send = useCallback(
    async (argument: string) => {
      if (!client || !connected || sending.current) return;
      sending.current = true;
      setPending(true);
      setError(null);
      try {
        await client.sendMessage(agentId, `/goal ${argument}`);
        onClose();
      } catch (cause) {
        setError(toErrorMessage(cause));
      } finally {
        sending.current = false;
        setPending(false);
      }
    },
    [agentId, client, connected, onClose],
  );
  const setGoal = useCallback(() => {
    void send(objective.trim());
  }, [objective, send]);
  const pause = useCallback(() => {
    void send("pause");
  }, [send]);
  const resume = useCallback(() => {
    void send("resume");
  }, [send]);
  const clear = useCallback(() => {
    void send("clear");
  }, [send]);
  return (
    <AdaptiveModalSheet header={header} visible onClose={onClose} testID="agent-goal-sheet">
      <View style={styles.form}>
        <Field
          label={t("agentControls.goal.objective")}
          error={reserved ? t("agentControls.goal.reserved") : null}
        >
          <FormTextInput
            size={size}
            initialValue=""
            onChangeText={setObjective}
            accessibilityLabel={t("agentControls.goal.objective")}
            placeholder={t("agentControls.goal.placeholder")}
            editable={!pending}
            multiline
          />
        </Field>
        <Button
          size={size}
          variant="default"
          onPress={setGoal}
          disabled={disabled || !objective.trim() || reserved}
        >
          {t("agentControls.goal.set")}
        </Button>
        <View style={styles.actions}>
          <Button size={size} variant="outline" onPress={pause} disabled={disabled}>
            {t("agentControls.goal.pause")}
          </Button>
          <Button size={size} variant="outline" onPress={resume} disabled={disabled}>
            {t("agentControls.goal.resume")}
          </Button>
          <Button size={size} variant="outline" onPress={clear} disabled={disabled}>
            {t("agentControls.goal.clear")}
          </Button>
        </View>
        <Text style={styles.hint}>{t("agentControls.goal.resultHint")}</Text>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
      </View>
    </AdaptiveModalSheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  form: { gap: theme.spacing[3] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[2] },
  hint: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
  error: { color: theme.colors.destructive, fontSize: theme.fontSize.sm },
}));
