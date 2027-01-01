import type { CadProject, DoorObject, WallObject, WindowObject } from "@/types/cad";
import {
  distance,
  polygonArea,
  polygonPerimeter,
} from "@/engine/geometry";
import { getWallBasis, getWallOpenings } from "@/engine/walls";

export type BomCategory =
  | "Walls"
  | "Flooring & Ceilings"
  | "Doors & Windows"
  | "Structure"
  | "Roofing"
  | "MEP"
  | "Furniture & Lighting";

export interface BomLineItem {
  id: string;
  category: BomCategory;
  item: string;
  spec: string;
  quantity: number;
  unitLabel: string;
  unitCost: number;
  totalCost: number;
}

export interface BomSummary {
  items: BomLineItem[];
  categoryTotals: Record<BomCategory, number>;
  totalCost: number;
  currency: string;
}

export const DEFAULT_UNIT_RATES = {
  wallPerSqM: {
    brick: 95,
    concrete: 115,
    drywall: 55,
    wood: 80,
    stone: 140,
  },
  flooringPerSqM: {
    wood: 75,
    tile: 62,
    marble: 150,
    carpet: 42,
    concrete: 48,
  },
  falseCeilingPerSqM: 45,
  slabPerCubM: 220,
  railingPerM: 140,
  columnPerM: 135,
  beamPerM: 120,
  staircaseBase: 3200,
  doorEach: {
    single: 480,
    double: 920,
    sliding: 850,
    pocket: 780,
    gate: 1450,
  },
  windowPerSqM: 320,
  roofPerSqM: {
    shingle: 58,
    metal: 95,
    tile: 88,
    concrete: 110,
  },
  rafterPerM: 18,
  mepFixtureEach: {
    outlet: 65,
    switch: 55,
    panel: 950,
    drain: 140,
    valve: 120,
    vent: 90,
    "ac-unit": 1800,
  },
  mepLinearPerM: {
    conduit: 14,
    pipe: 26,
    duct: 48,
  },
  furnitureDefault: 450,
  lightFixtureEach: 110,
};

/**
 * Computes an accurate architectural Bill of Materials (BOM) and Cost Estimate
 * from all visible objects across visible building floors.
 */
