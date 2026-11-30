import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";

/** Local presentation preference only: never archive or interrupt a daemon session. */
export const useDismissedSessions = create<{
  day: string;
  hidden: string[];
  activityAtDismissal: Record<string, number>;
  dismiss(day: string, key: string, activityAt: number): void;
  restore(keys: string[]): void;
  restoreByAgentId(agentId: string): void;
}>()(
  persist(
    (set) => ({
      day: "",
      hidden: [],
      activityAtDismissal: {},
      dismiss: (day, key, activityAt) =>
        set((state) => ({
          day,
          hidden: Array.from(new Set([...(state.day === day ? state.hidden : []), key])),
          activityAtDismissal: {
            ...(state.day === day ? state.activityAtDismissal : {}),
            [key]: activityAt,
          },
        })),
      restore: (keys) =>
        set((state) => ({ hidden: state.hidden.filter((key) => !keys.includes(key)) })),
      restoreByAgentId: (agentId) =>
        set((state) => ({
          hidden: state.hidden.filter((key) => {
            try {
              const value: unknown = JSON.parse(key);
              return !Array.isArray(value) || value[1] !== agentId;
            } catch {
              return true;
            }
          }),
        })),
    }),
    {
      name: "today-session-dismissals",
      storage: createValidatedPersistStorage(
        AsyncStorage,
        z.object({
          day: z.string(),
          hidden: z.array(z.string()),
          activityAtDismissal: z.record(z.string(), z.number()).optional(),
        }),
      ),
      partialize: ({ day, hidden, activityAtDismissal }) => ({ day, hidden, activityAtDismissal }),
    },
  ),
);
