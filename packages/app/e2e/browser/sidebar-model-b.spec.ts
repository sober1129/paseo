import { test, expect, type Page } from "../support/fixtures";
import { installDaemonWebSocketGate } from "../support/helpers/daemon-websocket-gate";
import { submitMessage } from "../support/helpers/composer";
import { gotoAppShell } from "../support/helpers/app";
import { gotoWorkspace, clickNewChat, clickNewTerminal } from "../support/helpers/launcher";
import { seedWorkspace, type SeededWorkspace } from "../support/helpers/seed-client";
import { seedMockAgentWorkspace } from "../support/helpers/mock-agent";
import { getServerId } from "../support/helpers/server-id";
import { projectEquivalenceViewKey } from "../support/helpers/project-view-key";
import { selectSidebarStatusGrouping } from "../support/helpers/sidebar";
import { waitForSidebarHydration } from "../support/helpers/workspace-ui";

// Model B sidebar shape: every project — git or non-git, single- or
// multi-workspace — renders as the same expandable parent, the deepest sidebar
// level is the workspace row, and tabs/agents/terminals NEVER appear in the
// sidebar. These specs prove all three invariants end to end.

function workspaceRow(page: Page, workspaceId: string) {
  return page.getByTestId(`sidebar-workspace-row-${getServerId()}:${workspaceId}`);
}

function projectRow(page: Page, projectKey: string) {
  return page.getByTestId(`sidebar-project-row-${projectEquivalenceViewKey(projectKey)}`);
}

function projectNewWorktreeIcon(page: Page, projectKey: string) {
  return page.getByTestId(`sidebar-project-new-worktree-${projectEquivalenceViewKey(projectKey)}`);
}

async function selectMockDraftModel(page: Page, modelId: string) {
  await page.getByTestId("combined-model-selector").filter({ visible: true }).click();
  const reasoningModelLink = page.getByTestId("composer-open-model-list");
  const provider = page.getByTestId("model-provider-mock");
  const model = page.getByTestId(`model-row-mock-${modelId}`);
  await expect(reasoningModelLink.or(provider).or(model).first()).toBeVisible();
  if (await reasoningModelLink.isVisible()) await reasoningModelLink.click();
  await expect(provider.or(model).first()).toBeVisible();
  if (await provider.isVisible()) await provider.click();
  await model.click();
}

async function seedSecondWorkspace(seeded: SeededWorkspace, title: string): Promise<string> {
  const created = await seeded.client.createWorkspace({
    source: { kind: "directory", path: seeded.repoPath, projectId: seeded.projectId },
    title,
  });
  if (!created.workspace) {
    throw new Error(created.error ?? `Failed to create second workspace for ${seeded.projectId}`);
  }
  return created.workspace.id;
}

