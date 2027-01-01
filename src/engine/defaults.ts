import type {
  CadObjectType,
  CadProject,
  FloorLevel,
  Layer,
  LightingEnvironmentSettings,
  ObjectStyle,
  ProjectSettings,
  RoomCategory,
  Unit,
} from "@/types/cad";
import { getDefaultGridForUnit } from "@/engine/units";
import { BASE_ZOOM_PX_PER_MM } from "@/engine/coordinates";

export const SCHEMA_VERSION = 3;

export function generateId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultLayers(): Layer[] {
  return [
    { id: "layer_walls", name: "Walls", visible: true, locked: false, color: "#e2e8f0" },
    { id: "layer_columns", name: "Columns", visible: true, locked: false, color: "#94a3b8" },
    { id: "layer_beams", name: "Beams", visible: true, locked: false, color: "#cbd5e1" },
    { id: "layer_doors", name: "Doors", visible: true, locked: false, color: "#f59e0b" },
    { id: "layer_windows", name: "Windows", visible: true, locked: false, color: "#38bdf8" },
    { id: "layer_staircases", name: "Staircases", visible: true, locked: false, color: "#a78bfa" },
    { id: "layer_floors", name: "Floors", visible: true, locked: false, color: "#64748b" },
    { id: "layer_roofs", name: "Roofs", visible: true, locked: false, color: "#f97316" },
    { id: "layer_furniture", name: "Furniture", visible: true, locked: false, color: "#fbbf24" },
    { id: "layer_lighting", name: "Lighting", visible: true, locked: false, color: "#fde047" },
    { id: "layer_mep_elec", name: "Electrical (MEP)", visible: true, locked: false, color: "#facc15" },
    { id: "layer_mep_plumb", name: "Plumbing (MEP)", visible: true, locked: false, color: "#38bdf8" },
    { id: "layer_mep_hvac", name: "HVAC (MEP)", visible: true, locked: false, color: "#34d399" },
    { id: "layer_dims", name: "Dimensions", visible: true, locked: false, color: "#38bdf8" },
    { id: "layer_rooms", name: "Room Labels", visible: true, locked: false, color: "#22c55e" },
    { id: "layer_arch", name: "General CAD", visible: true, locked: false, color: "#cbd5e1" },
  ];
}

export function getDefaultLayerIdForType(type: CadObjectType): string {
  switch (type) {
    case "wall":
      return "layer_walls";
    case "column":
      return "layer_columns";
    case "beam":
      return "layer_beams";
    case "door":
      return "layer_doors";
    case "window":
      return "layer_windows";
    case "staircase":
      return "layer_staircases";
    case "slab":
      return "layer_floors";
    case "roof":
      return "layer_roofs";
    case "furniture":
      return "layer_furniture";
    case "light":
      return "layer_lighting";
    case "mep":
      return "layer_mep_elec";
    case "dimension":
      return "layer_dims";
    case "room":
      return "layer_rooms";
    case "line":
    case "rectangle":
    case "circle":
    case "polyline":
      return "layer_arch";
  }
}

export function createDefaultFloors(): FloorLevel[] {
  return [
    {
      id: "floor_ground",
      name: "Ground Floor",
      kind: "ground",
      order: 0,
      elevationMm: 0,
      heightMm: 3000,
      visible: true,
    },
  ];
}

export function createDefaultLightingSettings(): LightingEnvironmentSettings {
  return {
    timeOfDay: "day",
    sunAzimuthDeg: 42,
    sunElevationDeg: 52,
    sunIntensity: 1.25,
    ambientIntensity: 0.65,
    environmentIntensity: 0.75,
    shadowsEnabled: true,
    renderQuality: "standard",
  };
}

export function createDefaultSettings(unit: Unit = "ft"): ProjectSettings {
  const { gridSpacingMm, majorGridEvery } = getDefaultGridForUnit(unit);
  return {
    unit,
    gridSpacingMm,
    majorGridEvery,
    showGrid: true,
    showRulers: true,
    orthoEnabled: false,
    defaultWallThicknessMm: 152.4,
    defaultWallHeightMm: 3000,
    snap: {
      enabled: true,
      grid: true,
      endpoint: true,
      midpoint: true,
      intersection: true,
      object: true,
    },
    lighting: createDefaultLightingSettings(),
    bomCurrency: "$",
    bomRates: {},
  };
}

