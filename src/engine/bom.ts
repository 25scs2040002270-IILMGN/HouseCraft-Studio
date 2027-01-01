import type {
  CadObject,
  CadProject,
  WallObject,
} from "@/types/cad";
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
  rateKey: string;
  category: BomCategory;
  item: string;
  spec: string;
  quantity: number;
  unitLabel: string;
  defaultUnitCost: number;
  unitCost: number;
  totalCost: number;
  objectId?: string;
}

export interface BomRateDefinition {
  rateKey: string;
  category: BomCategory;
  label: string;
  unitLabel: string;
  defaultRate: number;
}

export interface ObjectBomInfo {
  rateKey: string;
  category: BomCategory;
  label: string;
  unitLabel: string;
  quantity: number;
  defaultRate: number;
  standardRate: number;
  effectiveRate: number;
  hasObjectOverride: boolean;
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

const MM_TO_M = 0.001;
const SQMM_TO_SQM = 1e-6;

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Returns the full catalog of editable unit rate definitions (Materials, Openings, Structure, MEP, Furniture).
 */
export function getBomRateCatalog(): BomRateDefinition[] {
  const defs: BomRateDefinition[] = [];
  for (const [mat, rate] of Object.entries(DEFAULT_UNIT_RATES.wallPerSqM)) {
    defs.push({
      rateKey: `bom_wall_${mat}`,
      category: "Walls",
      label: `${cap(mat)} Wall`,
      unitLabel: "m²",
      defaultRate: rate,
    });
  }
  for (const [fin, rate] of Object.entries(DEFAULT_UNIT_RATES.flooringPerSqM)) {
    defs.push({
      rateKey: `bom_floor_${fin}`,
      category: "Flooring & Ceilings",
      label: `${cap(fin)} Flooring`,
      unitLabel: "m²",
      defaultRate: rate,
    });
  }
  defs.push({
    rateKey: "bom_false_ceil",
    category: "Flooring & Ceilings",
    label: "Gypsum False Ceiling",
    unitLabel: "m²",
    defaultRate: DEFAULT_UNIT_RATES.falseCeilingPerSqM,
  });
  for (const [style, rate] of Object.entries(DEFAULT_UNIT_RATES.doorEach)) {
    defs.push({
      rateKey: `bom_door_${style}`,
      category: "Doors & Windows",
      label: `${cap(style)} Door`,
      unitLabel: "pcs",
      defaultRate: rate,
    });
  }
  defs.push({
    rateKey: "bom_windows",
    category: "Doors & Windows",
    label: "Glazed Windows",
    unitLabel: "m²",
    defaultRate: DEFAULT_UNIT_RATES.windowPerSqM,
  });
  defs.push(
    {
      rateKey: "bom_slabs",
      category: "Structure",
      label: "Reinforced Concrete Slabs",
      unitLabel: "m³",
      defaultRate: DEFAULT_UNIT_RATES.slabPerCubM,
    },
    {
      rateKey: "bom_railings",
      category: "Structure",
      label: "Balcony Guard Railings",
      unitLabel: "m",
      defaultRate: DEFAULT_UNIT_RATES.railingPerM,
    },
    {
      rateKey: "bom_columns",
      category: "Structure",
      label: "Structural Columns",
      unitLabel: "m",
      defaultRate: DEFAULT_UNIT_RATES.columnPerM,
    },
    {
      rateKey: "bom_beams",
      category: "Structure",
      label: "Structural Beams",
      unitLabel: "m",
      defaultRate: DEFAULT_UNIT_RATES.beamPerM,
    },
    {
      rateKey: "bom_stairs",
      category: "Structure",
      label: "Staircase Flight",
      unitLabel: "flight",
      defaultRate: DEFAULT_UNIT_RATES.staircaseBase,
    }
  );
  for (const [mat, rate] of Object.entries(DEFAULT_UNIT_RATES.roofPerSqM)) {
    defs.push({
      rateKey: `bom_roof_${mat}`,
      category: "Roofing",
      label: `${cap(mat)} Roofing`,
      unitLabel: "m²",
      defaultRate: rate,
    });
  }
  defs.push({
    rateKey: "bom_roof_framing",
    category: "Roofing",
    label: "Roof Rafter Framing",
    unitLabel: "m",
    defaultRate: DEFAULT_UNIT_RATES.rafterPerM,
  });
  for (const [kind, rate] of Object.entries(DEFAULT_UNIT_RATES.mepLinearPerM)) {
    defs.push({
      rateKey: `bom_mep_lin_${kind}`,
      category: "MEP",
      label: `MEP ${kind.toUpperCase()} Run`,
      unitLabel: "m",
      defaultRate: rate,
    });
  }
  for (const [kind, rate] of Object.entries(DEFAULT_UNIT_RATES.mepFixtureEach)) {
    defs.push({
      rateKey: `bom_mep_fix_${kind}`,
      category: "MEP",
      label: `MEP ${kind.toUpperCase()}`,
      unitLabel: "pcs",
      defaultRate: rate,
    });
  }
  defs.push(
    {
      rateKey: "bom_furniture",
      category: "Furniture & Lighting",
      label: "Furniture & Fixtures",
      unitLabel: "pcs",
      defaultRate: DEFAULT_UNIT_RATES.furnitureDefault,
    },
    {
      rateKey: "bom_lights",
      category: "Furniture & Lighting",
      label: "Architectural Lights",
      unitLabel: "pcs",
      defaultRate: DEFAULT_UNIT_RATES.lightFixtureEach,
    }
  );
  return defs;
}

function resolveRate(
  rateKey: string,
  defaultRate: number,
  customRates?: Record<string, number>
): number {
  const v = customRates?.[rateKey];
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : defaultRate;
}

/**
 * Computes single-object BOM quantity, active rate, and live cost.
 * Used in both the Properties Panel inspector and the full BOM modal so numbers always match.
 */
export function computeObjectBomInfo(
  obj: CadObject,
  allObjects: CadObject[],
  customRates?: Record<string, number>
): ObjectBomInfo | null {
  let rateKey = "";
  let category: BomCategory = "Walls";
  let label = "";
  let unitLabel = "pcs";
  let quantity = 0;
  let defaultRate = 0;

  switch (obj.type) {
    case "wall": {
      const { length } = getWallBasis(obj);
      const grossArea = length * MM_TO_M * (obj.height * MM_TO_M);
      const openings = getWallOpenings(obj as WallObject, allObjects);
      let openingArea = 0;
      for (const op of openings) {
        openingArea += op.width * MM_TO_M * (op.opening.height * MM_TO_M);
      }
      quantity = Math.max(0, grossArea - openingArea);
      rateKey = `bom_wall_${obj.material}`;
      category = "Walls";
      label = `${cap(obj.material)} Wall`;
      unitLabel = "m²";
      defaultRate = DEFAULT_UNIT_RATES.wallPerSqM[obj.material] ?? 90;
      break;
    }
    case "room": {
      if (obj.points.length < 3) return null;
      quantity = polygonArea(obj.points) * SQMM_TO_SQM;
      rateKey = `bom_floor_${obj.floorFinish}`;
      category = "Flooring & Ceilings";
      label = `${cap(obj.floorFinish)} Flooring`;
      unitLabel = "m²";
      defaultRate = DEFAULT_UNIT_RATES.flooringPerSqM[obj.floorFinish] ?? 65;
      break;
    }
    case "door": {
      quantity = 1;
      rateKey = `bom_door_${obj.doorStyle}`;
      category = "Doors & Windows";
      label = `${cap(obj.doorStyle)} Door`;
      unitLabel = "pcs";
      defaultRate = DEFAULT_UNIT_RATES.doorEach[obj.doorStyle] ?? 480;
      break;
    }
    case "window": {
      quantity = obj.width * MM_TO_M * (obj.height * MM_TO_M);
      rateKey = "bom_windows";
      category = "Doors & Windows";
      label = "Glazed Windows";
      unitLabel = "m²";
      defaultRate = DEFAULT_UNIT_RATES.windowPerSqM;
      break;
    }
    case "slab": {
      if (obj.points.length < 3) return null;
      quantity = polygonArea(obj.points) * SQMM_TO_SQM * (obj.thickness * MM_TO_M);
      rateKey = "bom_slabs";
      category = "Structure";
      label = "Reinforced Concrete Slabs";
      unitLabel = "m³";
      defaultRate = DEFAULT_UNIT_RATES.slabPerCubM;
      break;
    }
    case "column": {
      quantity = obj.height * MM_TO_M;
      rateKey = "bom_columns";
      category = "Structure";
      label = "Structural Columns";
      unitLabel = "m";
      defaultRate = DEFAULT_UNIT_RATES.columnPerM;
      break;
    }
    case "beam": {
      quantity = distance({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 }) * MM_TO_M;
      rateKey = "bom_beams";
      category = "Structure";
      label = "Structural Beams";
      unitLabel = "m";
      defaultRate = DEFAULT_UNIT_RATES.beamPerM;
      break;
    }
    case "staircase": {
      quantity = 1;
      rateKey = "bom_stairs";
      category = "Structure";
      label = "Staircase Flights";
      unitLabel = "flight";
      defaultRate = DEFAULT_UNIT_RATES.staircaseBase;
      break;
    }
    case "roof": {
      if (obj.points.length < 3) return null;
      const planArea = polygonArea(obj.points) * SQMM_TO_SQM;
      const cosP = Math.max(0.4, Math.cos((obj.pitchDeg * Math.PI) / 180));
      quantity = obj.roofType === "flat" ? planArea : planArea / cosP;
      rateKey = `bom_roof_${obj.material}`;
      category = "Roofing";
      label = `${cap(obj.material)} Roofing`;
      unitLabel = "m²";
      defaultRate = DEFAULT_UNIT_RATES.roofPerSqM[obj.material] ?? 65;
      break;
    }
    case "mep": {
      if (obj.isLinear && obj.points.length >= 2) {
        quantity = polygonPerimeter(obj.points, false) * MM_TO_M;
        rateKey = `bom_mep_lin_${obj.mepKind}`;
        label = `MEP ${obj.mepKind.toUpperCase()} Run`;
        unitLabel = "m";
        defaultRate =
          DEFAULT_UNIT_RATES.mepLinearPerM[
            obj.mepKind as keyof typeof DEFAULT_UNIT_RATES.mepLinearPerM
          ] ?? 25;
      } else {
        quantity = 1;
        rateKey = `bom_mep_fix_${obj.mepKind}`;
        label = `MEP ${obj.mepKind.toUpperCase()}`;
        unitLabel = "pcs";
        defaultRate =
          DEFAULT_UNIT_RATES.mepFixtureEach[
            obj.mepKind as keyof typeof DEFAULT_UNIT_RATES.mepFixtureEach
          ] ?? 80;
      }
      category = "MEP";
      break;
    }
    case "furniture": {
      quantity = 1;
      rateKey = "bom_furniture";
      category = "Furniture & Lighting";
      label = "Furniture & Cabinetry";
      unitLabel = "pcs";
      defaultRate = DEFAULT_UNIT_RATES.furnitureDefault;
      break;
    }
    case "light": {
      quantity = 1;
      rateKey = "bom_lights";
      category = "Furniture & Lighting";
      label = "Architectural Lights";
      unitLabel = "pcs";
      defaultRate = DEFAULT_UNIT_RATES.lightFixtureEach;
      break;
    }
    default:
      return null;
  }

  const standardRate = resolveRate(rateKey, defaultRate, customRates);
  const hasObjectOverride =
    typeof obj.unitRate === "number" && Number.isFinite(obj.unitRate) && obj.unitRate >= 0;
  const effectiveRate = hasObjectOverride ? (obj.unitRate as number) : standardRate;
  const totalCost = Math.round(quantity * effectiveRate);

  return {
    rateKey,
    category,
    label,
    unitLabel,
    quantity: Number(quantity.toFixed(2)),
    defaultRate,
    standardRate,
    effectiveRate,
    hasObjectOverride,
    totalCost,
  };
}

/**
 * Computes an accurate architectural Bill of Materials (BOM) and Cost Estimate
 * from all visible objects across visible building floors, respecting custom material & per-item rates.
 */
export function computeProjectBom(
  project: CadProject,
  currencyOverride?: string
): BomSummary {
  const currency = currencyOverride ?? project.settings.bomCurrency ?? "$";
  const customRates = project.settings.bomRates ?? {};
  const visibleFloorIds = new Set(
    project.floors.filter((f) => f.visible).map((f) => f.id)
  );
  const visibleObjs = project.objects.filter(
    (o) => o.visible && visibleFloorIds.has(o.floorId)
  );

  const items: BomLineItem[] = [];

  // Aggregate standard-rate objects by rateKey, while breaking out per-object rate overrides cleanly
  const stdAgg = new Map<
    string,
    {
      rateKey: string;
      category: BomCategory;
      item: string;
      spec: string;
      quantity: number;
      unitLabel: string;
      defaultRate: number;
      unitCost: number;
      count: number;
      extraLenM: number;
      extraVolM3: number;
    }
  >();

  let falseCeilingSqM = 0;
  let railingLenM = 0;
  let rafterTotalM = 0;

  for (const obj of visibleObjs) {
    const info = computeObjectBomInfo(obj, visibleObjs, customRates);
    if (!info) continue;

    if (obj.type === "room" && obj.hasFalseCeiling) {
      falseCeilingSqM += info.quantity;
    }
    if (obj.type === "slab" && obj.hasRailing && obj.points.length >= 3) {
      railingLenM += polygonPerimeter(obj.points, true) * MM_TO_M;
    }
    if (obj.type === "roof" && obj.showFraming) {
      const spacingM = Math.max(0.3, (obj.rafterSpacingMm ?? 600) * MM_TO_M);
      rafterTotalM += (info.quantity / spacingM) * 1.15;
    }

    if (info.hasObjectOverride) {
      items.push({
        id: `${info.rateKey}_obj_${obj.id}`,
        rateKey: info.rateKey,
        category: info.category,
        item: `${obj.name} (${info.label})`,
        spec: "Custom per-item rate",
        quantity: info.quantity,
        unitLabel: info.unitLabel,
        defaultUnitCost: info.defaultRate,
        unitCost: info.effectiveRate,
        totalCost: Math.round(info.quantity * info.effectiveRate),
        objectId: obj.id,
      });
      continue;
    }

    const existing = stdAgg.get(info.rateKey);
    let extraLen = 0;
    let extraVol = 0;
    if (obj.type === "wall") {
      const { length } = getWallBasis(obj);
      extraLen = length * MM_TO_M;
      extraVol = info.quantity * (obj.thickness * MM_TO_M);
    }

    if (existing) {
      existing.quantity += info.quantity;
      existing.count += 1;
      existing.extraLenM += extraLen;
      existing.extraVolM3 += extraVol;
    } else {
      let itemTitle = info.label;
      let spec = "Project material rate";
      if (obj.type === "wall") {
        itemTitle = `${cap(obj.material)} Wall Assembly`;
      } else if (obj.type === "room") {
        spec = "Room finish surface";
      } else if (obj.type === "door") {
        spec = "Frame + hardware + leaf";
      } else if (obj.type === "roof") {
        spec = "Sloped/flat roof assembly";
      } else if (obj.type === "mep") {
        spec = obj.isLinear ? "Routed distribution line" : "Installed fixture / terminal";
      }
      stdAgg.set(info.rateKey, {
        rateKey: info.rateKey,
        category: info.category,
        item: itemTitle,
        spec,
        quantity: info.quantity,
        unitLabel: info.unitLabel,
        defaultRate: info.defaultRate,
        unitCost: info.standardRate,
        count: 1,
        extraLenM: extraLen,
        extraVolM3: extraVol,
      });
    }
  }

  for (const agg of stdAgg.values()) {
    const qty = Number(agg.quantity.toFixed(2));
    let spec = agg.spec;
    let itemTitle = agg.item;
    if (agg.rateKey.startsWith("bom_wall_")) {
      spec = `${agg.extraLenM.toFixed(1)} m run · ${agg.extraVolM3.toFixed(2)} m³`;
    } else if (agg.rateKey === "bom_windows") {
      itemTitle = `Glazed Windows (${agg.count} units)`;
      spec = "Frame + insulated glazing";
    }
    items.push({
      id: agg.rateKey,
      rateKey: agg.rateKey,
      category: agg.category,
      item: itemTitle,
      spec,
      quantity: qty,
      unitLabel: agg.unitLabel,
      defaultUnitCost: agg.defaultRate,
      unitCost: agg.unitCost,
      totalCost: Math.round(agg.quantity * agg.unitCost),
    });
  }

  if (falseCeilingSqM > 0) {
    const rate = resolveRate(
      "bom_false_ceil",
      DEFAULT_UNIT_RATES.falseCeilingPerSqM,
      customRates
    );
    items.push({
      id: "bom_false_ceil",
      rateKey: "bom_false_ceil",
      category: "Flooring & Ceilings",
      item: "Gypsum False Ceiling",
      spec: "Suspended ceiling system",
      quantity: Number(falseCeilingSqM.toFixed(2)),
      unitLabel: "m²",
      defaultUnitCost: DEFAULT_UNIT_RATES.falseCeilingPerSqM,
      unitCost: rate,
      totalCost: Math.round(falseCeilingSqM * rate),
    });
  }

  if (railingLenM > 0) {
    const rate = resolveRate("bom_railings", DEFAULT_UNIT_RATES.railingPerM, customRates);
    items.push({
      id: "bom_railings",
      rateKey: "bom_railings",
      category: "Structure",
      item: "Balcony Guard Railings",
      spec: "Posts + top rail",
      quantity: Number(railingLenM.toFixed(2)),
      unitLabel: "m",
      defaultUnitCost: DEFAULT_UNIT_RATES.railingPerM,
      unitCost: rate,
      totalCost: Math.round(railingLenM * rate),
    });
  }

  if (rafterTotalM > 0) {
    const rate = resolveRate("bom_roof_framing", DEFAULT_UNIT_RATES.rafterPerM, customRates);
    items.push({
      id: "bom_roof_framing",
      rateKey: "bom_roof_framing",
      category: "Roofing",
      item: "Roof Timber/Steel Rafter Framing",
      spec: "Ridge + pitched rafters",
      quantity: Number(rafterTotalM.toFixed(1)),
      unitLabel: "m",
      defaultUnitCost: DEFAULT_UNIT_RATES.rafterPerM,
      unitCost: rate,
      totalCost: Math.round(rafterTotalM * rate),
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
