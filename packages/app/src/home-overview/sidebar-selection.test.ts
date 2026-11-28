import { expect, it } from "vitest";
import { selectedSessionKey } from "./sidebar-selection";
import {
  createTabInLayout,
  createWorkspaceLayoutWithExplorerSidebar,
} from "@/stores/workspace-layout-actions";
import type { ConversationLayout } from "@/stores/conversation-layout";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";

const conversation = (id: string, target: WorkspaceTabTarget): ConversationLayout => {
  const result = createTabInLayout({
    layout: createWorkspaceLayoutWithExplorerSidebar(),
    target,
    now: 0,
    placement: { mode: "focused" },
    explorerSidebarPaneId: null,
    createTabId: () => id,
  })!;
  return { id, rootTabId: result.tabId, createdAt: 0, layout: result.layout };
};

it("tracks the selected conversation and its root host, clearing outside the workspace", () => {
  const first = conversation("one", { kind: "agent", agentId: "same-id" });
  const second = conversation("two", {
    kind: "scoped",
    serverId: "remote",
    workspaceId: "other",
    target: { kind: "agent", agentId: "same-id" },
  });
  const state = {
    activeConversationByWorkspace: { "mac:work": "one" },
    conversationsByWorkspace: { "mac:work": { one: first, two: second } },
  };
  const workspace = { serverId: "mac", workspaceId: "work" };
  expect(selectedSessionKey(state, workspace)).toBe(JSON.stringify(["mac", "same-id"]));
  state.activeConversationByWorkspace["mac:work"] = "two";
  expect(selectedSessionKey(state, workspace)).toBe(JSON.stringify(["remote", "same-id"]));
  expect(selectedSessionKey(state, null)).toBeNull();
  expect(selectedSessionKey(state, { ...workspace, workspaceId: "elsewhere" })).toBeNull();
  second.endedAt = "2026-11-12";
  expect(selectedSessionKey(state, workspace)).toBeNull();
});

it("uses the live independent agent when the saved conversation still points to an empty draft", () => {
  const entry = conversation("root", { kind: "draft", draftId: "empty" });
  const key = "mac:work";
  const workspace = { serverId: "mac", workspaceId: "work" };
  const state = {
    activeConversationByWorkspace: { [key]: entry.id },
    conversationsByWorkspace: { [key]: { [entry.id]: entry } },
  };
  expect(selectedSessionKey(state, workspace)).toBeNull();
  const added = createTabInLayout({
    layout: entry.layout,
    target: {
      kind: "scoped",
      serverId: "dev",
      workspaceId: "other",
      target: { kind: "agent", agentId: "gpt", independent: true },
    },
    placement: { mode: "focused" },
    now: 1,
    explorerSidebarPaneId: null,
    createTabId: () => "gpt-tab",
  })!;
  const liveState = { ...state, layoutByWorkspace: { [key]: added.layout } };
  expect(selectedSessionKey(liveState, workspace)).toBe(JSON.stringify(["dev", "gpt"]));
  entry.rootTabId = added.tabId;
  expect(selectedSessionKey(liveState, workspace)).toBe(JSON.stringify(["dev", "gpt"]));
});

it("keeps the team root as the sidebar identity when a sibling tab is focused", () => {
  const entry = conversation("root", { kind: "agent", agentId: "captain" });
  const added = createTabInLayout({
    layout: entry.layout,
    target: { kind: "agent", agentId: "other", independent: true },
    placement: { mode: "focused" },
    now: 1,
    explorerSidebarPaneId: null,
    createTabId: () => "other-tab",
  })!;
  expect(
    selectedSessionKey(
      {
        activeConversationByWorkspace: { "mac:work": entry.id },
        conversationsByWorkspace: { "mac:work": { [entry.id]: entry } },
        layoutByWorkspace: { "mac:work": added.layout },
      },
      { serverId: "mac", workspaceId: "work" },
    ),
  ).toBe(JSON.stringify(["mac", "captain"]));
});