export function getDefaultStyleForType(type: CadObjectType): ObjectStyle {
  switch (type) {
    case "wall":
      return {
        stroke: "#e2e8f0",
        strokeWidth: 2,
        fill: "#334155",
        opacity: 1,
      };
    case "dimension":
      return {
        stroke: "#38bdf8",
        strokeWidth: 1.5,
        fill: "transparent",
        opacity: 1,
      };
    case "room":
      return {
        stroke: "#22c55e",
        strokeWidth: 1.5,
        fill: "#22c55e",
        opacity: 0.14,
      };
    case "door":
      return {
        stroke: "#f59e0b",
        strokeWidth: 1.8,
        fill: "#78350f",
        opacity: 0.9,
      };
    case "window":
      return {
        stroke: "#38bdf8",
        strokeWidth: 1.8,
        fill: "#0284c7",
        opacity: 0.45,
      };
    case "column":
      return {
        stroke: "#cbd5e1",
        strokeWidth: 1.8,
        fill: "#475569",
        opacity: 1,
      };
    case "beam":
      return {
        stroke: "#94a3b8",
        strokeWidth: 1.5,
        fill: "#334155",
        opacity: 0.7,
        dashArray: "6 3",
      };
    case "slab":
      return {
        stroke: "#64748b",
        strokeWidth: 1.6,
        fill: "#1e293b",
        opacity: 0.55,
      };
    case "staircase":
      return {
        stroke: "#a78bfa",
        strokeWidth: 1.6,
        fill: "#4c1d95",
        opacity: 0.35,
      };
    case "roof":
      return {
        stroke: "#fb923c",
        strokeWidth: 1.8,
        fill: "#7c2d12",
        opacity: 0.25,
        dashArray: "8 4",
      };
    case "furniture":
      return {
        stroke: "#fbbf24",
        strokeWidth: 1.5,
        fill: "#475569",
        opacity: 0.65,
      };
    case "light":
      return {
        stroke: "#fde047",
        strokeWidth: 1.6,
        fill: "#fef08a",
        opacity: 0.85,
      };
    case "mep":
      return {
        stroke: "#facc15",
        strokeWidth: 2,
        fill: "#facc15",
        opacity: 0.9,
      };
    case "line":
    case "polyline":
    case "rectangle":
    case "circle":
      return {
        stroke: "#cbd5e1",
        strokeWidth: 1.8,
        fill: "transparent",
        opacity: 1,
      };
  }
}

export const ROOM_CATEGORY_LABELS: Record<RoomCategory, string> = {
  living: "Living Room",
  bedroom: "Bedroom",
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  dining: "Dining Room",
  study: "Study Room",
  hallway: "Hallway",
  garage: "Garage",
  other: "Other",
};

export function createEmptyProject(
  name = "Untitled Residence",
  unit: Unit = "ft"
): CadProject {
  const now = new Date().toISOString();
  const floors = createDefaultFloors();
  return {
    id: generateId("proj"),
    name,
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    settings: createDefaultSettings(unit),
    layers: createDefaultLayers(),
    floors,
    activeFloorId: floors[0].id,
    objects: [],
    customModels: [],
    viewport: {
      centerX: 0,
      centerY: 0,
      zoom: BASE_ZOOM_PX_PER_MM,
    },
  };
}

