import { builtinSidebarNavLabelKey, type SidebarNavPreference } from "./model";

export const BOTTOM_MENU_IDS = [
  "new-workspace",
  "history",
  "search",
  "schedules",
  "add-project",
  "usage",
  "hosts",
] as const;
export type BottomMenuId = (typeof BOTTOM_MENU_IDS)[number];
export type BottomMenuItem = SidebarNavPreference & { key: BottomMenuId };

export function bottomMenuLabelKey(id: BottomMenuId): string {
  if (id === "add-project") return "sidebar.actions.addProject";
  if (id === "hosts") return "sidebar.actions.hosts";
  return builtinSidebarNavLabelKey(id);
}

export function resolveBottomMenuItems(settings: {
  bottomMenuItems: readonly SidebarNavPreference[];
  sidebarNavItems: readonly SidebarNavPreference[];
}): BottomMenuItem[] {
  // Preserve the old navigation order. The old footer preference controlled a summary,
  // not the Usage icon, which has always been visible.
  const preferences = settings.bottomMenuItems.length
    ? settings.bottomMenuItems
    : settings.sidebarNavItems;
  const items: BottomMenuItem[] = [];
  const placed = new Set<string>();
  for (const preference of preferences) {
    const key = BOTTOM_MENU_IDS.find((id) => id === preference.key);
    if (!key || placed.has(key)) continue;
    items.push({ key, visible: preference.visible });
    placed.add(key);
  }
  for (const key of BOTTOM_MENU_IDS) {
    if (!placed.has(key)) items.push({ key, visible: true });
  }
  return items;
}
