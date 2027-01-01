import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render } from "@testing-library/react";
import { HouseCraftApp } from "@/components/HouseCraftApp";
import { useCadStore } from "@/store/useCadStore";
import { createEmptyProject } from "@/engine/defaults";

// Mock ResizeObserver for jsdom
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

describe("HouseCraftApp Keyboard Shortcuts & UI Integration", () => {
  beforeEach(() => {
    useCadStore.getState().initFromProject(createEmptyProject("UI Test", "ft"), true);
  });

  it("handles tool shortcuts, Escape cancel, Delete, Ctrl+Z, Ctrl+Y, and Ctrl+S", async () => {
    const saveSpy = vi.spyOn(useCadStore.getState(), "saveProject");
    await act(async () => {
      render(<HouseCraftApp />);
    });

    // Switch to Wall tool with 'w'
    act(() => {
      fireEvent.keyDown(window, { key: "w" });
    });
    expect(useCadStore.getState().activeTool).toBe("wall");

    // Start wall draft and type '12ft' + Enter
    act(() => {
      useCadStore.getState().setDraftPoints([{ x: 0, y: 0 }]);
      useCadStore.getState().setDraftPreview({ x: 1000, y: 0 });
    });
    for (const ch of ["1", "2", "f", "t"]) {
      act(() => {
        fireEvent.keyDown(window, { key: ch });
      });
    }
    expect(useCadStore.getState().draft.numericInput).toBe("12ft");
    act(() => {
      fireEvent.keyDown(window, { key: "Enter" });
    });
    expect(useCadStore.getState().history.present).toHaveLength(1);

    // Select & Delete with Delete key
    const wallId = useCadStore.getState().history.present[0].id;
    act(() => {
      useCadStore.getState().setSelectedIds([wallId]);
    });
    act(() => {
      fireEvent.keyDown(window, { key: "Delete" });
    });
    expect(useCadStore.getState().history.present).toHaveLength(0);

    // Ctrl+Z Undo -> restores wall
    act(() => {
      fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    });
    expect(useCadStore.getState().history.present).toHaveLength(1);

    // Ctrl+Y Redo -> removes wall again
    act(() => {
      fireEvent.keyDown(window, { key: "y", ctrlKey: true });
    });
    expect(useCadStore.getState().history.present).toHaveLength(0);

    // Escape cancels draft
    act(() => {
      useCadStore.getState().setDraftPoints([{ x: 0, y: 0 }]);
    });
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(useCadStore.getState().draft.points).toHaveLength(0);

    // Ctrl+S triggers save
    await act(async () => {
      fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    });
    expect(saveSpy).toHaveBeenCalled();
  });
});