export function createStarterProject(): CadProject {
  const project = createEmptyProject("Sample Studio Floorplan", "ft");
  const floorId = project.activeFloorId;
  const ft = 304.8;
  const w = 24 * ft;
  const h = 16 * ft;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const x1 = w / 2;
  const y1 = h / 2;

  const northWallId = generateId("wall");
  const eastWallId = generateId("wall");
  const southWallId = generateId("wall");
  const westWallId = generateId("wall");

  project.objects = [
    {
      id: generateId("room"),
      type: "room",
      name: "Living Studio",
      label: "Living Studio",
      roomType: "living",
      floorFinish: "wood",
      ceilingHeightMm: 3000,
      layerId: "layer_rooms",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("room"),
      metadata: {},
      points: [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ],
    },
    {
      id: northWallId,
      type: "wall",
      name: "North Exterior Wall",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: x0,
      y1: y0,
      x2: x1,
      y2: y0,
      thickness: 152.4,
      height: 3000,
      wallType: "exterior",
      material: "brick",
      alignment: "center",
    },
    {
      id: eastWallId,
      type: "wall",
      name: "East Exterior Wall",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: x1,
      y1: y0,
      x2: x1,
      y2: y1,
      thickness: 152.4,
      height: 3000,
      wallType: "exterior",
      material: "brick",
      alignment: "center",
    },
    {
      id: southWallId,
      type: "wall",
      name: "South Exterior Wall",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: x1,
      y1: y1,
      x2: x0,
      y2: y1,
      thickness: 152.4,
      height: 3000,
      wallType: "exterior",
      material: "brick",
      alignment: "center",
    },
    {
      id: westWallId,
      type: "wall",
      name: "West Exterior Wall",
      layerId: "layer_walls",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: x0,
      y1: y1,
      x2: x0,
      y2: y0,
      thickness: 152.4,
      height: 3000,
      wallType: "exterior",
      material: "brick",
      alignment: "center",
    },
    {
      id: generateId("door"),
      type: "door",
      name: "Main Entry Door",
      layerId: "layer_doors",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("door"),
      metadata: {},
      wallId: southWallId,
      offsetRatio: 0.5,
      width: 3 * ft,
      height: 7 * ft,
      doorStyle: "single",
      swingDirection: "left-in",
    },
    {
      id: generateId("win"),
      type: "window",
      name: "North Picture Window",
      layerId: "layer_windows",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("window"),
      metadata: {},
      wallId: northWallId,
      offsetRatio: 0.5,
      width: 6 * ft,
      height: 4 * ft,
      sillHeight: 3 * ft,
      windowStyle: "casement",
      paneCount: 2,
    },
    {
      id: generateId("win"),
      type: "window",
      name: "East Sliding Window",
      layerId: "layer_windows",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("window"),
      metadata: {},
      wallId: eastWallId,
      offsetRatio: 0.5,
      width: 4 * ft,
      height: 4 * ft,
      sillHeight: 3 * ft,
      windowStyle: "sliding",
      paneCount: 2,
    },
    {
      id: generateId("furn"),
      type: "furniture",
      name: "3-Seater Sofa",
      catalogId: "living-sofa-3",
      category: "living",
      layerId: "layer_furniture",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: { ...getDefaultStyleForType("furniture"), fill: "#475569" },
      metadata: {},
      cx: -1400,
      cy: -400,
      elevationMm: 0,
      width: 2100,
      depth: 900,
      height: 820,
      mountType: "floor",
    },
    {
      id: generateId("furn"),
      type: "furniture",
      name: "Coffee Table",
      catalogId: "living-coffee-table",
      category: "living",
      layerId: "layer_furniture",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: { ...getDefaultStyleForType("furniture"), fill: "#8b5e3c" },
      metadata: {},
      cx: -1400,
      cy: 650,
      elevationMm: 0,
      width: 1200,
      depth: 650,
      height: 420,
      mountType: "floor",
    },
    {
      id: generateId("light"),
      type: "light",
      name: "Center Ceiling Light",
      lightKind: "ceiling",
      layerId: "layer_lighting",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("light"),
      metadata: {},
      cx: 0,
      cy: 0,
      elevationMm: 2850,
      color: "#fff3c4",
      intensity: 1.8,
      rangeMm: 8000,
      coneAngleDeg: 75,
      isOn: true,
      castShadow: false,
    },
    {
      id: generateId("dim"),
      type: "dimension",
      name: "Overall Width",
      layerId: "layer_dims",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("dimension"),
      metadata: {},
      x1: x0,
      y1: y0,
      x2: x1,
      y2: y0,
      offset: -3 * ft,
    },
    {
      id: generateId("dim"),
      type: "dimension",
      name: "Overall Depth",
      layerId: "layer_dims",
      floorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("dimension"),
      metadata: {},
      x1: x1,
      y1: y0,
      x2: x1,
      y2: y1,
      offset: -3 * ft,
    },
  ];
  return project;
}