export function computeProjectBom(
  project: CadProject,
  currency = "$"
): BomSummary {
  const visibleFloorIds = new Set(
    project.floors.filter((f) => f.visible).map((f) => f.id)
  );
  const visibleObjs = project.objects.filter(
    (o) => o.visible && visibleFloorIds.has(o.floorId)
  );

  const items: BomLineItem[] = [];
  const MM_TO_M = 0.001;
  const SQMM_TO_SQM = 1e-6;

  // 1. Walls (net area deducting doors & windows, grouped by material)
  const wallGroups = new Map<
    WallObject["material"],
    { netAreaSqM: number; lenM: number; volCubM: number }
  >();
  for (const obj of visibleObjs) {
    if (obj.type !== "wall") continue;
    const { length } = getWallBasis(obj);
    const lenM = length * MM_TO_M;
    const hM = obj.height * MM_TO_M;
    const tM = obj.thickness * MM_TO_M;
    const grossArea = lenM * hM;
    const openings = getWallOpenings(obj, visibleObjs);
    let openingArea = 0;
    for (const op of openings) {
      openingArea += op.width * MM_TO_M * (op.opening.height * MM_TO_M);
    }
    const netArea = Math.max(0, grossArea - openingArea);
    const prev = wallGroups.get(obj.material) ?? {
      netAreaSqM: 0,
      lenM: 0,
      volCubM: 0,
    };
    prev.netAreaSqM += netArea;
    prev.lenM += lenM;
    prev.volCubM += netArea * tM;
    wallGroups.set(obj.material, prev);
  }
  for (const [mat, data] of wallGroups) {
    const rate = DEFAULT_UNIT_RATES.wallPerSqM[mat] ?? 90;
    items.push({
      id: `bom_wall_${mat}`,
      category: "Walls",
      item: `${mat.charAt(0).toUpperCase() + mat.slice(1)} Wall Assembly`,
      spec: `${data.lenM.toFixed(1)} m run · ${data.volCubM.toFixed(2)} m³`,
      quantity: Number(data.netAreaSqM.toFixed(2)),
      unitLabel: "m²",
      unitCost: rate,
      totalCost: Math.round(data.netAreaSqM * rate),
    });
  }

  // 2. Room Flooring & False Ceilings
  const floorGroups = new Map<string, number>();
  let falseCeilingSqM = 0;
  for (const obj of visibleObjs) {
    if (obj.type !== "room" || obj.points.length < 3) continue;
    const areaSqM = polygonArea(obj.points) * SQMM_TO_SQM;
    floorGroups.set(
      obj.floorFinish,
      (floorGroups.get(obj.floorFinish) ?? 0) + areaSqM
    );
    if (obj.hasFalseCeiling) {
      falseCeilingSqM += areaSqM;
    }
  }
  for (const [finish, area] of floorGroups) {
    const rate =
      DEFAULT_UNIT_RATES.flooringPerSqM[
        finish as keyof typeof DEFAULT_UNIT_RATES.flooringPerSqM
      ] ?? 65;
    items.push({
      id: `bom_floor_${finish}`,
      category: "Flooring & Ceilings",
      item: `${finish.charAt(0).toUpperCase() + finish.slice(1)} Flooring`,
      spec: "Room finish surface",
      quantity: Number(area.toFixed(2)),
      unitLabel: "m²",
      unitCost: rate,
      totalCost: Math.round(area * rate),
    });
  }
  if (falseCeilingSqM > 0) {
    items.push({
      id: "bom_false_ceil",
      category: "Flooring & Ceilings",
      item: "Gypsum False Ceiling",
      spec: "Suspended ceiling system",
      quantity: Number(falseCeilingSqM.toFixed(2)),
      unitLabel: "m²",
      unitCost: DEFAULT_UNIT_RATES.falseCeilingPerSqM,
      totalCost: Math.round(falseCeilingSqM * DEFAULT_UNIT_RATES.falseCeilingPerSqM),
    });
  }

  // 3. Doors & Windows
  const doorGroups = new Map<DoorObject["doorStyle"], number>();
  for (const obj of visibleObjs) {
    if (obj.type === "door") {
      doorGroups.set(obj.doorStyle, (doorGroups.get(obj.doorStyle) ?? 0) + 1);
    }
  }
  for (const [style, count] of doorGroups) {
    const rate = DEFAULT_UNIT_RATES.doorEach[style] ?? 480;
    items.push({
      id: `bom_door_${style}`,
      category: "Doors & Windows",
      item: `${style.charAt(0).toUpperCase() + style.slice(1)} Door`,
      spec: "Frame + hardware + leaf",
      quantity: count,
      unitLabel: "pcs",
      unitCost: rate,
      totalCost: count * rate,
    });
  }

  const windows = visibleObjs.filter((o): o is WindowObject => o.type === "window");
  if (windows.length > 0) {
    const winArea = windows.reduce(
      (acc, w) => acc + w.width * MM_TO_M * (w.height * MM_TO_M),
      0
    );
    items.push({
      id: "bom_windows",
      category: "Doors & Windows",
      item: `Glazed Windows (${windows.length} units)`,
      spec: "Frame + insulated glazing",
      quantity: Number(winArea.toFixed(2)),
      unitLabel: "m²",
      unitCost: DEFAULT_UNIT_RATES.windowPerSqM,
      totalCost: Math.round(winArea * DEFAULT_UNIT_RATES.windowPerSqM),
    });
  }

  // 4. Structure: Columns, Beams, Slabs, Railings, Staircases
  let colLenM = 0;
  let beamLenM = 0;
  let slabVolM3 = 0;
  let railingLenM = 0;
  let stairCount = 0;

  for (const obj of visibleObjs) {
    if (obj.type === "column") colLenM += obj.height * MM_TO_M;
    else if (obj.type === "beam")
      beamLenM += distance({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }) * MM_TO_M;
    else if (obj.type === "slab" && obj.points.length >= 3) {
      const aM2 = polygonArea(obj.points) * SQMM_TO_SQM;
      slabVolM3 += aM2 * (obj.thickness * MM_TO_M);
      if (obj.hasRailing) {
        railingLenM += polygonPerimeter(obj.points, true) * MM_TO_M;
      }
    } else if (obj.type === "staircase") {
      stairCount += 1;
    }
  }
  if (slabVolM3 > 0) {
    items.push({
      id: "bom_slabs",
      category: "Structure",
      item: "Reinforced Concrete Slabs",
      spec: "Floors, balconies & ceilings",
      quantity: Number(slabVolM3.toFixed(2)),
      unitLabel: "m³",
      unitCost: DEFAULT_UNIT_RATES.slabPerCubM,
      totalCost: Math.round(slabVolM3 * DEFAULT_UNIT_RATES.slabPerCubM),
    });
  }
  if (railingLenM > 0) {
    items.push({
      id: "bom_railings",
      category: "Structure",
      item: "Balcony Guard Railings",
      spec: "Posts + top rail",
      quantity: Number(railingLenM.toFixed(2)),
      unitLabel: "m",
      unitCost: DEFAULT_UNIT_RATES.railingPerM,
      totalCost: Math.round(railingLenM * DEFAULT_UNIT_RATES.railingPerM),
    });
  }
  if (colLenM > 0) {
    items.push({
      id: "bom_columns",
      category: "Structure",
      item: "Structural Columns",
      spec: "Vertical load-bearing",
      quantity: Number(colLenM.toFixed(2)),
      unitLabel: "m",
      unitCost: DEFAULT_UNIT_RATES.columnPerM,
      totalCost: Math.round(colLenM * DEFAULT_UNIT_RATES.columnPerM),
    });
  }
  if (beamLenM > 0) {
    items.push({
      id: "bom_beams",
      category: "Structure",
      item: "Structural Beams",
      spec: "Horizontal framing spans",
      quantity: Number(beamLenM.toFixed(2)),
      unitLabel: "m",
      unitCost: DEFAULT_UNIT_RATES.beamPerM,
      totalCost: Math.round(beamLenM * DEFAULT_UNIT_RATES.beamPerM),
    });
  }
  if (stairCount > 0) {
    items.push({
      id: "bom_stairs",
      category: "Structure",
      item: "Staircase Flights",
      spec: "Treads, risers & stringers",
      quantity: stairCount,
      unitLabel: "flight",
      unitCost: DEFAULT_UNIT_RATES.staircaseBase,
      totalCost: stairCount * DEFAULT_UNIT_RATES.staircaseBase,
    });
  }

  // 5. Roofing & Framing
  let rafterTotalM = 0;
  for (const obj of visibleObjs) {
    if (obj.type !== "roof" || obj.points.length < 3) continue;
    const planArea = polygonArea(obj.points) * SQMM_TO_SQM;
    const cosP = Math.max(0.4, Math.cos((obj.pitchDeg * Math.PI) / 180));
    const slopeArea = obj.roofType === "flat" ? planArea : planArea / cosP;
    const rate = DEFAULT_UNIT_RATES.roofPerSqM[obj.material] ?? 65;
    items.push({
      id: `bom_roof_${obj.id}`,
      category: "Roofing",
      item: `${obj.roofType.toUpperCase()} Roof (${obj.material})`,
      spec: `${obj.pitchDeg}° pitch`,
      quantity: Number(slopeArea.toFixed(2)),
      unitLabel: "m²",
      unitCost: rate,
      totalCost: Math.round(slopeArea * rate),
    });

    if (obj.showFraming) {
      const spacingM = Math.max(0.3, (obj.rafterSpacingMm ?? 600) * MM_TO_M);
      rafterTotalM += (slopeArea / spacingM) * 1.15;
    }
  }
  if (rafterTotalM > 0) {
    items.push({
      id: "bom_roof_framing",
      category: "Roofing",
      item: "Roof Timber/Steel Rafter Framing",
      spec: "Ridge + pitched rafters",
      quantity: Number(rafterTotalM.toFixed(1)),
      unitLabel: "m",
      unitCost: DEFAULT_UNIT_RATES.rafterPerM,
      totalCost: Math.round(rafterTotalM * DEFAULT_UNIT_RATES.rafterPerM),
    });
  }

  // 6. MEP (Electrical, Plumbing, HVAC)
  const mepLinear = new Map<string, number>();
  const mepFixtures = new Map<string, number>();
  for (const obj of visibleObjs) {
    if (obj.type !== "mep") continue;
    if (obj.isLinear && obj.points.length >= 2) {
      const lenM = polygonPerimeter(obj.points, false) * MM_TO_M;
      mepLinear.set(obj.mepKind, (mepLinear.get(obj.mepKind) ?? 0) + lenM);
    } else {
      mepFixtures.set(obj.mepKind, (mepFixtures.get(obj.mepKind) ?? 0) + 1);
    }
  }
  for (const [kind, lenM] of mepLinear) {
    const rate =
      DEFAULT_UNIT_RATES.mepLinearPerM[
        kind as keyof typeof DEFAULT_UNIT_RATES.mepLinearPerM
      ] ?? 25;
    items.push({
      id: `bom_mep_lin_${kind}`,
      category: "MEP",
      item: `MEP ${kind.toUpperCase()} Run`,
      spec: "Routed distribution line",
      quantity: Number(lenM.toFixed(2)),
      unitLabel: "m",
      unitCost: rate,
      totalCost: Math.round(lenM * rate),
    });
  }
  for (const [kind, count] of mepFixtures) {
    const rate =
      DEFAULT_UNIT_RATES.mepFixtureEach[
        kind as keyof typeof DEFAULT_UNIT_RATES.mepFixtureEach
      ] ?? 80;
    items.push({
      id: `bom_mep_fix_${kind}`,
      category: "MEP",
      item: `MEP ${kind.toUpperCase()}`,
      spec: "Installed fixture / terminal",
      quantity: count,
      unitLabel: "pcs",
      unitCost: rate,
      totalCost: count * rate,
    });
  }

  // 7. Furniture & Lighting
  const furnCount = visibleObjs.filter((o) => o.type === "furniture").length;
  if (furnCount > 0) {
    items.push({
      id: "bom_furniture",
      category: "Furniture & Lighting",
      item: "Furniture, Cabinetry & Fixtures",
      spec: "Catalog & custom pieces",
      quantity: furnCount,
      unitLabel: "pcs",
      unitCost: DEFAULT_UNIT_RATES.furnitureDefault,
      totalCost: furnCount * DEFAULT_UNIT_RATES.furnitureDefault,
    });
  }
  const lightCount = visibleObjs.filter((o) => o.type === "light").length;
  if (lightCount > 0) {
    items.push({
      id: "bom_lights",
      category: "Furniture & Lighting",
      item: "Architectural Light Fixtures",
      spec: "Ceiling, spot & accent lamps",
      quantity: lightCount,
      unitLabel: "pcs",
      unitCost: DEFAULT_UNIT_RATES.lightFixtureEach,
      totalCost: lightCount * DEFAULT_UNIT_RATES.lightFixtureEach,
    });
  }

  const categoryTotals: Record<BomCategory, number> = {
    Walls: 0,
    "Flooring & Ceilings": 0,
    "Doors & Windows": 0,
    Structure: 0,
    Roofing: 0,
    MEP: 0,
    "Furniture & Lighting": 0,
  };

  let totalCost = 0;
  for (const it of items) {
    categoryTotals[it.category] += it.totalCost;
    totalCost += it.totalCost;
  }

  return {
    items,
    categoryTotals,
    totalCost,
    currency,
  };
}

export function exportBomToCsv(bom: BomSummary, projectName: string): string {
  const rows: string[] = [
    `# HouseCraft Studio Bill of Materials - ${projectName}`,
    "Category,Item,Specification,Quantity,Unit,UnitCost,TotalCost",
  ];
  for (const it of bom.items) {
    const safeSpec = `"${it.spec.replace(/"/g, '""')}"`;
    const safeItem = `"${it.item.replace(/"/g, '""')}"`;
    rows.push(
      `${it.category},${safeItem},${safeSpec},${it.quantity},${it.unitLabel},${it.unitCost},${it.totalCost}`
    );
  }
  rows.push(`TOTAL,,, , , ,${bom.totalCost}`);
  return rows.join("\n");
}
