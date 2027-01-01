export type Unit = "ft" | "in" | "mm" | "cm" | "m";

export type ToolType =
  | "select"
  | "line"
  | "wall"
  | "rectangle"
  | "circle"
  | "polyline"
  | "eraser"
  | "dimension"
  | "measure"
  | "room"
  | "pan"
  // Stage 2 architectural tools
  | "door"
  | "window"
  | "column"
  | "beam"
  | "slab"
  | "balcony"
  | "ceiling"
  | "staircase"
  | "roof"
  | "wall-split"
  | "wall-trim"
  | "wall-extend"
  | "wall-offset"
  // Stage 3 placement tools
  | "furniture"
  | "light"
  | "mep";

export type ViewMode = "2d" | "3d" | "split";

export type Camera3DProjection = "perspective" | "orthographic";
export type Camera3DPreset = "iso" | "top" | "front" | "side";
export type TransformGizmoMode = "translate" | "rotate" | "scale";
export type RenderQuality = "draft" | "standard" | "realistic";
export type TimeOfDay = "day" | "sunset" | "night";

export type SnapType =
  | "grid"
  | "endpoint"
  | "midpoint"
  | "intersection"
  | "center"
  | "nearest";

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface ObjectStyle {
  stroke: string;
  strokeWidth: number;
  fill: string;
  opacity: number;
  dashArray?: string;
}

export type MaterialCategory =
  | "paint"
  | "tile"
  | "marble"
  | "granite"
  | "wood"
  | "concrete"
  | "glass"
  | "metal"
  | "wallpaper"
  | "roof"
  | "fabric"
  | "foliage"
  | "asphalt";

export type TexturePatternType =
  | "solid"
  | "wood"
  | "tile"
  | "marble"
  | "granite"
  | "brick"
  | "concrete"
  | "wallpaper"
  | "shingle"
  | "metal"
  | "grass";

export interface MaterialSpec {
  presetId: string;
  category: MaterialCategory;
  color: string;
  roughness: number; // 0..1
  metalness: number; // 0..1
  opacity: number; // 0..1
  textureType: TexturePatternType;
}

export type CadObjectType =
  | "line"
  | "wall"
  | "rectangle"
  | "circle"
  | "polyline"
  | "dimension"
  | "room"
  | "door"
  | "window"
  | "column"
  | "beam"
  | "slab"
  | "staircase"
  | "roof"
  | "furniture"
  | "light"
  | "mep";

export interface CadObjectBase {
  id: string;
  type: CadObjectType;
  name: string;
  layerId: string;
  floorId: string;
  groupId?: string;
  visible: boolean;
  locked: boolean;
  rotation: number; // degrees
  style: ObjectStyle;
  materialSpec?: MaterialSpec;
  /** Optional per-object unit rate override for cost estimation (in active currency per unit). */
  unitRate?: number;
  metadata: Record<string, unknown>;
}

