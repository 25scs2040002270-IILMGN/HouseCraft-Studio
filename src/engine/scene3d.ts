import type {
  BeamObject,
  CadProject,
  ColumnObject,
  DoorStyle,
  DoorSwing,
  FloorLevel,
  FurnitureCategory,
  FurnitureMountType,
  LightKind,
  MaterialSpec,
  Point2D,
  RoofMaterial,
  RoofType,
  SlabKind,
  StaircaseType,
  StructuralMaterial,
  WallMaterial,
  WindowStyle,
} from "@/types/cad";
import { computeWallSolidSpans, getWallBasis, getWallOpenings } from "@/engine/walls";

export interface Box3DSpec {
  id: string;
  sourceId: string;
  cx: number;
  cy: number;
  cz: number;
  width: number; // local X (m)
  height: number; // local Y (m)
  depth: number; // local Z (m)
  rotationY: number; // radians
  material: WallMaterial | StructuralMaterial | string;
  materialSpec?: MaterialSpec;
}

export interface Door3DSpec {
  id: string;
  sourceId: string;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  thickness: number;
  rotationY: number;
  doorStyle: DoorStyle;
  swingDirection: DoorSwing;
  materialSpec?: MaterialSpec;
}

export interface Window3DSpec {
  id: string;
  sourceId: string;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  thickness: number;
  rotationY: number;
  windowStyle: WindowStyle;
  paneCount: number;
  materialSpec?: MaterialSpec;
}

export interface Column3DSpec {
  id: string;
  sourceId: string;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  depth: number;
  height: number;
  shape: "rectangular" | "circular";
  rotationY: number;
  material: StructuralMaterial;
  materialSpec?: MaterialSpec;
}

export interface PolygonSlab3DSpec {
  id: string;
  sourceId: string;
  pointsM: Point2D[];
  elevationM: number;
  thicknessM: number;
  slabKind: SlabKind | "room-floor" | "false-ceiling";
  hasRailing: boolean;
  railingHeightM: number;
  material: string;
  materialSpec?: MaterialSpec;
  overrideColor?: string;
}

export interface StairStep3DSpec {
  cx: number;
  cy: number;
  cz: number;
  width: number;
  treadDepth: number;
  riserHeight: number;
  rotationY: number;
}

export interface Stair3DSpec {
  id: string;
  sourceId: string;
  stairType: StaircaseType;
  material: string;
  materialSpec?: MaterialSpec;
  steps: StairStep3DSpec[];
}

export interface Roof3DSpec {
  id: string;
  sourceId: string;
  pointsM: Point2D[];
  elevationM: number;
  thicknessM: number;
  roofType: RoofType;
  pitchDeg: number;
  overhangM: number;
  material: RoofMaterial;
  materialSpec?: MaterialSpec;
}

export interface Furniture3DSpec {
  id: string;
  sourceId: string;
  catalogId: string;
  category: FurnitureCategory;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  mountType: FurnitureMountType;
  color: string;
  materialSpec?: MaterialSpec;
  customModelId?: string;
  customModelFormat?: "glb" | "gltf" | "obj";
}

export interface Light3DSpec {
  id: string;
  sourceId: string;
  lightKind: LightKind;
  cx: number;
  cy: number;
  cz: number;
  color: string;
  intensity: number;
  rangeM: number;
  coneAngleRad: number;
  isOn: boolean;
  castShadow: boolean;
}

export interface FramingMember3DSpec {
  id: string;
  sourceId: string;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  depth: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
}

export interface Building3DSceneSpec {
  wallBoxes: Box3DSpec[];
  beams: Box3DSpec[];
  doors: Door3DSpec[];
  windows: Window3DSpec[];
  columns: Column3DSpec[];
  slabs: PolygonSlab3DSpec[];
  stairs: Stair3DSpec[];
  roofs: Roof3DSpec[];
  roofFraming: FramingMember3DSpec[];
  furniture: Furniture3DSpec[];
  lights: Light3DSpec[];
  mepBoxes: Box3DSpec[];
}

const MM_TO_M = 0.001;

