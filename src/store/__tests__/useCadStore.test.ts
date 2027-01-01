import { beforeEach, describe, expect, it } from "vitest";
import { useCadStore } from "@/store/useCadStore";
import { createEmptyProject } from "@/engine/defaults";
import { distance } from "@/engine/geometry";
import { MM_PER_UNIT } from "@/engine/units";

describe("CAD Store: Drawing, Numeric Input, Selection, Clipboard, Undo/Redo", () => {
  beforeEach(() => {
    useCadStore.getState().initFromProject(createEmptyProject("Unit Test Plan", "ft"), true);
  });

  it("draws a line with exact numeric dimension input (12 feet)", () => {
    const store = useCadStore.getState();
    store.setActiveTool("line");
    store.setDraftPoints([{ x: 0, y: 0 }]);
    store.setDraftPreview({ x: 500, y: 0 });
    store.setNumericInput("12ft");

    const ok = store.commitNumericDraft();
    expect(ok).toBe(true);

    const objs = useCadStore.getState().history.present;
    expect(objs).toHaveLength(1);
    const line = objs[0];
    expect(line.type).toBe("line");
    if (line.type === "line") {
      expect(distance({ x: line.x1, y: line.y1 }, { x: line.x2, y: line.y2 })).toBeCloseTo(
        12 * MM_PER_UNIT.ft,
        3
      );
    }
  });

  it("supports rectangle numeric input, copy/paste, duplicate, delete, and undo/redo", () => {
    const s = useCadStore.getState();
    s.setActiveTool("rectangle");
    s.setDraftPoints([{ x: 0, y: 0 }]);
    s.setDraftPreview({ x: 1000, y: 1000 });
    s.setNumericInput("10ft x 8ft");
    expect(s.commitNumericDraft()).toBe(true);

    expect(useCadStore.getState().history.present).toHaveLength(1);
    const rectId = useCadStore.getState().history.present[0].id;

    useCadStore.getState().setSelectedIds([rectId]);
    useCadStore.getState().copySelected();
    useCadStore.getState().pasteClipboard();
    expect(useCadStore.getState().history.present).toHaveLength(2);

    useCadStore.getState().duplicateSelected();
    expect(useCadStore.getState().history.present).toHaveLength(3);

    useCadStore.getState().deleteSelected();
    expect(useCadStore.getState().history.present).toHaveLength(2);

    // Undo delete -> 3 objects
    useCadStore.getState().undo();
    expect(useCadStore.getState().history.present).toHaveLength(3);

    // Redo delete -> 2 objects
    useCadStore.getState().redo();
    expect(useCadStore.getState().history.present).toHaveLength(2);
  });
});
