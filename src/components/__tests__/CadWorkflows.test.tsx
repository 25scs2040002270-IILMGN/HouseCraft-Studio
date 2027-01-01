import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { HouseCraftApp } from "@/components/HouseCraftApp";
import { useCadStore } from "@/store/useCadStore";
import { createEmptyProject } from "@/engine/defaults";

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

function getSvg(): SVGSVGElement {
  const svg = document.getElementById("cad-workspace-svg");
  if (!svg) throw new Error("CAD workspace SVG not found");
  // Mock pointer capture methods missing in jsdom
  svg.setPointerCapture = () => {};
  svg.releasePointerCapture = () => {};
  svg.hasPointerCapture = () => false;
  return svg as unknown as SVGSVGElement;
}

describe("CAD Workspace End-to-End Tool & Modal Workflows", () => {
  beforeEach(() => {
    useCadStore.getState().initFromProject(createEmptyProject("Workflow Plan", "ft"), true);
    useCadStore.getState().setViewportSize(1000, 700);
  });

  it("draws lines, walls, rectangles, circles, rooms, and measures via pointer events", async () => {
    await act(async () => {
      render(<HouseCraftApp />);
    });
    const svg = getSvg();

    // 1. Draw a Line
    act(() => {
      fireEvent.click(document.querySelector('[data-tool="line"]')!);
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 200, clientY: 200 });
      fireEvent.pointerMove(svg, { clientX: 400, clientY: 200 });
      fireEvent.pointerDown(svg, { button: 0, clientX: 400, clientY: 200 });
    });
    expect(useCadStore.getState().history.present).toHaveLength(1);
    expect(useCadStore.getState().history.present[0].type).toBe("line");

    // 2. Draw a Wall
    act(() => {
      fireEvent.click(document.querySelector('[data-tool="wall"]')!);
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 200, clientY: 300 });
      fireEvent.pointerMove(svg, { clientX: 500, clientY: 300 });
      fireEvent.pointerDown(svg, { button: 0, clientX: 500, clientY: 300 });
    });
    expect(useCadStore.getState().history.present).toHaveLength(2);
    expect(useCadStore.getState().history.present[1].type).toBe("wall");

    // 3. Draw a Rectangle
    act(() => {
      fireEvent.click(document.querySelector('[data-tool="rectangle"]')!);
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 150, clientY: 150 });
      fireEvent.pointerMove(svg, { clientX: 350, clientY: 320 });
      fireEvent.pointerDown(svg, { button: 0, clientX: 350, clientY: 320 });
    });
    expect(useCadStore.getState().history.present).toHaveLength(3);
    expect(useCadStore.getState().history.present[2].type).toBe("rectangle");

    // 4. Draw a Circle
    act(() => {
      fireEvent.click(document.querySelector('[data-tool="circle"]')!);
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 600, clientY: 300 });
      fireEvent.pointerMove(svg, { clientX: 700, clientY: 300 });
      fireEvent.pointerDown(svg, { button: 0, clientX: 700, clientY: 300 });
    });
    expect(useCadStore.getState().history.present).toHaveLength(4);
    expect(useCadStore.getState().history.present[3].type).toBe("circle");

    // 5. Draw a Room (3 points + double-click)
    act(() => {
      fireEvent.click(document.querySelector('[data-tool="room"]')!);
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 100, clientY: 400 });
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 300, clientY: 400 });
    });
    act(() => {
      fireEvent.pointerDown(svg, { button: 0, clientX: 300, clientY: 550 });
    });
    act(() => {
      fireEvent.doubleClick(svg);
    });
    expect(useCadStore.getState().history.present).toHaveLength(5);
    expect(useCadStore.getState().history.present[4].type).toBe("room");
  });

  it("opens right-click context menu, project manager, settings, and export modals", async () => {
    await act(async () => {
      render(<HouseCraftApp />);
    });
    const svg = getSvg();

    // Create a rectangle via store & select it
    act(() => {
      useCadStore.getState().setActiveTool("rectangle");
      useCadStore.getState().setDraftPoints([{ x: 0, y: 0 }]);
      useCadStore.getState().setNumericInput("12ft x 10ft");
      useCadStore.getState().commitNumericDraft();
    });
    const id = useCadStore.getState().history.present[0].id;
    act(() => {
      useCadStore.getState().setSelectedIds([id]);
    });

    // Right-click opens context menu with Duplicate & Delete
    act(() => {
      fireEvent.contextMenu(svg, { clientX: 400, clientY: 300 });
    });
    expect(screen.getAllByText("Duplicate").length).toBeGreaterThanOrEqual(2); // context menu + properties panel

    // Open Project Manager modal
    act(() => {
      fireEvent.click(screen.getByTitle("Open / Manage Local Projects"));
    });
    expect(screen.getByText("Local Project Manager (IndexedDB)")).toBeTruthy();

    // Open Settings modal
    act(() => {
      fireEvent.click(screen.getByTitle("Project & Grid Settings"));
    });
    expect(screen.getByText("Project & Drafting Settings")).toBeTruthy();

    // Open Export modal
    act(() => {
      fireEvent.click(screen.getByTitle("Export / Import JSON or SVG"));
    });
    expect(screen.getByText("Export & Import Documentation")).toBeTruthy();
  });
});
