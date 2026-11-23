// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useLimitedSidebarGroup } from "./use-limited-sidebar-group";

it("reveals ten more entries per click and collapses after the last page", () => {
  const items = Array.from({ length: 25 }, (_, index) => index);
  const { result } = renderHook(() => useLimitedSidebarGroup(items));
  expect(result.current.visibleItems).toEqual(items.slice(0, 10));

  for (const count of [20, 25, 10]) {
    act(() => result.current.toggleExpanded());
    expect(result.current.visibleItems).toEqual(items.slice(0, count));
    expect(result.current.expanded).toBe(count === items.length);
  }
});

it("only offers pagination above ten entries", () => {
  const { result, rerender } = renderHook((count: number) => useLimitedSidebarGroup(Array(count)), {
    initialProps: 10,
  });
  expect(result.current.canToggle).toBe(false);
  rerender(11);
  expect(result.current.canToggle).toBe(true);
});
