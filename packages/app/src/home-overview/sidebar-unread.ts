import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";

function matchesAgentId(key: string, agentId: string): boolean {
  try {
    const parsed: unknown = JSON.parse(key);
    return Array.isArray(parsed) && parsed[1] === agentId;
  } catch {
    return false;
  }
}

/** Local presentation preference for manually keeping sessions highlighted as unread. */
export const useUnreadSessions = create<{
  unread: string[];
  markUnread(key: string): void;
  markRead(key: string): void;
  clearByAgentId(agentId: string): void;
}>()(
  persist(
    (set) => ({
      unread: [],
      markUnread: (key) =>
        set((state) => ({
          unread: state.unread.includes(key) ? state.unread : [...state.unread, key],
        })),
      markRead: (key) =>
        set((state) => ({
          unread: state.unread.filter((entry) => entry !== key),
        })),
      clearByAgentId: (agentId) =>
        set((state) => ({
          unread: state.unread.filter((entry) => !matchesAgentId(entry, agentId)),
        })),
    }),
    {
      name: "sidebar-unread-sessions",
      storage: createValidatedPersistStorage(
        AsyncStorage,
        z.object({ unread: z.array(z.string()) }),
      ),
      partialize: ({ unread }) => ({ unread }),
    },
  ),
);
