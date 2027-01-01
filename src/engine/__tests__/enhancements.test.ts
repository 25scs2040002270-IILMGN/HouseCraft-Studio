import { describe, expect, it } from "vitest";
import { createEmptyProject, getDefaultStyleForType } from "@/engine/defaults";
import { computeObjectBomInfo, computeProjectBom, exportBomToCsv } from "@/engine/bom";
import { detectMepClashes, getMepCatalogItem } from "@/engine/mep";
import { buildBuilding3DSpec } from "@/engine/scene3d";
import { resolveMaterialProps } from "@/engine/threeAssets";
import type { BeamObject, DoorObject, MepObject, RoofObject, WallObject } from "@/types/cad";

describe("Enhancements: BOM, Roof Framing, MEP Clash Detection & PBR Bump", () => {
  it("computes BOM net of door openings, includes roof framing and MEP, and exports valid CSV", () => {
    const proj = createEmptyProject("BOM House");
    const floorId = proj.activeFloorId;

    const wall: WallObject = {
      id: "w1",
      type: "wall",
      name: "Wall 1",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: 0,
      y1: 0,
      x2: 5000,
      y2: 0,
      thickness: 200,
      height: 3000,
      wallType: "exterior",
      alignment: "center",
      material: "brick",
    };

    const door: DoorObject = {
      id: "d1",
      type: "door",
      name: "Door 1",
      layerId: "layer_doors",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("door"),
      metadata: {},
      wallId: "w1",
      offsetRatio: 0.5,
      width: 1000,
      height: 2000,
      doorStyle: "single",
      swingDirection: "left-in",
    };

    const roof: RoofObject = {
      id: "r1",
      type: "roof",
      name: "Gable Roof",
      layerId: "layer_roofs",
      floorId,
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
      thickness: 180,
      pitchDeg: 25,
      overhangMm: 0,
      roofType: "gable",
      material: "tile",
      elevationMm: 3000,
      showFraming: true,
      rafterSpacingMm: 600,
    };

    const pipeSpec = getMepCatalogItem("pipe");
    const pipe: MepObject = {
      id: "mep1",
      type: "mep",
      name: pipeSpec.name,
      layerId: pipeSpec.layerId,
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("mep"),
      metadata: {},
      discipline: pipeSpec.discipline,
      mepKind: pipeSpec.kind,
      isLinear: true,
      points: [
        { x: 0, y: 1000 },
        { x: 4000, y: 1000 },
      ],
      cx: 2000,
      cy: 1000,
      elevationMm: 2600,
      diameterMm: 50,
      heightMm: 50,
    };

    proj.objects = [wall, door, roof, pipe];

    const bom = computeProjectBom(proj, "$");
    const wallRow = bom.items.find((i) => i.id === "bom_wall_brick");
    expect(wallRow).toBeDefined();
    // 5m * 3m = 15 m2 minus 1m * 2m door = 13 m2 net
    expect(wallRow?.quantity).toBeCloseTo(13, 2);
    expect(bom.items.some((i) => i.id === "bom_roof_framing")).toBe(true);
    expect(bom.items.some((i) => i.id === "bom_mep_lin_pipe")).toBe(true);
    expect(bom.totalCost).toBeGreaterThan(0);

    const csv = exportBomToCsv(bom, proj.name);
    expect(csv).toContain("Walls,");
    expect(csv).toContain("Roofing,");
    expect(csv).toContain("TOTAL,");
  });

  it("generates parametric 3D roof framing rafters and ridge beam plus 3D MEP segments", () => {
    const proj = createEmptyProject("Framing 3D");
    const floorId = proj.activeFloorId;
    const roof: RoofObject = {
      id: "r1",
      type: "roof",
      name: "Pitched Roof",
      layerId: "layer_roofs",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("roof"),
      metadata: {},
      points: [
        { x: 0, y: 0 },
        { x: 4000, y: 0 },
        { x: 4000, y: 3000 },
        { x: 0, y: 3000 },
      ],
      thickness: 180,
      pitchDeg: 22,
      overhangMm: 300,
      roofType: "gable",
      material: "shingle",
      elevationMm: 3000,
      showFraming: true,
      rafterSpacingMm: 800,
    };

    const pipeSpec = getMepCatalogItem("duct");
    const duct: MepObject = {
      id: "mep_duct",
      type: "mep",
      name: pipeSpec.name,
      layerId: pipeSpec.layerId,
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("mep"),
      metadata: {},
      discipline: pipeSpec.discipline,
      mepKind: pipeSpec.kind,
      isLinear: true,
      points: [
        { x: 500, y: 500 },
        { x: 3500, y: 500 },
      ],
      cx: 2000,
      cy: 500,
      elevationMm: 2700,
      diameterMm: 300,
      heightMm: 220,
    };

    proj.objects = [roof, duct];
    const spec = buildBuilding3DSpec(proj, false);

    // Expect ridge beam + paired pitched rafters
    expect(spec.roofFraming.length).toBeGreaterThan(5);
    expect(spec.mepBoxes.length).toBe(1);
    expect(spec.mepBoxes[0].width).toBeCloseTo(3.0, 2);
  });

  it("detects X/Y/Z clashes between MEP runs, structural beams, and cross-discipline runs only when elevations overlap", () => {
    const floorId = "floor_ground";
    const beam: BeamObject = {
      id: "b1",
      type: "beam",
      name: "Beam 1",
      layerId: "layer_beams",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("beam"),
      metadata: {},
      x1: 2000,
      y1: 0,
      x2: 2000,
      y2: 4000,
      width: 250,
      depth: 400,
      elevationMm: 2600,
      material: "concrete",
    };

    const pipeColliding: MepObject = {
      id: "p_clash",
      type: "mep",
      name: "Water Pipe",
      layerId: "layer_mep_plumb",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("mep"),
      metadata: {},
      discipline: "plumbing",
      mepKind: "pipe",
      isLinear: true,
      points: [
        { x: 0, y: 2000 },
        { x: 4000, y: 2000 },
      ],
      cx: 2000,
      cy: 2000,
      elevationMm: 2700,
      diameterMm: 50,
      heightMm: 50,
    };

    const clashesHit = detectMepClashes([beam, pipeColliding], floorId);
    expect(clashesHit.length).toBe(1);
    expect(clashesHit[0].severity).toBe("high");

    // Moving pipe cleanly below beam soffit (2600mm) resolves the clash
    const pipeCleared: MepObject = {
      ...pipeColliding,
      elevationMm: 2300,
      heightMm: 50,
    };
    const clashesClear = detectMepClashes([beam, pipeCleared], floorId);
    expect(clashesClear.length).toBe(0);
  });

  it("resolves PBR material properties gracefully across textured materials", () => {
    const props = resolveMaterialProps("#b45348", {
      presetId: "red-brick",
      category: "concrete",
      color: "#b45348",
      roughness: 0.9,
      metalness: 0.02,
      opacity: 1,
      textureType: "brick",
    });
    expect(props.color).toBe("#b45348");
    expect(props.roughness).toBe(0.9);
    expect(props.metalness).toBe(0.02);
    expect(typeof props.bumpScale).toBe("number");
  });

  it("applies custom material rates and per-object rate overrides accurately in BOM and panel info", () => {
    const proj = createEmptyProject("Custom Rates House");
    const floorId = proj.activeFloorId;
    const brickWall1: WallObject = {
      id: "w_brick_1",
      type: "wall",
      name: "Wall 1",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: 0,
      y1: 0,
      x2: 4000,
      y2: 0,
      thickness: 200,
      height: 2500,
      wallType: "exterior",
      alignment: "center",
      material: "brick",
    };
    const brickWall2: WallObject = {
      ...brickWall1,
      id: "w_brick_2",
      name: "Feature Wall",
      unitRate: 250,
    };

    proj.settings.bomCurrency = "₹";
    proj.settings.bomRates = {
      bom_wall_brick: 120,
    };
    proj.objects = [brickWall1, brickWall2];

    const info1 = computeObjectBomInfo(brickWall1, proj.objects, proj.settings.bomRates);
    const info2 = computeObjectBomInfo(brickWall2, proj.objects, proj.settings.bomRates);
    expect(info1?.quantity).toBeCloseTo(10, 2);
    expect(info1?.totalCost).toBe(1200);
    expect(info2?.totalCost).toBe(2500);

    const bom = computeProjectBom(proj);
    expect(bom.currency).toBe("₹");
    expect(bom.totalCost).toBe(3700);
    expect(bom.items.some((it) => it.objectId === "w_brick_2" && it.unitCost === 250)).toBe(
      true
    );
  });
});