export function buildBuilding3DSpec(
  project: Pick<CadProject, "floors" | "activeFloorId" | "layers" | "objects">,
  showAllFloors = true
): Building3DSceneSpec {
  const layerMap = new Map(project.layers.map((l) => [l.id, l]));
  const floorMap = new Map<string, FloorLevel>(
    project.floors.map((f) => [f.id, f])
  );

  const visibleFloorIds = new Set(
    showAllFloors
      ? project.floors.filter((f) => f.visible).map((f) => f.id)
      : [project.activeFloorId]
  );

  const isVisible = (floorId: string, layerId: string, objVisible: boolean) => {
    if (!objVisible) return false;
    if (!visibleFloorIds.has(floorId)) return false;
    const layer = layerMap.get(layerId);
    if (layer && !layer.visible) return false;
    return true;
  };

  const wallBoxes: Box3DSpec[] = [];
  const beams: Box3DSpec[] = [];
  const doors: Door3DSpec[] = [];
  const windows: Window3DSpec[] = [];
  const columns: Column3DSpec[] = [];
  const slabs: PolygonSlab3DSpec[] = [];
  const stairs: Stair3DSpec[] = [];
  const roofs: Roof3DSpec[] = [];
  const roofFraming: FramingMember3DSpec[] = [];
  const furniture: Furniture3DSpec[] = [];
  const lights: Light3DSpec[] = [];
  const mepBoxes: Box3DSpec[] = [];

  for (const obj of project.objects) {
    const floor = floorMap.get(obj.floorId) ?? project.floors[0];
    const baseElevM = (floor?.elevationMm ?? 0) * MM_TO_M;
    const floorHeightM = (floor?.heightMm ?? 3000) * MM_TO_M;

    if (!isVisible(obj.floorId, obj.layerId, obj.visible)) continue;

    if (obj.type === "wall") {
      const { length, tx, ty, nx, ny } = getWallBasis(obj);
      if (length < 10) continue;

      const alignShiftMm =
        obj.alignment === "left"
          ? obj.thickness / 2
          : obj.alignment === "right"
          ? -obj.thickness / 2
          : 0;

      const rotY = -Math.atan2(ty, tx);
      const thickM = obj.thickness * MM_TO_M;
      const wallHeightM = obj.height * MM_TO_M;
      const openings = getWallOpenings(obj, project.objects);
      const solidSpans = computeWallSolidSpans(length, openings);

      const pointAt = (distMm: number) => ({
        x: (obj.x1 + tx * distMm + nx * alignShiftMm) * MM_TO_M,
        z: (obj.y1 + ty * distMm + ny * alignShiftMm) * MM_TO_M,
      });

      solidSpans.forEach((span, idx) => {
        const spanLenM = (span.end - span.start) * MM_TO_M;
        if (spanLenM < 0.005) return;
        const centerPt = pointAt((span.start + span.end) / 2);
        wallBoxes.push({
          id: `${obj.id}_solid_${idx}`,
          sourceId: obj.id,
          cx: centerPt.x,
          cy: baseElevM + wallHeightM / 2,
          cz: centerPt.z,
          width: spanLenM,
          height: wallHeightM,
          depth: thickM,
          rotationY: rotY,
          material: obj.material,
          materialSpec: obj.materialSpec,
        });
      });

      for (const op of openings) {
        const opCenter = pointAt(op.centerDist);
        const opWidthM = op.width * MM_TO_M;

        if (op.opening.type === "door") {
          const doorH = Math.min(op.opening.height, obj.height) * MM_TO_M;
          const lintelH = wallHeightM - doorH;
          if (lintelH > 0.02) {
            wallBoxes.push({
              id: `${obj.id}_lintel_${op.opening.id}`,
              sourceId: obj.id,
              cx: opCenter.x,
              cy: baseElevM + doorH + lintelH / 2,
              cz: opCenter.z,
              width: opWidthM,
              height: lintelH,
              depth: thickM,
              rotationY: rotY,
              material: obj.material,
              materialSpec: obj.materialSpec,
            });
          }

          doors.push({
            id: op.opening.id,
            sourceId: op.opening.id,
            cx: opCenter.x,
            cy: baseElevM + doorH / 2,
            cz: opCenter.z,
            width: opWidthM,
            height: doorH,
            thickness: thickM,
            rotationY: rotY,
            doorStyle: op.opening.doorStyle,
            swingDirection: op.opening.swingDirection,
            materialSpec: op.opening.materialSpec,
          });
        } else if (op.opening.type === "window") {
          const sillH =
            Math.max(0, Math.min(op.opening.sillHeight, obj.height - 200)) *
            MM_TO_M;
          const winH =
            Math.min(op.opening.height, obj.height - sillH / MM_TO_M) * MM_TO_M;
          const headerH = wallHeightM - (sillH + winH);

          if (sillH > 0.02) {
            wallBoxes.push({
              id: `${obj.id}_sill_${op.opening.id}`,
              sourceId: obj.id,
              cx: opCenter.x,
              cy: baseElevM + sillH / 2,
              cz: opCenter.z,
              width: opWidthM,
              height: sillH,
              depth: thickM,
              rotationY: rotY,
              material: obj.material,
              materialSpec: obj.materialSpec,
            });
          }
          if (headerH > 0.02) {
            wallBoxes.push({
              id: `${obj.id}_header_${op.opening.id}`,
              sourceId: obj.id,
              cx: opCenter.x,
              cy: baseElevM + sillH + winH + headerH / 2,
              cz: opCenter.z,
              width: opWidthM,
              height: headerH,
              depth: thickM,
              rotationY: rotY,
              material: obj.material,
              materialSpec: obj.materialSpec,
            });
          }

          windows.push({
            id: op.opening.id,
            sourceId: op.opening.id,
            cx: opCenter.x,
            cy: baseElevM + sillH + winH / 2,
            cz: opCenter.z,
            width: opWidthM,
            height: winH,
            thickness: thickM,
            rotationY: rotY,
            windowStyle: op.opening.windowStyle,
            paneCount: op.opening.paneCount,
            materialSpec: op.opening.materialSpec,
          });
        }
      }
    } else if (obj.type === "room" && obj.points.length >= 3) {
      const ptsM = obj.points.map((p) => ({
        x: p.x * MM_TO_M,
        y: p.y * MM_TO_M,
      }));
      slabs.push({
        id: obj.id,
        sourceId: obj.id,
        pointsM: ptsM,
        elevationM: baseElevM + 0.015,
        thicknessM: 0.03,
        slabKind: "room-floor",
        hasRailing: false,
        railingHeightM: 0,
        material: obj.floorFinish,
        materialSpec: obj.materialSpec,
      });

      if (obj.hasFalseCeiling) {
        const dropM = (obj.falseCeilingDropMm ?? 220) * MM_TO_M;
        const ceilM = (obj.ceilingHeightMm ?? floor?.heightMm ?? 3000) * MM_TO_M;
        slabs.push({
          id: `${obj.id}_false_ceil`,
          sourceId: obj.id,
          pointsM: ptsM,
          elevationM: baseElevM + Math.max(1.8, ceilM - dropM),
          thicknessM: 0.08,
          slabKind: "false-ceiling",
          hasRailing: false,
          railingHeightM: 0,
          material: "paint",
          overrideColor: obj.falseCeilingColor ?? "#f1f5f9",
        });
      }
    } else if (obj.type === "slab" && obj.points.length >= 3) {
      slabs.push({
        id: obj.id,
        sourceId: obj.id,
        pointsM: obj.points.map((p) => ({ x: p.x * MM_TO_M, y: p.y * MM_TO_M })),
        elevationM: baseElevM + obj.elevationMm * MM_TO_M,
        thicknessM: Math.max(0.05, obj.thickness * MM_TO_M),
        slabKind: obj.slabKind,
        hasRailing: obj.hasRailing,
        railingHeightM: obj.railingHeightMm * MM_TO_M,
        material: obj.material,
        materialSpec: obj.materialSpec,
      });
    } else if (obj.type === "column") {
      columns.push(buildColumn3D(obj, baseElevM));
    } else if (obj.type === "beam") {
      beams.push(buildBeam3D(obj, baseElevM));
    } else if (obj.type === "staircase") {
      stairs.push(buildStair3D(obj, baseElevM));
    } else if (obj.type === "roof" && obj.points.length >= 3) {
      const ptsM = obj.points.map((p) => ({
        x: p.x * MM_TO_M,
        y: p.y * MM_TO_M,
      }));
      const elevM = baseElevM + obj.elevationMm * MM_TO_M;
      const overhangM = obj.overhangMm * MM_TO_M;
      roofs.push({
        id: obj.id,
        sourceId: obj.id,
        pointsM: ptsM,
        elevationM: elevM,
        thicknessM: Math.max(0.08, obj.thickness * MM_TO_M),
        roofType: obj.roofType,
        pitchDeg: obj.pitchDeg,
        overhangM,
        material: obj.material,
        materialSpec: obj.materialSpec,
      });

      if (obj.showFraming) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const p of ptsM) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minZ) minZ = p.y;
          if (p.y > maxZ) maxZ = p.y;
        }
        minX -= overhangM;
        maxX += overhangM;
        minZ -= overhangM;
        maxZ += overhangM;
        const w = Math.max(0.5, maxX - minX);
        const d = Math.max(0.5, maxZ - minZ);
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const pitchRad = (obj.pitchDeg * Math.PI) / 180;
        const rise =
          obj.roofType === "flat"
            ? 0
            : Math.max(0.25, Math.min(4.5, (Math.min(w, d) / 2) * Math.tan(pitchRad)));
        const spacingM = Math.max(0.3, (obj.rafterSpacingMm ?? 600) * MM_TO_M);
        const ridgeAlongX = w >= d;
        const spanAlongRidge = ridgeAlongX ? w : d;
        const halfSpanCross = (ridgeAlongX ? d : w) / 2;
        const rafterLen = Math.hypot(halfSpanCross, rise);
        const slopeAngle = Math.atan2(rise, halfSpanCross);

        // Ridge Beam
        roofFraming.push({
          id: `${obj.id}_ridge`,
          sourceId: obj.id,
          cx,
          cy: elevM + rise - 0.08,
          cz,
          width: ridgeAlongX ? spanAlongRidge : 0.08,
          height: 0.18,
          depth: ridgeAlongX ? 0.08 : spanAlongRidge,
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
        });

        // Rafters spaced along ridge
        const rafterCount = Math.max(2, Math.floor(spanAlongRidge / spacingM) + 1);
        for (let rIdx = 0; rIdx < rafterCount; rIdx++) {
          const t = rafterCount === 1 ? 0.5 : rIdx / (rafterCount - 1);
          const posAlong = -spanAlongRidge / 2 + t * spanAlongRidge;

          for (const side of [-1, 1]) {
            const rCx = ridgeAlongX ? cx + posAlong : cx + side * (halfSpanCross / 2);
            const rCz = ridgeAlongX ? cz + side * (halfSpanCross / 2) : cz + posAlong;
            const rCy = elevM + rise / 2 - 0.06;
            roofFraming.push({
              id: `${obj.id}_rafter_${rIdx}_${side}`,
              sourceId: obj.id,
              cx: rCx,
              cy: rCy,
              cz: rCz,
              width: ridgeAlongX ? 0.05 : rafterLen,
              height: 0.14,
              depth: ridgeAlongX ? rafterLen : 0.05,
              rotationX: ridgeAlongX ? side * slopeAngle : 0,
              rotationY: 0,
              rotationZ: ridgeAlongX ? 0 : -side * slopeAngle,
            });
          }
        }
      }
    } else if (obj.type === "furniture") {
      const hM = obj.height * MM_TO_M;
      const elevM =
        obj.mountType === "ceiling"
          ? baseElevM + Math.max(0.4, floorHeightM - hM - 0.05)
          : baseElevM + obj.elevationMm * MM_TO_M;
      furniture.push({
        id: obj.id,
        sourceId: obj.id,
        catalogId: obj.catalogId,
        category: obj.category,
        cx: obj.cx * MM_TO_M,
        cy: elevM,
        cz: obj.cy * MM_TO_M,
        width: obj.width * MM_TO_M,
        depth: obj.depth * MM_TO_M,
        height: hM,
        rotationY: (-obj.rotation * Math.PI) / 180,
        mountType: obj.mountType,
        color: obj.materialSpec?.color ?? obj.style.fill ?? "#64748b",
        materialSpec: obj.materialSpec,
        customModelId: obj.customModelId,
        customModelFormat: obj.customModelFormat,
      });
    } else if (obj.type === "light") {
      lights.push({
        id: obj.id,
        sourceId: obj.id,
        lightKind: obj.lightKind,
        cx: obj.cx * MM_TO_M,
        cy: baseElevM + obj.elevationMm * MM_TO_M,
        cz: obj.cy * MM_TO_M,
        color: obj.color,
        intensity: obj.intensity,
        rangeM: Math.max(1, obj.rangeMm * MM_TO_M),
        coneAngleRad: ((obj.coneAngleDeg || 60) * Math.PI) / 180,
        isOn: obj.isOn,
        castShadow: obj.castShadow,
      });
    } else if (obj.type === "mep") {
      const mColor =
        obj.discipline === "electrical"
          ? "#facc15"
          : obj.discipline === "plumbing"
          ? "#38bdf8"
          : "#34d399";
      const dM = Math.max(0.04, obj.diameterMm * MM_TO_M);
      const hM = Math.max(0.04, obj.heightMm * MM_TO_M);

      if (obj.isLinear && obj.points.length >= 2) {
        for (let i = 0; i < obj.points.length - 1; i++) {
          const p1 = obj.points[i];
          const p2 = obj.points[i + 1];
          const dx = (p2.x - p1.x) * MM_TO_M;
          const dz = (p2.y - p1.y) * MM_TO_M;
          const len = Math.hypot(dx, dz);
          if (len < 0.02) continue;
          mepBoxes.push({
            id: `${obj.id}_seg_${i}`,
            sourceId: obj.id,
            cx: ((p1.x + p2.x) / 2) * MM_TO_M,
            cy: baseElevM + obj.elevationMm * MM_TO_M + hM / 2,
            cz: ((p1.y + p2.y) / 2) * MM_TO_M,
            width: len,
            height: hM,
            depth: dM,
            rotationY: -Math.atan2(dz, dx),
            material: obj.discipline,
            materialSpec: {
              presetId: "mep",
              category: "metal",
              color: mColor,
              roughness: 0.35,
              metalness: 0.55,
              opacity: 1,
              textureType: "solid",
            },
          });
        }
      } else {
        mepBoxes.push({
          id: obj.id,
          sourceId: obj.id,
          cx: obj.cx * MM_TO_M,
          cy: baseElevM + obj.elevationMm * MM_TO_M + hM / 2,
          cz: obj.cy * MM_TO_M,
          width: dM,
          height: hM,
          depth: dM,
          rotationY: (-obj.rotation * Math.PI) / 180,
          material: obj.discipline,
          materialSpec: {
            presetId: "mep",
            category: "metal",
            color: mColor,
            roughness: 0.35,
            metalness: 0.5,
            opacity: 1,
            textureType: "solid",
          },
        });
      }
    }
  }

  return {
    wallBoxes,
    beams,
    doors,
    windows,
    columns,
    slabs,
    stairs,
    roofs,
    roofFraming,
    furniture,
    lights,
    mepBoxes,
  };
}

