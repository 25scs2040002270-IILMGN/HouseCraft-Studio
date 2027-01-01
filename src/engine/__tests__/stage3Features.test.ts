import { describe, expect, it } from "vitest";
import { createEmptyProject, createStarterProject, getDefaultStyleForType } from "@/engine/defaults";
import { FURNITURE_CATALOG } from "@/engine/furnitureCatalog";
import { createMaterialSpecById, MATERIAL_PRESETS } from "@/engine/materials";
import {
  detectObjectCollisions,
  findContainingRoom,
  snapFurnitureToNearestWall,
} from "@/engine/geometry";
import { buildBuilding3DSpec } from "@/engine/scene3d";
import { resolveWalkthroughMove } from "@/engine/walkthrough";
import { exportFloorToDxf } from "@/export/dxfExporter";
import { exportFloorSheetPdf } from "@/export/pdfSheetExporter";
import { exportProjectToGltf } from "@/export/gltfExporter";
import {
  clearRecoveryDraft,
  deleteProjectSnapshot,
  getRecoveryDraft,
  listProjectSnapshots,
  saveProjectSnapshot,
  saveRecoveryDraft,
} from "@/persistence/indexedDb";
import type { FurnitureObject, StaircaseObject, WallObject } from "@/types/cad";

describe("Stage 3 Engines: Furniture, Materials, Walkthrough, Exporters & Recovery", () => {
  it("provides categorized 3D furniture and material presets", () => {
    const categories = new Set(FURNITURE_CATALOG.map((i) => i.category));
    expect(categories.has("living")).toBe(true);
    expect(categories.has("bedroom")).toBe(true);
    expect(categories.has("kitchen")).toBe(true);
    expect(categories.has("bathroom")).toBe(true);
    expect(categories.has("dining")).toBe(true);
    expect(categories.has("lighting")).toBe(true);
    expect(categories.has("decor")).toBe(true);
    expect(categories.has("exterior")).toBe(true);
    expect(FURNITURE_CATALOG.length).toBeGreaterThanOrEqual(35);

    expect(MATERIAL_PRESETS.length).toBeGreaterThanOrEqual(18);
    const marble = createMaterialSpecById("marble-carrara");
    expect(marble?.category).toBe("marble");
    expect(marble?.textureType).toBe("marble");
  });

  it("snaps furniture to walls, detects room containment, and flags collisions", () => {
    const proj = createStarterProject();
    const walls = proj.objects.filter((o): o is WallObject => o.type === "wall");
    const snapped = snapFurnitureToNearestWall({ x: 0, y: -2350 }, 900, walls, 500);
    expect(snapped).not.toBeNull();
    expect(snapped!.snappedWallId).toBe(walls[0].id);

    const insideRoom = findContainingRoom({ x: 0, y: 0 }, proj.objects, proj.activeFloorId);
    expect(insideRoom?.label).toBe("Living Studio");

    const sofa = proj.objects.find(
      (o): o is FurnitureObject => o.type === "furniture" && o.catalogId === "living-sofa-3"
    )!;
    const overlappingChair: FurnitureObject = {
      ...structuredClone(sofa),
      id: "chair_overlap",
      name: "Overlapping Chair",
      width: 800,
      depth: 800,
    };
    const hits = detectObjectCollisions(overlappingChair, proj.objects);
    expect(hits.some((h) => h.id === sofa.id)).toBe(true);
  });

  it("handles first-person walkthrough wall collisions, doorway pass-through, and stairs", () => {
    const proj = createStarterProject();
    const floorId = proj.activeFloorId;
    // South wall is at y = +8 ft = +2.4384m, with Main Entry Door at center x = 0 (width 3ft = 0.914m)
    // Walking straight through solid wall at x = 2.0m should block at wall
    const blocked = resolveWalkthroughMove(2.0, 1.9, 2.0, 2.5, floorId, proj.objects, proj.floors);
    expect(blocked.collided).toBe(true);
    expect(blocked.zM).toBeLessThan(2.35);

    // Walking straight through door opening at x = 0 should pass cleanly!
    const doorway = resolveWalkthroughMove(0, 1.9, 0, 2.7, floorId, proj.objects, proj.floors);
    expect(doorway.collided).toBe(false);
    expect(doorway.zM).toBeCloseTo(2.7, 3);

    // Staircase climbing
    const stair: StaircaseObject = {
      id: "st_walk",
      type: "staircase",
      name: "Stairs",
      layerId: "layer_staircases",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("staircase"),
      metadata: {},
      x: 0,
      y: 0,
      width: 1200,
      runLength: 4000,
      totalHeight: 3000,
      stepCount: 15,
      stairType: "straight",
      material: "wood",
    };
    const climb = resolveWalkthroughMove(1.5, 0, 2.0, 0, floorId, [stair], proj.floors);
    expect(climb.stairClimbOffsetM).toBeCloseTo(1.5, 2);
  });

  it("generates DXF, PDF architectural sheet, and GLTF 3D model exports", async () => {
    const proj = createStarterProject();
    const room = proj.objects.find((o) => o.type === "room");
    if (room && room.type === "room") {
      room.hasFalseCeiling = true;
      room.falseCeilingDropMm = 200;
    }

    const spec = buildBuilding3DSpec(proj, true);
    expect(spec.furniture.length).toBeGreaterThanOrEqual(2);
    expect(spec.lights.length).toBeGreaterThanOrEqual(1);
    expect(spec.slabs.some((s) => s.slabKind === "false-ceiling")).toBe(true);

    const dxf = exportFloorToDxf(proj);
    expect(dxf).toContain("SECTION");
    expect(dxf).toContain("ENTITIES");
    expect(dxf).toContain("WALLS");
    expect(dxf).toContain("FURNITURE");
    expect(dxf).toContain("EOF");

    const pdfDoc = exportFloorSheetPdf(proj);
    const pdfBytes = pdfDoc.output("arraybuffer");
    expect(pdfBytes.byteLength).toBeGreaterThan(1500);

    // GLTF JSON export (works cleanly in Node/jsdom without FileReader binary blob quirks)
    const gltfJson = await exportProjectToGltf(proj, false);
    expect(typeof gltfJson).toBe("string");
    const parsedGltf = JSON.parse(String(gltfJson));
    expect(parsedGltf.asset.version).toBe("2.0");
    expect(parsedGltf.meshes.length).toBeGreaterThan(0);
  });

  it("saves/restores version snapshots and crash-recovery drafts in IndexedDB", async () => {
    const proj = createEmptyProject("Recovery House", "ft");
    await saveRecoveryDraft(proj);
    const rec = await getRecoveryDraft();
    expect(rec?.project.name).toBe("Recovery House");
    await clearRecoveryDraft();
    expect(await getRecoveryDraft()).toBeNull();

    const snap = await saveProjectSnapshot(proj, "Before Roof Edit");
    const list = await listProjectSnapshots(proj.id);
    expect(list.some((s) => s.id === snap.id && s.label === "Before Roof Edit")).toBe(true);
    await deleteProjectSnapshot(snap.id);
    const afterDel = await listProjectSnapshots(proj.id);
    expect(afterDel.some((s) => s.id === snap.id)).toBe(false);
  });
});
