import { expect, it } from "vitest";
import { createSessionColorsStore } from "./session-colors-store";
import type { SessionColorsDocument } from "@/hosts/shared-session-colors";

it("keeps acknowledged colors across stale reads and failed saves, and restores default", async () => {
  const entry = { serverId: "srv_mac", agentId: "a", color: "blue" as const };
  let finishRead!: (document: SessionColorsDocument) => void;
  let fail = false;
  const store = createSessionColorsStore(async (input) => {
    if (!input)
      return new Promise((resolve) => {
        finishRead = resolve;
      });
    if (fail) throw new Error("Offline");
    return { revision: input.color ? 2 : 3, entries: input.color ? [entry] : [] };
  });
  const read = store.getState().refresh();
  await store.getState().save(entry);
  finishRead({ revision: 1, entries: [] });
  await read;
  expect(store.getState().document.entries).toEqual([entry]);
  fail = true;
  await expect(store.getState().save({ ...entry, color: "red" })).rejects.toThrow("Offline");
  expect(store.getState().document.entries).toEqual([entry]);
  expect(store.getState().pending).toEqual([]);
  fail = false;
  await store.getState().save({ ...entry, color: null });
  expect(store.getState().document.entries).toEqual([]);
});
