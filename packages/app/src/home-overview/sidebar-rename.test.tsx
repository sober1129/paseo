import { AppState } from "react-native";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ActiveSessionSidebarView } from "./sidebar-view";
import type { AdaptiveRenameModalProps } from "@/components/rename-modal";
import type { HomeSession } from "./model";

const mocks = vi.hoisted(() => ({
  updateAgent: vi.fn(),
  modal: null as AdaptiveRenameModalProps | null,
  hoverCardOnRename: undefined as (() => void) | undefined,
}));
vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeClient: () => ({ updateAgent: mocks.updateAgent }),
}));
vi.mock("@/components/rename-modal", () => ({
  AdaptiveRenameModal: (props: AdaptiveRenameModalProps) => {
    mocks.modal = props;
    return null;
  },
}));
vi.mock("@/components/session-hover-card", () => ({
  SessionHoverCard: ({
    children,
    onRename,
  }: {
    children: React.ReactNode;
    onRename?: () => void;
  }) => {
    mocks.hoverCardOnRename = onRename;
    return children;
  },
}));
vi.mock("./favorites", () => ({
  FavoriteButton: () => null,
  useFavorites: { getState: () => ({ refresh: vi.fn() }) },
}));
vi.mock("@/components/resize-handle", () => ({ ResizeHandle: () => null }));
vi.mock("@/components/ui/tooltip", () => {
  const Wrapper = ({ children }: { children: React.ReactNode }) => children;
  return { Tooltip: Wrapper, TooltipTrigger: Wrapper, TooltipContent: () => null };
});
vi.mock("@/components/ui/button", () => ({
  Button: ({
    onPress,
    testID,
    accessibilityLabel,
  }: {
    onPress?: () => void;
    testID?: string;
    accessibilityLabel?: string;
  }) => (
    <button type="button" data-testid={testID} aria-label={accessibilityLabel} onClick={onPress} />
  ),
}));
vi.mock("@/constants/platform", () => ({ isWeb: true, isNative: false }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("opens rename on double click in both recent and favorites and saves to the correct host agent", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  for (const key of ["window", "document", "navigator", "HTMLElement", "Element", "Node"])
    vi.stubGlobal(key, dom.window[key as keyof Window]);
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.appendChild(container);
  vi.spyOn(AppState, "addEventListener").mockReturnValue({ remove: vi.fn() });
  const root = createRoot(container);
  const open = vi.fn();
  const session = {
    state: "idle",
    agent: {
      id: "agent-1",
      serverId: "host-190",
      serverLabel: "190",
      title: "Original",
      provider: "codex",
      cwd: "/repo",
      lastActivityAt: new Date(),
    },
  } as HomeSession;
  try {
    await act(async () =>
      root.render(
        <ActiveSessionSidebarView
          sessions={[session]}
          favorites={[
            {
              serverId: "host-190",
              agentId: "agent-1",
              title: "Original",
              hostLabel: "190",
              addedAt: Date.now(),
            },
          ]}
          loading={false}
          openSession={open}
        />,
      ),
    );
    const row = () =>
      container.querySelector('[data-testid="sidebar-active-session-host-190-agent-1"]')!;
    act(() =>
      row().dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, detail: 1 })),
    );
    expect(open).toHaveBeenCalledOnce();
    act(() =>
      row().dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, detail: 2 })),
    );
    expect(mocks.modal?.visible).toBe(true);
    expect(mocks.modal?.initialValue).toBe("Original");
    expect(open).toHaveBeenCalledOnce();
    await mocks.modal!.onSubmit("  New title  ");
    expect(mocks.updateAgent).toHaveBeenCalledWith("agent-1", { name: "New title" });
    act(() => mocks.modal!.onClose());
    expect(mocks.modal?.visible).toBe(false);
    // Row rename button in recent list opens modal without opening the session
    const renameButton = container.querySelector(
      '[data-testid="sidebar-active-rename-host-190-agent-1"]',
    )!;
    act(() =>
      renameButton.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })),
    );
    expect(mocks.modal?.visible).toBe(true);
    expect(open).toHaveBeenCalledOnce();
    act(() => mocks.modal!.onClose());
    expect(mocks.modal?.visible).toBe(false);
    // Hover card rename action also opens modal
    expect(mocks.hoverCardOnRename).toBeTypeOf("function");
    act(() => mocks.hoverCardOnRename?.());
    expect(mocks.modal?.visible).toBe(true);
    act(() => mocks.modal!.onClose());
    expect(mocks.modal?.visible).toBe(false);
    act(() =>
      container
        .querySelector('[data-testid="sidebar-tab-favorites"]')!
        .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })),
    );
    act(() =>
      row().dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, detail: 2 })),
    );
    expect(mocks.modal?.visible).toBe(true);
    mocks.updateAgent.mockRejectedValueOnce(new Error("offline"));
    await expect(mocks.modal!.onSubmit("Retry title")).rejects.toThrow("offline");
  } finally {
    act(() => root.unmount());
    dom.window.close();
  }
});
