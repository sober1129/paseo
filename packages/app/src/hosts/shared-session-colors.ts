import { z } from "zod";
import { FavoriteSchema } from "./shared-favorites";

export const SESSION_TITLE_COLORS = ["red", "yellow", "blue", "green"] as const;
export type SessionTitleColor = (typeof SESSION_TITLE_COLORS)[number];
const entrySchema = z.strictObject({
  serverId: FavoriteSchema.shape.serverId,
  agentId: FavoriteSchema.shape.agentId,
  color: z.enum(SESSION_TITLE_COLORS),
});
export const SessionColorsDocumentSchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  entries: z.array(entrySchema).max(10000),
});
export type SessionColorsDocument = z.infer<typeof SessionColorsDocumentSchema>;
export type SessionColorMutation = Omit<z.infer<typeof entrySchema>, "color"> & {
  color: SessionTitleColor | null;
};