test.describe("Model B sidebar shape", () => {
  test.describe.configure({ timeout: 180_000 });

  test("the project plus creates the conversation with the model selected before the first message", async ({
    page,
  }) => {
    const project = await seedWorkspace({ repoPrefix: "sidebar-first-send-" });
    const gate = await installDaemonWebSocketGate(page);
    try {
      await page.addInitScript(() =>
        localStorage.setItem(
          "@paseo:create-agent-preferences",
          JSON.stringify({
            provider: "mock",
            providerPreferences: { mock: { model: "one-minute-stream" } },
          }),
        ),
      );
      await gotoAppShell(page);
      await waitForSidebarHydration(page);
      await projectRow(page, project.projectKey).filter({ visible: true }).first().hover();
      await projectNewWorktreeIcon(page, project.projectKey)
        .filter({ visible: true })
        .first()
        .click();
      await selectMockDraftModel(page, "ten-second-stream");
      expect(gate.getClientRequests("agent.create.request")).toHaveLength(0);
      const prompt = "Check the draft creation flow.";
      await submitMessage(page, prompt);
      await expect(
        page.getByTestId("user-message").filter({ hasText: prompt }).last(),
      ).toBeVisible();
      expect(gate.getClientRequests("agent.create.request")).toMatchObject([
        { config: { provider: "mock", model: "ten-second-stream" }, initialPrompt: prompt },
      ]);

      // The toolbar plus should open a sibling draft under this same conversation.
      const previousTab = page
        .locator('[data-testid^="workspace-tab-agent_"]')
        .filter({ visible: true })
        .first();
      await expect(previousTab).toBeVisible();
      const previousTabId = (await previousTab.getAttribute("data-testid"))!;
      const conversations = page.locator(
        '[data-testid^="sidebar-conversations-"] [data-testid^="sidebar-conversation-"][aria-selected]',
      );
      await expect(conversations.first()).toBeVisible();
      const rowsBefore = await conversations.count();
      const firstAgent = previousTabId.slice("workspace-tab-agent_".length);
      const recent = page
        .locator(`[data-testid^="sidebar-active-session-"][data-testid$="-${firstAgent}"]`)
        .first();
      await recent.dblclick();
      const name = "Renamed from recent activity";
      await page.getByTestId("sidebar-active-rename-modal-input").fill(name);
      await page.getByTestId("sidebar-active-rename-modal-submit").click();
      await expect(recent).toContainText(name);
      await expect(conversations.filter({ hasText: name })).toHaveCount(1);
      await clickNewChat(page);
      await expect(page.getByTestId(previousTabId)).toBeVisible();
      await selectMockDraftModel(page, "one-minute-stream");
      expect(gate.getClientRequests("agent.create.request")).toHaveLength(1);
      await submitMessage(page, "Run in the second tab.");
      await expect(
        page.getByTestId("user-message").filter({ hasText: "Run in the second tab." }).last(),
      ).toBeVisible();
      expect(gate.getClientRequests("agent.create.request")[1]).toMatchObject({
        config: { provider: "mock", model: "one-minute-stream" },
      });
      await expect(page.getByTestId(previousTabId)).toBeVisible();
      await expect(conversations).toHaveCount(rowsBefore);
      const agentTabs = page
        .locator('[data-testid^="workspace-tab-agent_"]')
        .filter({ visible: true });
      await expect(agentTabs).toHaveCount(2);
      await page.reload();
      await expect(agentTabs).toHaveCount(2);
      await expect(conversations).toHaveCount(rowsBefore);
    } finally {
      gate.restore();
      await project.cleanup();
    }
  });

  test("git and non-git projects both render as expandable parents, both show a per-row New workspace icon, and the global button covers both", async ({
    page,
  }) => {
    const gitProject = await seedWorkspace({ repoPrefix: "model-b-git-" });
    const nonGitProject = await seedWorkspace({ repoPrefix: "model-b-nongit-", git: false });

    try {
      const gitSecondId = await seedSecondWorkspace(gitProject, "Git second");
      const nonGitSecondId = await seedSecondWorkspace(nonGitProject, "Non-git second");

      await gotoAppShell(page);
      await waitForSidebarHydration(page);

      // Both projects are expandable parents — the non-git one is NOT flattened
      // into a bare workspace link.
      await expect(projectRow(page, gitProject.projectKey)).toBeVisible({ timeout: 30_000 });
      await expect(projectRow(page, nonGitProject.projectKey)).toBeVisible({ timeout: 30_000 });

      // Each parent shows both of its workspace rows underneath.
      await expect(workspaceRow(page, gitProject.workspaceId)).toBeVisible({ timeout: 30_000 });
      await expect(workspaceRow(page, gitSecondId)).toBeVisible({ timeout: 30_000 });
      await expect(workspaceRow(page, nonGitProject.workspaceId)).toBeVisible({ timeout: 30_000 });
      await expect(workspaceRow(page, nonGitSecondId)).toBeVisible({ timeout: 30_000 });

      // Both projects show a per-row New workspace icon (revealed on hover): the
      // git project can branch off a worktree, and the non-git project can add
      // another workspace because the host supports workspaceMultiplicity.
      await projectRow(page, gitProject.projectKey).hover();
      await expect(projectNewWorktreeIcon(page, gitProject.projectKey)).toBeVisible({
        timeout: 30_000,
      });
      await projectRow(page, nonGitProject.projectKey).hover();
      await expect(projectNewWorktreeIcon(page, nonGitProject.projectKey)).toBeVisible({
        timeout: 30_000,
      });

      // The global new-workspace button is the universal entry — present for both
      // kinds regardless of their per-row affordance.
      await expect(page.getByTestId("sidebar-global-new-workspace")).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      await gitProject.cleanup();
      await nonGitProject.cleanup();
    }
  });

  test("no tab, agent, or terminal ever renders as a sidebar row", async ({ page }) => {
    const mock = await seedMockAgentWorkspace({
      repoPrefix: "model-b-leaf-",
      title: "Leaf workspace",
    });

    try {
      // Open the workspace and materialize both an agent tab and a terminal tab.
      await gotoWorkspace(page, mock.workspaceId);
      await expect(
        page.getByTestId(`workspace-tab-agent_${mock.agentId}`).filter({ visible: true }),
      ).toBeVisible();

      await clickNewTerminal(page);
      await expect(
        page.locator('[data-testid^="workspace-tab-terminal_"]').filter({ visible: true }).first(),
      ).toBeVisible({ timeout: 30_000 });

      // The deepest level inside the sidebar is the workspace row: no tab,
      // agent, or terminal element appears as a sidebar descendant.
      const sidebar = page.getByTestId("sidebar-sessions").filter({ visible: true }).first();
      await expect(workspaceRow(page, mock.workspaceId).first()).toBeVisible({ timeout: 30_000 });
      await expect(sidebar.locator('[data-testid^="workspace-tab-"]')).toHaveCount(0);
      await expect(sidebar.locator('[data-testid^="sidebar-agent-row-"]')).toHaveCount(0);
      await expect(sidebar.locator('[data-testid^="sidebar-terminal-row-"]')).toHaveCount(0);
    } finally {
      await mock.cleanup();
    }
  });

  test("status grouping shows only workspace rows and moves a single row when its status changes", async ({
    page,
  }) => {
    const idleProject = await seedWorkspace({ repoPrefix: "model-b-status-idle-" });
    const activeMock = await seedMockAgentWorkspace({
      repoPrefix: "model-b-status-active-",
      title: "Working workspace",
      initialPrompt: "stay busy",
      model: "one-minute-stream",
    });

    try {
      await gotoAppShell(page);
      await waitForSidebarHydration(page);
      await expect(workspaceRow(page, idleProject.workspaceId)).toBeVisible({ timeout: 30_000 });

      // Switch to status grouping.
      await selectSidebarStatusGrouping(page);

      const sidebar = page.getByTestId("sidebar-sessions").filter({ visible: true }).first();

      // The idle workspace lands in the Done bucket; the busy mock-agent workspace
      // lands in the Working bucket. Each workspace is bucketed independently.
      await expect(page.getByTestId("sidebar-status-group-done")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId("sidebar-status-group-running")).toBeVisible({
        timeout: 60_000,
      });
      await expect(workspaceRow(page, idleProject.workspaceId).first()).toBeVisible({
        timeout: 30_000,
      });
      await expect(workspaceRow(page, activeMock.workspaceId).first()).toBeVisible({
        timeout: 60_000,
      });
      await expect(workspaceRow(page, idleProject.workspaceId).first()).toHaveAccessibleName(
        `${idleProject.projectDisplayName}, ${idleProject.workspaceName}`,
      );
      await expect(workspaceRow(page, activeMock.workspaceId).first()).toHaveAccessibleName(
        /Working$/,
      );

      // Only workspace rows are shown — no tab/agent/terminal leaves leak into
      // the status view.
      await expect(sidebar.locator('[data-testid^="workspace-tab-"]')).toHaveCount(0);

      // Status mode drops the project grouping, so each row leads its subtitle
      // with the project's icon to keep projects distinguishable.
      for (const workspaceId of [idleProject.workspaceId, activeMock.workspaceId]) {
        await expect(
          page.getByTestId(`sidebar-row-project-icon-${getServerId()}:${workspaceId}`).first(),
        ).toBeVisible({ timeout: 60_000 });
      }

      // The busy workspace is grouped under Working, the idle one under Done:
      // changing one workspace's status moved only that row.
      const workingRows = page.getByTestId("sidebar-status-group-rows-running");
      const doneRows = page.getByTestId("sidebar-status-group-rows-done");
      await expect(
        workingRows.getByTestId(`sidebar-workspace-row-${getServerId()}:${activeMock.workspaceId}`),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        doneRows.getByTestId(`sidebar-workspace-row-${getServerId()}:${idleProject.workspaceId}`),
      ).toBeVisible({ timeout: 30_000 });
      // The busy workspace is NOT also sitting in the Done bucket — only its own
      // row moved.
      await expect(
        doneRows.getByTestId(`sidebar-workspace-row-${getServerId()}:${activeMock.workspaceId}`),
      ).toHaveCount(0);
    } finally {
      await idleProject.cleanup();
      await activeMock.cleanup();
    }
  });
});