function buildColumn3D(col: ColumnObject, baseElevM: number): Column3DSpec {
  const hM = col.height * MM_TO_M;
  return {
    id: col.id,
    sourceId: col.id,
    cx: col.cx * MM_TO_M,
    cy: baseElevM + hM / 2,
    cz: col.cy * MM_TO_M,
    width: col.width * MM_TO_M,
    depth: col.depth * MM_TO_M,
    height: hM,
    shape: col.shape,
    rotationY: (-col.rotation * Math.PI) / 180,
    material: col.material,
    materialSpec: col.materialSpec,
  };
}

function buildBeam3D(beam: BeamObject, baseElevM: number): Box3DSpec {
  const dx = (beam.x2 - beam.x1) * MM_TO_M;
  const dz = (beam.y2 - beam.y1) * MM_TO_M;
  const lenM = Math.max(0.05, Math.hypot(dx, dz));
  const depthM = beam.depth * MM_TO_M;
  return {
    id: beam.id,
    sourceId: beam.id,
    cx: ((beam.x1 + beam.x2) / 2) * MM_TO_M,
    cy: baseElevM + beam.elevationMm * MM_TO_M + depthM / 2,
    cz: ((beam.y1 + beam.y2) / 2) * MM_TO_M,
    width: lenM,
    height: depthM,
    depth: beam.width * MM_TO_M,
    rotationY: -Math.atan2(dz, dx),
    material: beam.material,
    materialSpec: beam.materialSpec,
  };
}

