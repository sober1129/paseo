// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BOUND_SCHEDULE_ID_LABEL } from "@getpaseo/protocol/agent-labels";
import { ConversationScheduleAction } from "./conversation-schedule";

const fixture = vi.hoisted(() => ({
  supported: true,
  connected: true,
  boundId: "",
  hosts: [] as string[],
  scheduleList: vi.fn(),
  scheduleInspect: vi.fn(),
  updateAgent: vi.fn(),
}));
vi.mock("@/runtime/host-features", () => ({ useHostFeature: () => fixture.supported }));
vi.mock("@/runtime/host-runtime", () => ({
  useHostRuntimeIsConnected: () => fixture.connected,
  useHostRuntimeClient: (host: string) => {
    fixture.hosts.push(host);
    return fixture;
  },
}));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: (selector: (state: unknown) => unknown) =>
    selector({
      sessions: {
        remote: {
          agents: new Map([["agent", { labels: { "paseo.bound-schedule-id": fixture.boundId } }]]),
        },
      },
    }),
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/adaptive-modal-sheet", () => ({
  AdaptiveModalSheet: ({
    children,
    footer,
  }: React.PropsWithChildren<{ footer: React.ReactNode }>) => (
    <div role="dialog">
      {children}
      {footer}
    </div>
  ),
}));
const schedule = {
  id: "weekly",
  name: "Weekly review",
  prompt: "Review this week",
  status: "active",
  runs: [],
  cadence: { type: "every", everyMs: 3600000 },
  target: { type: "new-agent", config: { cwd: "/repo", provider: "codex" } },
};
let query: QueryClient;
beforeEach(() => {
  vi.stubGlobal("React", React);
  fixture.boundId = "";
  fixture.supported = true;
  fixture.connected = true;
  fixture.hosts = [];
  fixture.scheduleList.mockReset().mockResolvedValue({
    schedules: [
      schedule,
      { ...schedule, id: "heartbeat", name: "Heartbeat", target: { type: "agent" } },
    ],
  });
  fixture.scheduleInspect.mockReset().mockResolvedValue({ schedule });
  fixture.updateAgent.mockReset().mockResolvedValue(undefined);
  query = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});
afterEach(() => {
  cleanup();
  query.clear();
});
const target = {
  kind: "scoped",
  serverId: "remote",
  workspaceId: "work",
  target: { kind: "agent", agentId: "agent" },
} as const;
function mount() {
  return render(
    <QueryClientProvider client={query}>
      <ConversationScheduleAction serverId="owner" target={target} />
    </QueryClientProvider>,
  );
}
it("uses the active tab's host, excludes heartbeats, and only patches the binding label", async () => {
  mount();
  expect(screen.getAllByTestId("conversation-schedule-open")).toHaveLength(1);
  fireEvent.click(screen.getByTestId("conversation-schedule-open"));
  fireEvent.click(await screen.findByText("Weekly review"));
  expect(screen.queryByText("Heartbeat")).toBeNull();
  fireEvent.click(screen.getByTestId("conversation-schedule-bind"));
  await waitFor(() =>
    expect(fixture.updateAgent).toHaveBeenCalledWith("agent", {
      labels: { [BOUND_SCHEDULE_ID_LABEL]: "weekly" },
    }),
  );
  expect(new Set(fixture.hosts)).toEqual(new Set(["remote"]));
});
it("retains the picker and shows errors when binding fails", async () => {
  fixture.updateAgent.mockRejectedValue(new Error("Connection lost"));
  mount();
  fireEvent.click(screen.getByTestId("conversation-schedule-open"));
  fireEvent.click(await screen.findByText("Weekly review"));
  fireEvent.click(screen.getByTestId("conversation-schedule-bind"));
  await screen.findByRole("alert");
  expect(screen.getByRole("alert").textContent).toContain("Connection lost");
  expect(screen.getByTestId("conversation-schedule-bind")).toBeTruthy();
});
it("allows unlinking a deleted schedule without changing the schedule", async () => {
  fixture.boundId = "deleted";
  fixture.scheduleInspect.mockResolvedValue({ schedule: null, error: "Not found" });
  mount();
  fireEvent.click(screen.getByTestId("conversation-schedule-open"));
  await screen.findByText("scheduleBinding.missing");
  fireEvent.click(screen.getByTestId("conversation-schedule-unbind"));
  await waitFor(() =>
    expect(fixture.updateAgent).toHaveBeenCalledWith("agent", {
      labels: { [BOUND_SCHEDULE_ID_LABEL]: "" },
    }),
  );
});
it("does not call schedule APIs on older hosts", () => {
  fixture.supported = false;
  mount();
  fireEvent.click(screen.getByTestId("conversation-schedule-open"));
  expect(screen.getByText("scheduleBinding.upgrade")).toBeTruthy();
  expect(fixture.scheduleList).not.toHaveBeenCalled();
  expect(fixture.scheduleInspect).not.toHaveBeenCalled();
});