export interface LineObject extends CadObjectBase {
  type: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type WallMaterial = "brick" | "concrete" | "drywall" | "wood" | "stone";
export type WallAlignment = "center" | "left" | "right";

export interface WallObject extends CadObjectBase {
  type: "wall";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number; // mm
  height: number; // mm
  wallType: "exterior" | "interior" | "partition" | "boundary";
  material: WallMaterial;
  alignment: WallAlignment;
}

export interface RectangleObject extends CadObjectBase {
  type: "rectangle";
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CircleObject extends CadObjectBase {
  type: "circle";
  cx: number;
  cy: number;
  radius: number;
}

export interface PolylineObject extends CadObjectBase {
  type: "polyline";
  points: Point2D[];
  closed: boolean;
}

export interface DimensionObject extends CadObjectBase {
  type: "dimension";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  offset: number; // perpendicular offset in mm
}

export type RoomCategory =
  | "living"
  | "bedroom"
  | "kitchen"
  | "bathroom"
  | "dining"
  | "study"
  | "hallway"
  | "garage"
  | "other";

export type FloorFinish = "wood" | "tile" | "carpet" | "concrete" | "marble";

export interface RoomObject extends CadObjectBase {
  type: "room";
  points: Point2D[];
  label: string;
  roomType: RoomCategory;
  floorFinish: FloorFinish;
  ceilingHeightMm: number;
  autoDetected?: boolean;
  hasFalseCeiling?: boolean;
  falseCeilingDropMm?: number;
  falseCeilingColor?: string;
}

export type DoorStyle = "single" | "double" | "sliding" | "pocket" | "gate";
export type DoorSwing = "left-in" | "right-in" | "left-out" | "right-out";

export interface DoorObject extends CadObjectBase {
  type: "door";
  wallId: string;
  offsetRatio: number; // 0..1 along host wall centerline
  width: number; // mm
  height: number; // mm
  doorStyle: DoorStyle;
  swingDirection: DoorSwing;
}

export type WindowStyle = "sliding" | "casement" | "fixed" | "awning";

export interface WindowObject extends CadObjectBase {
  type: "window";
  wallId: string;
  offsetRatio: number; // 0..1 along host wall centerline
  width: number; // mm
  height: number; // mm
  sillHeight: number; // mm
  windowStyle: WindowStyle;
  paneCount: number;
}

export type StructuralMaterial = "concrete" | "steel" | "wood" | "brick";

export interface ColumnObject extends CadObjectBase {
  type: "column";
  cx: number;
  cy: number;
  width: number; // mm
  depth: number; // mm
  height: number; // mm
  shape: "rectangular" | "circular";
  material: StructuralMaterial;
}

export interface BeamObject extends CadObjectBase {
  type: "beam";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number; // mm
  depth: number; // mm
  elevationMm: number;
  material: StructuralMaterial;
}

export type SlabKind = "floor" | "balcony" | "ceiling";

export interface SlabObject extends CadObjectBase {
  type: "slab";
  points: Point2D[];
  thickness: number; // mm
  elevationMm: number;
  slabKind: SlabKind;
  hasRailing: boolean;
  railingHeightMm: number;
  material: "concrete" | "wood" | "tile" | "stone";
}

export type StaircaseType = "straight" | "l-shaped" | "u-shaped" | "spiral";

export interface StaircaseObject extends CadObjectBase {
  type: "staircase";
  x: number;
  y: number;
  width: number; // mm
  runLength: number; // mm
  totalHeight: number; // mm
  stepCount: number;
  stairType: StaircaseType;
  material: "wood" | "concrete" | "steel";
}

export type RoofType = "flat" | "gable" | "hip" | "shed";
export type RoofMaterial = "shingle" | "metal" | "tile" | "concrete";

export interface RoofObject extends CadObjectBase {
  type: "roof";
  points: Point2D[];
  roofType: RoofType;
  pitchDeg: number;
  overhangMm: number;
  thickness: number; // mm
  elevationMm: number;
  material: RoofMaterial;
  showFraming?: boolean;
  rafterSpacingMm?: number;
}

export type MepDiscipline = "electrical" | "plumbing" | "hvac";
export type MepKind =
  | "outlet"
  | "switch"
  | "panel"
  | "conduit"
  | "pipe"
  | "drain"
  | "valve"
  | "duct"
  | "vent"
  | "ac-unit";

export interface MepObject extends CadObjectBase {
  type: "mep";
  discipline: MepDiscipline;
  mepKind: MepKind;
  isLinear: boolean;
  cx: number;
  cy: number;
  points: Point2D[];
  elevationMm: number;
  diameterMm: number; // pipe/duct width or fixture width
  heightMm: number; // vertical thickness/height
}

export type FurnitureCategory =
  | "living"
  | "bedroom"
  | "kitchen"
  | "bathroom"
  | "dining"
  | "lighting"
  | "decor"
  | "exterior";

export type FurnitureMountType = "floor" | "wall" | "ceiling";

export interface FurnitureObject extends CadObjectBase {
  type: "furniture";
  catalogId: string;
  category: FurnitureCategory;
  cx: number;
  cy: number;
  elevationMm: number;
  width: number; // mm (local X)
  depth: number; // mm (local Y)
  height: number; // mm (3D vertical Z/Y)
  mountType: FurnitureMountType;
  customModelId?: string;
  customModelFormat?: "glb" | "gltf" | "obj";
}

export type LightKind = "point" | "spot" | "ceiling" | "lamp" | "outdoor";

export interface LightObject extends CadObjectBase {
  type: "light";
  lightKind: LightKind;
  cx: number;
  cy: number;
  elevationMm: number;
  color: string;
  intensity: number;
  rangeMm: number;
  coneAngleDeg: number;
  isOn: boolean;
  castShadow: boolean;
}

export type CadObject =
  | LineObject
  | WallObject
  | RectangleObject
  | CircleObject
  | PolylineObject
  | DimensionObject
  | RoomObject
  | DoorObject
  | WindowObject
  | ColumnObject
  | BeamObject
  | SlabObject
  | StaircaseObject
  | RoofObject
  | FurnitureObject
  | LightObject
  | MepObject;

export type FloorLevelKind =
  | "basement"
  | "ground"
  | "upper"
  | "terrace"
  | "custom";

export interface FloorLevel {
  id: string;
  name: string;
  kind: FloorLevelKind;
  order: number;
  elevationMm: number;
  heightMm: number;
  visible: boolean;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  color: string;
}

export interface SnapSettings {
  enabled: boolean;
  grid: boolean;
  endpoint: boolean;
  midpoint: boolean;
  intersection: boolean;
  object: boolean;
}

export interface LightingEnvironmentSettings {
  timeOfDay: TimeOfDay;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  sunIntensity: number;
  ambientIntensity: number;
  environmentIntensity?: number;
  shadowsEnabled: boolean;
  renderQuality: RenderQuality;
}

export interface ProjectSettings {
  unit: Unit;
  gridSpacingMm: number;
  majorGridEvery: number;
  showGrid: boolean;
  showRulers: boolean;
  orthoEnabled: boolean;
  defaultWallThicknessMm: number;
  defaultWallHeightMm: number;
  snap: SnapSettings;
  lighting: LightingEnvironmentSettings;
  bomCurrency?: string;
  bomRates?: Record<string, number>;
}

export interface CustomModelAsset {
  id: string;
  name: string;
  format: "glb" | "gltf" | "obj";
  dataUrlOrText: string;
  defaultWidthMm: number;
  defaultDepthMm: number;
  defaultHeightMm: number;
}

export interface ViewportState {
  centerX: number;
  centerY: number;
  zoom: number;
  width: number;
  height: number;
}

export interface CadProject {
  id: string;
  name: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  layers: Layer[];
  floors: FloorLevel[];
  activeFloorId: string;
  objects: CadObject[];
  customModels?: CustomModelAsset[];
  viewport: {
    centerX: number;
    centerY: number;
    zoom: number;
  };
}

export interface ProjectSnapshot {
  id: string;
  projectId: string;
  label: string;
  createdAt: string;
  project: CadProject;
}

export interface SnapResult {
  point: Point2D;
  type: SnapType | null;
  sourceObjectId?: string;
  label?: string;
}

export type ResizeHandle =
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w"
  | "start"
  | "end";