function buildStair3D(
  stair: Extract<CadProject["objects"][number], { type: "staircase" }>,
  baseElevM: number
): Stair3DSpec {
  const count = Math.max(3, stair.stepCount);
  const totalHM = stair.totalHeight * MM_TO_M;
  const riserH = totalHM / count;
  const widthM = stair.width * MM_TO_M;
  const runM = stair.runLength * MM_TO_M;
  const baseRad = (stair.rotation * Math.PI) / 180;
  const ox = stair.x * MM_TO_M;
  const oz = stair.y * MM_TO_M;

  const steps: StairStep3DSpec[] = [];

  if (stair.stairType === "spiral") {
    const radius = Math.max(0.8, widthM);
    const treadD = (2 * Math.PI * radius * 0.75) / count;
    for (let i = 0; i < count; i++) {
      const a = baseRad + (i / count) * Math.PI * 1.5;
      steps.push({
        cx: ox + Math.cos(a) * (radius * 0.5),
        cy: baseElevM + (i + 0.5) * riserH,
        cz: oz + Math.sin(a) * (radius * 0.5),
        width: radius * 0.9,
        treadDepth: Math.max(0.22, treadD),
        riserHeight: riserH,
        rotationY: -a,
      });
    }
  } else if (stair.stairType === "l-shaped") {
    const half = Math.ceil(count / 2);
    const tread1 = Math.max(0.22, (runM * 0.55) / half);
    const tread2 = Math.max(0.22, (runM * 0.55) / Math.max(1, count - half));
    for (let i = 0; i < count; i++) {
      let lx = 0;
      let lz = 0;
      let stepRot = 0;
      if (i < half) {
        lx = (i + 0.5) * tread1;
        lz = 0;
      } else {
        const j = i - half;
        lx = half * tread1 + widthM * 0.5;
        lz = widthM * 0.5 + (j + 0.5) * tread2;
        stepRot = Math.PI / 2;
      }
      const rx = lx * Math.cos(baseRad) - lz * Math.sin(baseRad);
      const rz = lx * Math.sin(baseRad) + lz * Math.cos(baseRad);
      steps.push({
        cx: ox + rx,
        cy: baseElevM + (i + 0.5) * riserH,
        cz: oz + rz,
        width: widthM,
        treadDepth: i < half ? tread1 : tread2,
        riserHeight: riserH,
        rotationY: -(baseRad + stepRot),
      });
    }
  } else if (stair.stairType === "u-shaped") {
    const half = Math.ceil(count / 2);
    const treadD = Math.max(0.22, runM / half);
    for (let i = 0; i < count; i++) {
      const isReturn = i >= half;
      const idx = isReturn ? i - half : i;
      const lx = isReturn ? (half - 0.5 - idx) * treadD : (idx + 0.5) * treadD;
      const lz = isReturn ? widthM * 1.15 : 0;
      const rx = lx * Math.cos(baseRad) - lz * Math.sin(baseRad);
      const rz = lx * Math.sin(baseRad) + lz * Math.cos(baseRad);
      steps.push({
        cx: ox + rx,
        cy: baseElevM + (i + 0.5) * riserH,
        cz: oz + rz,
        width: widthM,
        treadDepth: treadD,
        riserHeight: riserH,
        rotationY: -(baseRad + (isReturn ? Math.PI : 0)),
      });
    }
  } else {
    const treadD = Math.max(0.2, runM / count);
    for (let i = 0; i < count; i++) {
      const lx = (i + 0.5) * treadD;
      const rx = lx * Math.cos(baseRad);
      const rz = lx * Math.sin(baseRad);
      steps.push({
        cx: ox + rx,
        cy: baseElevM + (i + 0.5) * riserH,
        cz: oz + rz,
        width: widthM,
        treadDepth: treadD,
        riserHeight: riserH,
        rotationY: -baseRad,
      });
    }
  }

  return {
    id: stair.id,
    sourceId: stair.id,
    stairType: stair.stairType,
    material: stair.material,
    materialSpec: stair.materialSpec,
    steps,
  };
}
