import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { ConversationState, ConversationLayout } from "@/stores/conversation-layout";
import { agentTabTarget } from "@/stores/conversation-layout";
import {
  collectAllTabs,
  findPaneById,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";

/** Independent agent tabs still have session titles even though they have no team membership. */
export function sidebarConversationAgent(
  entry: ConversationLayout,
  ownerHost: string,
  layout = entry.layout,
) {
  const tabs = collectAllTabs(layout.root);
  let tab = tabs.find((candidate) => candidate.tabId === entry.rootTabId);
  const rootTarget = tab && agentTabTarget(tab.target);
  if (rootTarget?.kind !== "agent" || rootTarget.independent) {
    const pane = findPaneById(layout.root, layout.focusedPaneId);
    const independent = tabs.filter((candidate) => {
      const target = agentTabTarget(candidate.target);
      return target?.kind === "agent" && target.independent;
    });
    tab =
      independent.find((candidate) => candidate.tabId === pane?.focusedTabId) ??
      (rootTarget?.kind === "agent" ? tab : independent[0]);
  }
  const target = tab && agentTabTarget(tab.target);
  if (!tab || target?.kind !== "agent") return null;
  return {
    serverId: tab.target.kind === "scoped" ? tab.target.serverId : ownerHost,
    agentId: target.agentId,
  };
}

export function selectedSessionKey(
  state: Pick<ConversationState, "activeConversationByWorkspace" | "conversationsByWorkspace"> & {
    layoutByWorkspace?: Record<string, WorkspaceLayout>;
  },
  workspace: ActiveWorkspaceSelection | null,
): string | null {
  if (!workspace) return null;
  const key = `${workspace.serverId}:${workspace.workspaceId}`;
  const id = state.activeConversationByWorkspace[key];
  const entry = id && state.conversationsByWorkspace[key]?.[id];
  if (!entry || entry.endedAt) return null;
  const agent = sidebarConversationAgent(entry, workspace.serverId, state.layoutByWorkspace?.[key]);
  return agent ? JSON.stringify([agent.serverId, agent.agentId]) : null;
}
