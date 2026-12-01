import { AppState } from "react-native";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ActiveSessionSidebarView } from "./sidebar-view";
import { useUnreadSessions } from "./sidebar-unread";
import { useDismissedSessions } from "./sidebar-dismissed";
import type { AdaptiveRenameModalProps } from "@/components/rename-modal";
import type { HomeSession } from "./model";

const mocks = vi.hoisted(() => ({
  updateAgent: vi.fn(),
  clearAgentAttention: vi.fn().mockResolvedValue(undefined),
  saveFavorite: vi.fn().mockResolvedValue(undefined),
  modal: null as AdaptiveRenameModalProps | null,
  hoverCardTrigger: undefined as "hover" | "contextMenu" | undefined,
  hoverCardOnRename: undefined as ((value: string) => Promise<void>) | undefined,
  hoverCardOnRemove: undefined as (() => void) | undefined,
  hoverCardOnToggleUnread: undefined as (() => void) | undefined,
  hoverCardIsFavorite: undefined as boolean | undefined,
  hoverCardOnToggleFavorite: undefined as (() => void) | undefined,
}));
vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeClient: () => ({
    updateAgent: mocks.updateAgent,
    clearAgentAttention: mocks.clearAgentAttention,
  }),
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
    trigger,
    onRename,
    onToggleUnread,
    isFavorite,
    onToggleFavorite,
    onRemove,
  }: {
    children: React.ReactNode;
    trigger?: "hover" | "contextMenu";
    onRename?: (value: string) => Promise<void>;
    onToggleUnread?: () => void;
    isFavorite?: boolean;
    onToggleFavorite?: () => void;
    onRemove?: () => void;
  }) => {
    mocks.hoverCardTrigger = trigger;
    mocks.hoverCardOnRename = onRename;
    mocks.hoverCardOnToggleUnread = onToggleUnread;
    mocks.hoverCardIsFavorite = isFavorite;
    mocks.hoverCardOnToggleFavorite = onToggleFavorite;
    mocks.hoverCardOnRemove = onRemove;
    return children;
  },
}));
vi.mock("./favorites", () => ({
  FavoriteButton: () => null,
  useFavorites: {
    getState: () => ({
      refresh: vi.fn(),
      document: { revision: 0, entries: [] },
      save: mocks.saveFavorite,
    }),
  },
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
    // Desktop: the row opens the action card on right-click and exposes favorite toggle in recent.
    expect(mocks.hoverCardTrigger).toBe("contextMenu");
    expect(mocks.hoverCardIsFavorite).toBe(true);
    expect(mocks.hoverCardOnToggleFavorite).toBeTypeOf("function");
    act(() => mocks.hoverCardOnToggleFavorite?.());
    expect(mocks.saveFavorite).toHaveBeenCalledWith(
      expect.objectContaining({ serverId: "host-190", agentId: "agent-1", title: "Original" }),
      true,
    );
    expect(
      container.querySelector('[data-testid="sidebar-active-rename-host-190-agent-1"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="sidebar-active-unread-host-190-agent-1"]'),
    ).toBeNull();
    // Hover card inline rename saves to the correct host agent
    expect(mocks.hoverCardOnRename).toBeTypeOf("function");
    mocks.updateAgent.mockClear();
    await act(async () => {
      await mocks.hoverCardOnRename?.("  Inline title  ");
    });
    expect(mocks.updateAgent).toHaveBeenCalledWith("agent-1", { name: "Inline title" });
    // Mark idle session unread and then read again from the hover card
    useUnreadSessions.setState({ unread: [] });
    act(() => mocks.hoverCardOnToggleUnread?.());
    expect(useUnreadSessions.getState().unread).toEqual([JSON.stringify(["host-190", "agent-1"])]);
    expect(
      container.querySelector('[data-testid="sidebar-signal-host-190-agent-1"]')?.textContent,
    ).toBe("homeOverview.signal.unread");
    act(() => mocks.hoverCardOnToggleUnread?.());
    expect(useUnreadSessions.getState().unread).toEqual([]);
    expect(
      container.querySelector('[data-testid="sidebar-signal-host-190-agent-1"]')?.textContent,
    ).toBe("homeOverview.signal.idle");
    // Hover card remove hides the session from recent activity for today
    expect(mocks.hoverCardOnRemove).toBeTypeOf("function");
    act(() =>
      container
        .querySelector('[data-testid="sidebar-tab-favorites"]')!
        .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })),
    );
    expect(mocks.hoverCardTrigger).toBe("contextMenu");
    expect(mocks.hoverCardOnToggleFavorite).toBeUndefined();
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

it("restores a dismissed session when activity advances, including legacy running sessions", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  for (const key of ["window", "document", "navigator", "HTMLElement", "Element", "Node"])
    vi.stubGlobal(key, dom.window[key as keyof Window]);
  vi.stubGlobal("React", React);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(AppState, "addEventListener").mockReturnValue({ remove: vi.fn() });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const key = JSON.stringify(["host-190", "agent-restore"]);
  const initial = {
    state: "idle",
    agent: {
      id: "agent-restore",
      serverId: "host-190",
      serverLabel: "190",
      title: "Restore me",
      provider: "codex",
      cwd: "/repo",
      lastActivityAt: new Date(1000),
    },
  } as HomeSession;
  const render = (session: HomeSession) =>
    root.render(
      <ActiveSessionSidebarView sessions={[session]} loading={false} openSession={vi.fn()} />,
    );
  const row = () =>
    container.querySelector('[data-testid="sidebar-active-session-host-190-agent-restore"]');
  try {
    useDismissedSessions.setState({ day: "", hidden: [], activityAtDismissal: {} });
    await act(async () => render(initial));
    expect(row()).not.toBeNull();
    await act(async () => {
      mocks.hoverCardOnRemove?.();
    });
    expect(row()).toBeNull();
    await act(async () => render(initial));
    expect(row()).toBeNull();
    await act(async () =>
      render({
        ...initial,
        state: "running",
        agent: { ...initial.agent, lastActivityAt: new Date(2000) },
      }),
    );
    expect(row()).not.toBeNull();
    expect(useDismissedSessions.getState().hidden).not.toContain(key);
    await act(async () => {
      useDismissedSessions.setState({
        day: new Date().toDateString(),
        hidden: [key],
        activityAtDismissal: {},
      });
    });
    expect(row()).not.toBeNull();
    await act(async () => {
      useDismissedSessions.getState().dismiss(new Date().toDateString(), key, 2000);
    });
    expect(row()).toBeNull();
    await act(async () => {
      useDismissedSessions.getState().restoreByAgentId("agent-restore");
    });
    expect(row()).not.toBeNull();
  } finally {
    act(() => root.unmount());
    useDismissedSessions.setState({ day: "", hidden: [], activityAtDismissal: {} });
    dom.window.close();
  }
});
