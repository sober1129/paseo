import { i18n } from "@/i18n/i18next";

interface ControlLabelInput {
  id: string;
  label?: string | null;
}

function sentenceCase(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function splitCompactLabel(value: string, splitHyphen: boolean): string {
  const separatorPattern = splitHyphen ? /[_-]+/g : /_+/g;

  return value
    .replace(separatorPattern, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function formatControlLabel(option: ControlLabelInput, splitHyphen: boolean): string {
  const rawLabel = (option.label ?? option.id).trim();
  return sentenceCase(splitCompactLabel(rawLabel, splitHyphen));
}

export function formatAgentModeLabel(
  mode: ControlLabelInput,
  provider?: string,
  t = i18n.t,
): string {
  const label = formatControlLabel(mode, mode.label == null);
  if (provider === "codex" || (mode.id === "full-access" && label === "Full access")) {
    return t(`agentControls.mode.labels.${mode.id}`, { defaultValue: label });
  }
  return label;
}

export function formatThinkingOptionLabel(option: ControlLabelInput): string {
  const rawLabel = (option.label ?? option.id).trim();
  const compactLabel = rawLabel.replace(/[\s_-]+/g, "").toLowerCase();

  if (i18n.language?.startsWith("zh")) {
    const key = compactLabel === "extrahigh" ? "xhigh" : compactLabel;
    return i18n.t(`agentControls.thinking.levels.${key}`, {
      defaultValue: formatControlLabel(option, true),
    });
  }
  if (compactLabel === "xhigh" || compactLabel === "extrahigh") {
    return i18n.t("agentControls.thinking.extraHigh");
  }

  return formatControlLabel(option, true);
}
