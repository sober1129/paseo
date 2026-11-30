/**
 * @vitest-environment jsdom
 */
import React, { useCallback } from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentGoalControl } from "./goal-control";
import { AgentControlTrigger } from "./control";
import { DesktopControlSlot, PermissionFeatureControl } from "./desktop-control-slot";

const goalMocks = vi.hoisted(() => ({
  commands: [{ name: "goal", kind: "command" }],
  connected: true,
  sendMessage: vi.fn(),
}));
vi.mock("@/hooks/use-agent-commands-query", () => ({
  useAgentCommandsQuery: () => ({ commands: goalMocks.commands }),
}));
vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeClient: () => ({ sendMessage: goalMocks.sendMessage }),
  useHostRuntimeIsConnected: () => goalMocks.connected,
}));
vi.mock("@/components/adaptive-modal-sheet", () => ({
  AdaptiveModalSheet: ({
    children,
    onClose,
  }: {
    children: React.ReactNode;
    onClose: () => void;
  }) => (
    <div role="dialog">
      {children}
      <button type="button" onClick={onClose}>
        Close
      </button>
    </div>
  ),
}));
vi.mock("@/components/ui/form-field", () => ({
  Field: ({ children, error }: { children: React.ReactNode; error?: string }) => (
    <div>
      {children}
      {error}
    </div>
  ),
  FormTextInput: function TestGoalInput({
    onChangeText,
    accessibilityLabel,
  }: {
    onChangeText: (text: string) => void;
    accessibilityLabel: string;
  }) {
    const change = useCallback(
      (event: React.ChangeEvent<HTMLInputElement>) => onChangeText(event.target.value),
      [onChangeText],
    );
    return <input aria-label={accessibilityLabel} onChange={change} />;
  },
}));
vi.mock("./mode-control", () => ({ AgentModeControl: () => null }));
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/components/ui/combobox", () => ({
  Combobox: function TestCombobox({
    open,
    onSelect,
  }: {
    open: boolean;
    onSelect: (id: string) => void;
  }) {
    const ask = useCallback(() => onSelect("ask"), [onSelect]);
    const automatic = useCallback(() => onSelect("automatic"), [onSelect]);
    if (!open) return null;
    return (
      <div>
        <button type="button" onClick={ask}>
          Ask each time
        </button>
        <button type="button" onClick={automatic}>
          Auto approve
        </button>
      </div>
    );
  },
}));

const AUTO_ACCEPT_FEATURE = {
  id: "auto_accept",
  type: "toggle" as const,
  label: "Auto Accept",
  value: true,
};
afterEach(cleanup);

beforeEach(() => vi.stubGlobal("React", React));

function TestIcon() {
  return null;
}

describe("AgentControlTrigger", () => {
  it("forwards interaction handlers to the rendered trigger", () => {
    const onPointerEnter = vi.fn();
    const onFocus = vi.fn();
    const onPress = vi.fn();
    const view = render(
      <AgentControlTrigger
        icon={TestIcon}
        surface="toolbar"
        label="Mode"
        onPress={onPress}
        onPointerEnter={onPointerEnter}
        onFocus={onFocus}
        accessibilityLabel="Select mode"
      />,
    );
    const trigger = view.getByRole("button", { name: "Select mode" });

    fireEvent.pointerEnter(trigger);
    fireEvent.focus(trigger);

    expect(onPointerEnter).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledTimes(1);
  });
});

describe("PermissionFeatureControl", () => {
  it("opens without changing permissions and applies only an explicit menu choice", () => {
    const onSetFeature = vi.fn();
    const view = render(
      <PermissionFeatureControl
        feature={AUTO_ACCEPT_FEATURE}
        disabled={false}
        onSetFeature={onSetFeature}
      />,
    );
    fireEvent.click(
      view.getByRole("button", {
        name: "agentControls.permissions.title: agentControls.permissions.automatic",
      }),
    );
    expect(onSetFeature).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: "Ask each time" }));
    expect(onSetFeature).toHaveBeenCalledExactlyOnceWith("auto_accept", false);
  });
});

