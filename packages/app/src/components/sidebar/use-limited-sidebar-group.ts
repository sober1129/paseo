import { useCallback, useMemo, useState } from "react";

const PAGE_SIZE = 10;

export function useLimitedSidebarGroup<T>(items: readonly T[]) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const visibleItems = useMemo(() => items.slice(0, limit), [items, limit]);
  const canToggle = items.length > PAGE_SIZE;
  const expanded = canToggle && limit >= items.length;
  const toggleExpanded = useCallback(() => {
    setLimit((current) => (current >= items.length ? PAGE_SIZE : current + PAGE_SIZE));
  }, [items.length]);

  return { visibleItems, expanded, canToggle, toggleExpanded };
}
