import { useCallback, useMemo } from "react";
import { useAppSettings } from "@/hooks/use-settings";
import { resolveBottomMenuItems } from "./bottom-menu";
import { moveSidebarNavItem, setSidebarNavItemVisible } from "./model";

export function useBottomMenu() {
  const { settings, updateSettings } = useAppSettings();
  const { bottomMenuItems, sidebarNavItems } = settings;
  const items = useMemo(
    () => resolveBottomMenuItems({ bottomMenuItems, sidebarNavItems }),
    [bottomMenuItems, sidebarNavItems],
  );
  const setVisible = useCallback(
    (key: string, visible: boolean) => {
      void updateSettings((current) => ({
        bottomMenuItems: setSidebarNavItemVisible({
          items: resolveBottomMenuItems(current),
          previous: current.bottomMenuItems,
          key,
          visible,
        }),
      }));
    },
    [updateSettings],
  );
  const move = useCallback(
    (key: string, direction: "up" | "down") => {
      void updateSettings((current) => ({
        bottomMenuItems: moveSidebarNavItem({
          items: resolveBottomMenuItems(current),
          previous: current.bottomMenuItems,
          key,
          direction,
        }),
      }));
    },
    [updateSettings],
  );
  return { items, setVisible, move };
}
