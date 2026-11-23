/** @vitest-environment jsdom */
import React from "react";
import { fireEvent, render } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { ComposerSpeedGlyph } from "./glyph";
import { ReasoningPanel } from "./reasoning-panel";

vi.mock("lucide-react-native", async (importOriginal) => ({
  ...(await importOriginal<typeof import("lucide-react-native")>()),
  Zap: ({ fill }: { fill: string }) => <svg fill={fill} />,
}));

it("previews slider movement and sends only the committed provider option", () => {
  vi.stubGlobal("React", React);
  const onSelect = vi.fn();
  const view = render(
    <ReasoningPanel
      model="Example"
      openModels={() => {}}
      disabled={false}
      settings={{
        options: [
          { id: "low", label: "Low" },
          { id: "high", label: "High" },
        ],
        selected: "low",
        label: "Low",
        onSelect,
      }}
    />,
  );
  const slider = view.getByRole("slider");
  fireEvent.input(slider, { target: { value: "1" } });
  expect(slider.getAttribute("aria-valuetext")).toBe("High");
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.change(slider, { target: { value: "1" } });
  expect(onSelect.mock.calls).toEqual([["high"]]);
  view.unmount();
  vi.unstubAllGlobals();
});

it("offers the lightning menu for a model with Standard and Ultrafast tiers", () => {
  vi.stubGlobal("React", React);
  const onSetFeature = vi.fn();
  const view = render(
    <ReasoningPanel
      model="Example"
      openModels={() => {}}
      disabled={false}
      settings={{
        options: [{ id: "high", label: "High" }],
        selected: "high",
        label: "High",
        onSelect: vi.fn(),
        speed: {
          type: "select",
          id: "service_tier",
          label: "Speed",
          value: "default",
          options: [
            { id: "default", label: "Normal", isDefault: true },
            { id: "ultrafast", label: "Ultrafast" },
          ],
        },
        onSetFeature,
      }}
    />,
  );
  fireEvent.click(view.getByTestId("composer-speed-selector"));
  expect(onSetFeature).not.toHaveBeenCalled();
  expect(view.getByTestId("composer-speed-option-default").getAttribute("aria-checked")).toBe(
    "true",
  );
  fireEvent.click(view.getByTestId("composer-speed-option-ultrafast"));
  expect(onSetFeature.mock.calls).toEqual([["service_tier", "ultrafast"]]);
  view.unmount();
  vi.unstubAllGlobals();
});

it("fills the speed control and shows the toolbar bolt only for accelerated tiers", () => {
  vi.stubGlobal("React", React);
  const speed = {
    id: "service_tier",
    type: "select" as const,
    label: "Speed",
    options: [
      { id: "default", label: "Normal", isDefault: true },
      { id: "fast", label: "Fast" },
      { id: "ultrafast", label: "Ultrafast" },
    ],
  };
  const icons = (value: string) => (
    <>
      <ComposerSpeedGlyph speed={{ ...speed, value }} />
      <ComposerSpeedGlyph speed={{ ...speed, value }} indicator />
    </>
  );
  const view = render(icons("default"));
  try {
    for (const value of ["default", "fast", "ultrafast", "default"]) {
      view.rerender(icons(value));
      const fills = Array.from(view.container.querySelectorAll("svg"), (svg) =>
        svg.getAttribute("fill"),
      );
      expect(fills).toEqual(value === "default" ? ["none"] : ["#60a5fa", "#60a5fa"]);
    }
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
