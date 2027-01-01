import type {
  BeamObject,
  CadObject,
  ColumnObject,
  MepDiscipline,
  MepKind,
  MepObject,
  Point2D,
} from "@/types/cad";
import {
  distance,
  getObjectBoundingBox,
  getOpeningWorldCorners,
  pointToSegmentDistance,
  segmentIntersection,
} from "@/engine/geometry";

export interface MepCatalogItem {
  kind: MepKind;
  discipline: MepDiscipline;
  name: string;
  isLinear: boolean;
  defaultElevationMm: number;
  defaultDiameterMm: number;
  defaultHeightMm: number;
  layerId: string;
  color: string;
}

export const MEP_CATALOG: MepCatalogItem[] = [
  {
    kind: "outlet",
    discipline: "electrical",
    name: "Power Outlet",
    isLinear: false,
    defaultElevationMm: 350,
    defaultDiameterMm: 140,
    defaultHeightMm: 120,
    layerId: "layer_mep_elec",
    color: "#facc15",
  },
  {
    kind: "switch",
    discipline: "electrical",
    name: "Light Switch",
    isLinear: false,
    defaultElevationMm: 1200,
    defaultDiameterMm: 120,
    defaultHeightMm: 120,
    layerId: "layer_mep_elec",
    color: "#fde047",
  },
  {
    kind: "panel",
    discipline: "electrical",
    name: "Breaker Panel",
    isLinear: false,
    defaultElevationMm: 1450,
    defaultDiameterMm: 450,
    defaultHeightMm: 650,
    layerId: "layer_mep_elec",
    color: "#eab308",
  },
  {
    kind: "conduit",
    discipline: "electrical",
    name: "Electrical Conduit",
    isLinear: true,
    defaultElevationMm: 2700,
    defaultDiameterMm: 40,
    defaultHeightMm: 40,
    layerId: "layer_mep_elec",
    color: "#facc15",
  },
  {
    kind: "pipe",
    discipline: "plumbing",
    name: "Water Pipe Run",
    isLinear: true,
    defaultElevationMm: 2550,
    defaultDiameterMm: 50,
    defaultHeightMm: 50,
    layerId: "layer_mep_plumb",
    color: "#38bdf8",
  },
  {
    kind: "drain",
    discipline: "plumbing",
    name: "Floor Drain",
    isLinear: false,
    defaultElevationMm: 20,
    defaultDiameterMm: 180,
    defaultHeightMm: 40,
    layerId: "layer_mep_plumb",
    color: "#0ea5e9",
  },
  {
    kind: "valve",
    discipline: "plumbing",
    name: "Shutoff Valve",
    isLinear: false,
    defaultElevationMm: 600,
    defaultDiameterMm: 160,
    defaultHeightMm: 160,
    layerId: "layer_mep_plumb",
    color: "#0284c7",
  },
  {
    kind: "duct",
    discipline: "hvac",
    name: "HVAC Supply Duct",
    isLinear: true,
    defaultElevationMm: 2680,
    defaultDiameterMm: 300,
    defaultHeightMm: 220,
    layerId: "layer_mep_hvac",
    color: "#34d399",
  },
  {
    kind: "vent",
    discipline: "hvac",
    name: "Ceiling Diffuser",
    isLinear: false,
    defaultElevationMm: 2820,
    defaultDiameterMm: 380,
    defaultHeightMm: 80,
    layerId: "layer_mep_hvac",
    color: "#10b981",
  },
  {
    kind: "ac-unit",
    discipline: "hvac",
    name: "HVAC Air Handler",
    isLinear: false,
    defaultElevationMm: 0,
    defaultDiameterMm: 850,
    defaultHeightMm: 1650,
    layerId: "layer_mep_hvac",
    color: "#059669",
  },
];

export function getMepCatalogItem(kind: MepKind): MepCatalogItem {
  return MEP_CATALOG.find((m) => m.kind === kind) ?? MEP_CATALOG[0];
}

export interface MepClash {
  id: string;
  severity: "high" | "medium";
  objectAId: string;
  objectBId: string;
  objectAName: string;
  objectBName: string;
  description: string;
  point: Point2D;
  elevationMm: number;
}

function zIntervalsOverlap(
  aMin: number,
  aMax: number,
  bMin: number,
  bMax: number,
  clearanceMm = 15
): boolean {
  return aMin < bMax + clearanceMm && aMax + clearanceMm > bMin;
}

function getMepSegments(mep: MepObject): Array<[Point2D, Point2D]> {
  if (mep.isLinear && mep.points.length >= 2) {
    const segs: Array<[Point2D, Point2D]> = [];
    for (let i = 0; i < mep.points.length - 1; i++) {
      segs.push([mep.points[i], mep.points[i + 1]]);
    }
    return segs;
  }
  return [];
}

/**
 * Performs 3D (X, Y, Z-elevation) clash detection across MEP runs/fixtures
 * against structural beams, columns, doorways/windows, and cross-discipline MEP lines.
 */
