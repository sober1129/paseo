import { useDismissedSessions } from "./sidebar-dismissed";
import { activeSessionHeightStore } from "./sidebar-height";
import { ActiveSessionSidebarView } from "./sidebar-view";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { within } from "@testing-library/dom";
import { page } from "vitest/browser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18next";
import type { AggregatedAgent } from "@/hooks/use-aggregated-agents";
import { buildHomeSessions } from "./model";
vi.mock("./session-colors", () => ({ useSessionTitleStyle: () => undefined }));
vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeClient: () => null,
}));
vi.mock("@/components/rename-modal", () => ({ AdaptiveRenameModal: () => null }));
vi.mock("./favorites", () => ({
  FavoriteButton: () => null,
  useFavorites: { getState: () => ({ refresh: vi.fn() }) },
}));
vi.mock("@/components/session-hover-card", () => ({
  SessionHoverCard: ({ children }: { children: React.ReactNode }) => children,
}));
beforeEach(async () => {
  vi.stubGlobal("React", React);
  activeSessionHeightStore.setState({ height: 300 });
  useDismissedSessions.setState({ day: "", hidden: [] });
  await i18n.changeLanguage("zh-CN");
});
let root: Root | undefined;
let container: HTMLDivElement;
afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
});
function agent(input: Partial<AggregatedAgent>): AggregatedAgent {
  return {
    id: "same",
    serverId: "mac",
    serverLabel: "Mac",
    title: "Mac task",
    provider: "codex",
    status: "running",
    turn: { phase: "idle", cancellationRequestId: null },
    cwd: "/repo",
    createdAt: new Date(0),
    lastActivityAt: new Date(1000),
    requiresAttention: false,
    attentionReason: null,
    labels: {},
    ...input,
  };
}
it("groups recent activity by day and scrolls through every batch without losing selection or tabs", async () => {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const older = new Date(today.getFullYear() - 1, 0, 2, 12);
  const sessions = buildHomeSessions(
    Array.from({ length: 75 }, (_, index) =>
      agent({
        id: `paged-${String(index).padStart(2, "0")}`,
        title: `Paged conversation ${index}`,
        lastActivityAt: [today, yesterday, older][Math.floor(index / 35)]!,
        status: "idle",
      }),
    ),
    [{ serverId: "mac", label: "Mac", fresh: true, connected: true }],
  );
  const open = vi.fn();
  container = document.createElement("div");
  container.style.cssText = "display:flex;flex-direction:column;width:360px;height:600px";
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root?.render(
      <ActiveSessionSidebarView
        sessions={sessions}
        selectedKey='["mac","paged-74"]'
        loading={false}
        openSession={open}
      />,
    ),
  );
  const ui = within(container);
  await vi.waitFor(() => expect(ui.getByText("今天")).toBeTruthy());
  expect(ui.queryByText("Paged conversation 74")).toBeNull();
  const list = ui.getByTestId("recent-sessions-list");
  const tabTop = ui.getByTestId("sidebar-tab-recent").getBoundingClientRect().top;
  const observed = new Set<string>();
  for (let index = 0; index < 30; index++) {
    list.scrollTop += 220;
    await new Promise((resolve) => setTimeout(resolve, 100));
    for (const header of ui.queryAllByTestId("recent-date-header"))
      observed.add(header.textContent ?? "");
    if (ui.queryByText("Paged conversation 74") && !ui.queryByTestId("recent-load-more")) break;
  }
  await vi.waitFor(() => expect(ui.getByText("Paged conversation 74")).toBeTruthy());
  const yesterdayLabel = yesterday.toLocaleDateString("zh-CN", {
    year: yesterday.getFullYear() === today.getFullYear() ? undefined : "numeric",
    month: "long",
    day: "numeric",
  });
  expect(observed.has(yesterdayLabel)).toBe(true);
  expect([...observed].some((text) => text.includes(String(older.getFullYear())))).toBe(true);
  expect(ui.getByTestId("sidebar-tab-recent").getBoundingClientRect().top).toBe(tabTop);
  expect(list.scrollTop).toBeGreaterThan(1000);
  expect(ui.queryByTestId("recent-load-more")).toBeNull();
  act(() => ui.getByText("Paged conversation 74").click());
  expect(open).toHaveBeenCalledExactlyOnceWith("mac", "paged-74");
  await page.screenshot({ path: "/private/tmp/paseo-recent-date-groups.png" });
});

it("replaces Today with the calendar date when the open sidebar crosses midnight", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  try {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59));
    const sessions = buildHomeSessions([agent({ lastActivityAt: new Date() })], [
      { serverId: "mac", label: "Mac", fresh: true, connected: true },
    ]);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() =>
      root?.render(
        <ActiveSessionSidebarView sessions={sessions} loading={false} openSession={vi.fn()} />,
      ),
    );
    const header = () => within(container).getByTestId("recent-date-header").textContent;
    expect(header()).toBe("今天");
    await act(() => vi.advanceTimersByTimeAsync(1100));
    expect(header()).toBe("2026年12月31日");
  } finally {
    vi.useRealTimers();
  }
});