const goalTarget = { serverId: "host", agentId: "agent" };
const selectedGoalTarget = { serverId: "host", agentId: "selected" };
describe("AgentGoalControl", () => {
  beforeEach(() => {
    goalMocks.commands = [{ name: "goal", kind: "command" }];
    goalMocks.connected = true;
    goalMocks.sendMessage.mockReset().mockResolvedValue(undefined);
  });

  it("hides unsupported commands and disables the entry when disconnected", () => {
    goalMocks.commands = [];
    const view = render(<AgentGoalControl target={goalTarget} surface="sheet" />);
    expect(view.queryByRole("button", { name: "agentControls.goal.title" })).toBeNull();
    goalMocks.commands = [{ name: "goal", kind: "command" }];
    goalMocks.connected = false;
    view.rerender(<AgentGoalControl target={goalTarget} surface="sheet" />);
    fireEvent.click(view.getByRole("button", { name: "agentControls.goal.title" }));
    expect(view.queryByRole("dialog")).toBeNull();
    expect(goalMocks.sendMessage).not.toHaveBeenCalled();
  });

  it("opens without submitting, rejects empty/reserved objectives, and resets canceled input", async () => {
    const view = render(<AgentGoalControl target={goalTarget} surface="sheet" />);
    fireEvent.click(view.getByRole("button", { name: "agentControls.goal.title" }));
    expect(goalMocks.sendMessage).not.toHaveBeenCalled();
    const submit = view.getByRole("button", { name: "agentControls.goal.set" });
    fireEvent.click(submit);
    fireEvent.change(view.getByRole("textbox"), { target: { value: "pause" } });
    fireEvent.click(submit);
    expect(goalMocks.sendMessage).not.toHaveBeenCalled();
    fireEvent.change(view.getByRole("textbox"), { target: { value: "unfinished draft" } });
    fireEvent.click(view.getByRole("button", { name: "Close" }));
    fireEvent.click(view.getByRole("button", { name: "agentControls.goal.title" }));
    expect((view.getByRole("textbox") as HTMLInputElement).value).toBe("");
    fireEvent.change(view.getByRole("textbox"), { target: { value: "  完成修复  " } });
    fireEvent.click(view.getByRole("button", { name: "agentControls.goal.set" }));
    await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
    expect(goalMocks.sendMessage).toHaveBeenCalledExactlyOnceWith("agent", "/goal 完成修复");
  });

  it.each(["pause", "resume", "clear"])("sends %s to the selected conversation", async (action) => {
    const view = render(<AgentGoalControl target={selectedGoalTarget} surface="toolbar" />);
    fireEvent.click(view.getByRole("button", { name: "agentControls.goal.title" }));
    fireEvent.click(view.getByRole("button", { name: `agentControls.goal.${action}` }));
    await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
    expect(goalMocks.sendMessage).toHaveBeenCalledExactlyOnceWith("selected", `/goal ${action}`);
  });

  it("keeps failed input for retry and prevents duplicate submissions while pending", async () => {
    let rejectRequest!: (error: Error) => void;
    goalMocks.sendMessage.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectRequest = reject;
        }),
    );
    const view = render(<AgentGoalControl target={goalTarget} surface="sheet" />);
    fireEvent.click(view.getByRole("button", { name: "agentControls.goal.title" }));
    fireEvent.change(view.getByRole("textbox"), { target: { value: "修复测试" } });
    const submit = view.getByRole("button", { name: "agentControls.goal.set" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(goalMocks.sendMessage).toHaveBeenCalledTimes(1);
    rejectRequest(new Error("Disconnected"));
    await waitFor(() => expect(view.getByRole("alert").textContent).toBe("Disconnected"));
    expect((view.getByRole("textbox") as HTMLInputElement).value).toBe("修复测试");
    fireEvent.click(submit);
    await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
    expect(goalMocks.sendMessage).toHaveBeenCalledTimes(2);
  });
});

describe("DesktopControlSlot", () => {
  it("lets the model slot use available width instead of a fixed narrow pixel cap", () => {
    const view = render(
      <>
        <DesktopControlSlot role="model">
          <span>Gemini 4 Neon (High)</span>
        </DesktopControlSlot>
        <DesktopControlSlot role="thinking">
          <span>High</span>
        </DesktopControlSlot>
      </>,
    );
    expect(view.getByTestId("composer-slot-model").style.maxWidth).toBe("100%");
    expect(view.getByTestId("composer-slot-thinking").style.maxWidth).toBe("100px");
  });
});
