import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Terminal } from "@xterm/xterm";
import { test, expect } from "../support/fixtures";
import { clickNewTerminal, gotoWorkspace } from "../support/helpers/launcher";
import { TerminalE2EHarness } from "../support/helpers/terminal-dsl";
import { getTerminalBufferText, waitForTerminalContent } from "../support/helpers/terminal-perf";

const OSC11_CAPTURE_SCRIPT = `
let captured = Buffer.alloc(0);

function finish() {
  process.stdout.write("PASEO_OSC11_CAPTURE:" + JSON.stringify(captured.toString("latin1")) + "\\n");
  process.exit(0);
}

process.stdout.write("\\x1b]11;?\\x07");
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
process.stdin.on("data", (chunk) => {
  captured = Buffer.concat([captured, chunk]);
  if (captured.includes(Buffer.from("rgb:"))) {
    finish();
  }
});
setTimeout(finish, 700);
`;

test.describe("Terminal protocol queries", () => {
  let harness: TerminalE2EHarness;

  test.beforeAll(async () => {
    harness = await TerminalE2EHarness.create({ tempPrefix: "terminal-protocol-query-" });
    await writeFile(path.join(harness.tempRepo.path, "osc11-capture.cjs"), OSC11_CAPTURE_SCRIPT);
  });

  test.afterAll(async () => {
    await harness?.cleanup();
  });

  test("does not send browser OSC 11 color-query replies back to the PTY", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await gotoWorkspace(page, harness.workspaceId);
    await clickNewTerminal(page);
    const tab = page
      .locator('[data-testid^="workspace-tab-terminal_"]')
      .filter({ visible: true })
      .first();
    await expect(tab).toBeVisible();
    const terminalId = (await tab.getAttribute("data-testid"))!.slice(
      "workspace-tab-terminal_".length,
    );
    try {
      await harness.setupPrompt(page);
      const terminal = harness.terminalSurface(page);
      await expect(terminal).toHaveCSS("background-color", "rgb(24, 24, 27)");
      const foreground = await page.evaluate(
        () =>
          (window as Window & { __paseoTerminal?: Terminal }).__paseoTerminal?.options.theme
            ?.foreground,
      );
      expect(foreground).toBe("#fafafa");
      await terminal.pressSequentially("node osc11-capture.cjs\n", { delay: 0 });

      await waitForTerminalContent(page, (text) => text.includes("PASEO_OSC11_CAPTURE:"), 10_000);
      await page.waitForTimeout(500);

      const text = await getTerminalBufferText(page);

      expect(text).toContain("rgb:0b0b/0b0b/0b0b");
      expect(text).not.toContain("rgb:ffff/ffff/ffff");
    } finally {
      await harness.killTerminal(terminalId);
    }
  });
});
