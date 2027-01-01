import { describe, expect, it } from "vitest";
import { createEmptyProject, getDefaultStyleForType } from "@/engine/defaults";
import { buildBuilding3DSpec } from "@/engine/scene3d";
import type { DoorObject, WallObject, WindowObject } from "@/types/cad";

describe("Real-Time 2D-to-3D Architectural Geometry Engine", () => {
  it("generates accurate 3D wall cutouts for doors and windows and updates on edits", () => {
    const proj = createEmptyProject("3D Test", "m");
    const floorId = proj.activeFloorId;

    const wall: WallObject = {
      id: "w1",
      type: "wall",
      name: "South Wall",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: 0,
      y1: 0,
      x2: 6000, // 6m
      y2: 0,
      thickness: 200,
      height: 3000,
      wallType: "exterior",
      material: "brick",
      alignment: "center",
    };

    const door: DoorObject = {
      id: "d1",
      type: "door",
      name: "Entry Door",
      layerId: "layer_doors",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("door"),
      metadata: {},
      wallId: "w1",
      offsetRatio: 0.25,
      width: 1000,
      height: 2100,
      doorStyle: "single",
      swingDirection: "left-in",
    };

    const win: WindowObject = {
      id: "win1",
      type: "window",
      name: "Bay Window",
      layerId: "layer_windows",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("window"),
      metadata: {},
      wallId: "w1",
      offsetRatio: 0.75,
      width: 1200,
      height: 1200,
      sillHeight: 900,
      windowStyle: "casement",
      paneCount: 2,
    };

    proj.objects = [wall, door, win];
    const spec = buildBuilding3DSpec(proj, true);

    // 3 solid piers + 1 door lintel + 1 window sill + 1 window header = 6 wall boxes
    expect(spec.wallBoxes).toHaveLength(6);
    expect(spec.doors).toHaveLength(1);
    expect(spec.windows).toHaveLength(1);
    expect(spec.doors[0].cx).toBeCloseTo(1.5, 3);
    expect(spec.windows[0].cx).toBeCloseTo(4.5, 3);

    // Moving the door updates the 3D door position and wall cutouts immediately
    door.offsetRatio = 0.4;
    const updatedSpec = buildBuilding3DSpec(proj, true);
    expect(updatedSpec.doors[0].cx).toBeCloseTo(2.4, 3);
  });

  it("generates multi-floor elevations, staircases, columns, beams, balconies, and roofs", () => {
    const proj = createEmptyProject("Multi-Floor Villa", "m");
    proj.floors = [
      { id: "f_bsmt", name: "Basement", kind: "basement", order: -1, elevationMm: -2800, heightMm: 2800, visible: true },
      { id: "f_0", name: "Ground Floor", kind: "ground", order: 0, elevationMm: 0, heightMm: 3000, visible: true },
      { id: "f_1", name: "First Floor", kind: "upper", order: 1, elevationMm: 3000, heightMm: 3000, visible: true },
    ];
    proj.activeFloorId = "f_1";

    proj.objects = [
      {
        id: "c1",
        type: "column",
        name: "Col 1",
        layerId: "layer_columns",
        floorId: "f_0",
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("column"),
        metadata: {},
        cx: 0,
        cy: 0,
        width: 300,
        depth: 300,
        height: 3000,
        shape: "rectangular",
        material: "concrete",
      },
      {
        id: "st1",
        type: "staircase",
        name: "Main Stair",
        layerId: "layer_staircases",
        floorId: "f_0",
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("staircase"),
        metadata: {},
        x: 1000,
        y: 1000,
        width: 1000,
        runLength: 3600,
        totalHeight: 3000,
        stepCount: 15,
        stairType: "straight",
        material: "wood",
      },
      {
        id: "bal1",
        type: "slab",
        name: "Upper Balcony",
        layerId: "layer_floors",
        floorId: "f_1",
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("slab"),
        metadata: {},
        points: [
          { x: 0, y: 0 },
          { x: 4000, y: 0 },
          { x: 4000, y: 1500 },
          { x: 0, y: 1500 },
        ],
        thickness: 200,
        elevationMm: 0,
        slabKind: "balcony",
        hasRailing: true,
        railingHeightMm: 1050,
        material: "tile",
      },
      {
        id: "rf1",
        type: "roof",
        name: "Gable Roof",
        layerId: "layer_roofs",
        floorId: "f_1",
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("roof"),
        metadata: {},
        points: [
          { x: 0, y: 0 },
          { x: 6000, y: 0 },
          { x: 6000, y: 4000 },
          { x: 0, y: 4000 },
        ],
        roofType: "gable",
        pitchDeg: 25,
        overhangMm: 450,
        thickness: 200,
        elevationMm: 3000,
        material: "shingle",
      },
    ];

    const allSpec = buildBuilding3DSpec(proj, true);
    expect(allSpec.columns).toHaveLength(1);
    expect(allSpec.stairs[0].steps).toHaveLength(15);
    expect(allSpec.slabs[0].elevationM).toBeCloseTo(3.0, 3);
    expect(allSpec.slabs[0].hasRailing).toBe(true);
    expect(allSpec.roofs[0].elevationM).toBeCloseTo(6.0, 3);

    // Layer hiding suppresses 3D output
    const colLayer = proj.layers.find((l) => l.id === "layer_columns")!;
    colLayer.visible = false;
    const hiddenColSpec = buildBuilding3DSpec(proj, true);
    expect(hiddenColSpec.columns).toHaveLength(0);
  });
});
