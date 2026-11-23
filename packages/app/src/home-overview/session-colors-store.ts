import { favoriteKey } from "@/hosts/shared-favorites";
import { create } from "zustand";
import {
  type SessionColorMutation,
  type SessionColorsDocument,
} from "@/hosts/shared-session-colors";

export function createSessionColorsStore(
  request: (input?: SessionColorMutation) => Promise<SessionColorsDocument>,
) {
  return create<{
    document: SessionColorsDocument;
    error: string | null;
    pending: string[];
    refresh(): Promise<void>;
    save(input: SessionColorMutation): Promise<void>;
  }>((set, get) => {
    const accept = (document: SessionColorsDocument) =>
      set((state) => ({
        document: document.revision >= state.document.revision ? document : state.document,
        error: null,
      }));
    const fail = (error: unknown) =>
      set({ error: error instanceof Error ? error.message : String(error) });
    return {
      document: { revision: 0, entries: [] },
      error: null,
      pending: [],
      refresh: async () => {
        try {
          accept(await request());
        } catch (error) {
          fail(error);
        }
      },
      save: async (input) => {
        const key = favoriteKey(input);
        if (get().pending.includes(key)) return;
        set((state) => ({ pending: [...state.pending, key] }));
        try {
          accept(await request(input));
        } catch (error) {
          fail(error);
          throw error;
        } finally {
          set((state) => ({ pending: state.pending.filter((entry) => entry !== key) }));
        }
      },
    };
  });
}
