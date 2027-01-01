import { describe, expect, it } from "vitest";
import { applyOrthoConstraint, findSnapPoint } from "@/engine/snapping";
import { createDefaultSettings, getDefaultStyleForType } from "@/engine/defaults";
import type { LineObject } from "@/types/cad";

describe("Snapping & Ortho System", () => {
  const settings = createDefaultSettings("mm");
  settings.gridSpacingMm = 100;

  const line1: LineObject = {
    id: "l1",
    type: "line",
    name: "L1",
    layerId: "layer_arch",
    floorId: "floor_ground",
    visible: true,
    locked: false,
    rotation: 0,
    style: getDefaultStyleForType("line"),
    metadata: {},
    x1: 0,
    y1: 0,
    x2: 1000,
    y2: 0,
  };

  const line2: LineObject = {
    id: "l2",
    type: "line",
    name: "L2",
    layerId: "layer_arch",
    floorId: "floor_ground",
    visible: true,
    locked: false,
    rotation: 0,
    style: getDefaultStyleForType("line"),
    metadata: {},
    x1: 250,
    y1: -500,
    x2: 250,
    y2: 500,
  };

  it("prioritizes endpoint, intersection, and midpoint over grid snap", () => {
    const endSnap = findSnapPoint({ x: 997, y: 3 }, [line1, line2], settings, 1);
    expect(endSnap.type).toBe("endpoint");
    expect(endSnap.point).toEqual({ x: 1000, y: 0 });

    const interSnap = findSnapPoint({ x: 252, y: -2 }, [line1, line2], settings, 1);
    expect(interSnap.type).toBe("intersection");
    expect(interSnap.point).toEqual({ x: 250, y: 0 });

    const midSnap = findSnapPoint({ x: 502, y: 2 }, [line1], settings, 1);
    expect(midSnap.type).toBe("midpoint");
    expect(midSnap.point).toEqual({ x: 500, y: 0 });
  });

  it("falls back to grid snap when no object snap is nearby", () => {
    const gridSnap = findSnapPoint({ x: 342, y: 618 }, [line1], settings, 1);
    expect(gridSnap.type).toBe("grid");
    expect(gridSnap.point).toEqual({ x: 300, y: 600 });
  });

  it("constrains orthogonal movement to 0 or 90 degrees", () => {
    expect(applyOrthoConstraint({ x: 100, y: 100 }, { x: 450, y: 130 })).toEqual({
      x: 450,
      y: 100,
    });
    expect(applyOrthoConstraint({ x: 100, y: 100 }, { x: 120, y: 500 })).toEqual({
      x: 100,
      y: 500,
    });
  });
});