export function detectMepClashes(
  objects: CadObject[],
  floorId: string
): MepClash[] {
  const floorObjs = objects.filter((o) => o.floorId === floorId && o.visible);
  const meps = floorObjs.filter((o): o is MepObject => o.type === "mep");
  if (meps.length === 0) return [];

  const beams = floorObjs.filter((o): o is BeamObject => o.type === "beam");
  const columns = floorObjs.filter((o): o is ColumnObject => o.type === "column");
  const openings = floorObjs.filter(
    (o) => o.type === "door" || o.type === "window"
  );

  const clashes: MepClash[] = [];
  const seenPairs = new Set<string>();

  const pushClash = (
    a: CadObject,
    b: CadObject,
    severity: "high" | "medium",
    desc: string,
    pt: Point2D,
    elevMm: number
  ) => {
    const key = a.id < b.id ? `${a.id}__${b.id}` : `${b.id}__${a.id}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    clashes.push({
      id: `clash_${key}`,
      severity,
      objectAId: a.id,
      objectBId: b.id,
      objectAName: a.name,
      objectBName: b.name,
      description: desc,
      point: pt,
      elevationMm: elevMm,
    });
  };

  for (let i = 0; i < meps.length; i++) {
    const m = meps[i];
    const mMinZ = m.elevationMm;
    const mMaxZ = m.elevationMm + m.heightMm;
    const mSegs = getMepSegments(m);

    // 1. Check MEP linear runs vs Structural Beams
    for (const beam of beams) {
      if (
        !zIntervalsOverlap(
          mMinZ,
          mMaxZ,
          beam.elevationMm,
          beam.elevationMm + beam.depth
        )
      ) {
        continue;
      }
      const bA = { x: beam.x1, y: beam.y1 };
      const bB = { x: beam.x2, y: beam.y2 };
      for (const [s1, s2] of mSegs) {
        const inter = segmentIntersection(s1, s2, bA, bB);
        if (inter) {
          pushClash(
            m,
            beam,
            "high",
            `${m.name} intersects structural ${beam.name} at ${Math.round(
              m.elevationMm
            )}mm`,
            inter,
            m.elevationMm
          );
        }
      }
    }

    // 2. Check MEP vs Columns
    for (const col of columns) {
      if (!zIntervalsOverlap(mMinZ, mMaxZ, 0, col.height)) continue;
      const rad = Math.max(col.width, col.depth) / 2 + m.diameterMm / 2;
      if (m.isLinear) {
        for (const [s1, s2] of mSegs) {
          const { dist, closest } = pointToSegmentDistance(
            { x: col.cx, y: col.cy },
            s1,
            s2
          );
          if (dist < rad) {
            pushClash(
              m,
              col,
              "high",
              `${m.name} collides with ${col.name}`,
              closest,
              m.elevationMm
            );
          }
        }
      } else if (distance({ x: m.cx, y: m.cy }, { x: col.cx, y: col.cy }) < rad) {
        pushClash(
          m,
          col,
          "high",
          `${m.name} overlaps ${col.name}`,
          { x: m.cx, y: m.cy },
          m.elevationMm
        );
      }
    }

    // 3. Check MEP vs Door/Window openings
    for (const op of openings) {
      const opMinZ = op.type === "window" ? op.sillHeight : 0;
      const opMaxZ = opMinZ + op.height;
      if (!zIntervalsOverlap(mMinZ, mMaxZ, opMinZ, opMaxZ, 0)) continue;
      const corners = getOpeningWorldCorners(op, floorObjs);
      const opBox = getObjectBoundingBox(op, floorObjs);
      const center = { x: opBox.cx, y: opBox.cy };
      const rad = Math.max(opBox.width, opBox.height) / 2;
      void corners;

      if (m.isLinear) {
        for (const [s1, s2] of mSegs) {
          const { dist, closest } = pointToSegmentDistance(center, s1, s2);
          if (dist < rad * 0.65) {
            pushClash(
              m,
              op,
              "medium",
              `${m.name} crosses ${op.name} opening`,
              closest,
              m.elevationMm
            );
          }
        }
      } else if (distance({ x: m.cx, y: m.cy }, center) < rad * 0.7) {
        pushClash(
          m,
          op,
          "medium",
          `${m.name} placed inside ${op.name} opening`,
          { x: m.cx, y: m.cy },
          m.elevationMm
        );
      }
    }

    // 4. Cross-discipline MEP vs MEP clashes (e.g. Plumbing pipe vs HVAC duct or Electrical)
    for (let j = i + 1; j < meps.length; j++) {
      const m2 = meps[j];
      if (m.discipline === m2.discipline) continue;
      if (
        !zIntervalsOverlap(
          mMinZ,
          mMaxZ,
          m2.elevationMm,
          m2.elevationMm + m2.heightMm,
          20
        )
      ) {
        continue;
      }
      const m2Segs = getMepSegments(m2);
      for (const [a1, a2] of mSegs) {
        for (const [b1, b2] of m2Segs) {
          const inter = segmentIntersection(a1, a2, b1, b2);
          if (inter) {
            pushClash(
              m,
              m2,
              "high",
              `${m.discipline.toUpperCase()} (${m.name}) clashes with ${m2.discipline.toUpperCase()} (${m2.name})`,
              inter,
              m.elevationMm
            );
          }
        }
      }
    }
  }

  return clashes;
}
