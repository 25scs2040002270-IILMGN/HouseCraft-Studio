import { create } from "zustand";
import type {
  CadObject,
  CadProject,
  Camera3DPreset,
  Camera3DProjection,
  CustomModelAsset,
  FloorLevel,
  FloorLevelKind,
  FurnitureObject,
  Layer,
  LightKind,
  LightObject,
  LightingEnvironmentSettings,
  MaterialSpec,
  MepKind,
  MepObject,
  Point2D,
  ProjectSettings,
  ProjectSnapshot,
  RoomObject,
  SnapResult,
  SnapSettings,
  ToolType,
  TransformGizmoMode,
  Unit,
  ViewMode,
  ViewportState,
  WallObject,
} from "@/types/cad";
import {
  BASE_ZOOM_PX_PER_MM,
  fitBoundsToViewport,
  zoomAtScreenPoint,
} from "@/engine/coordinates";
import {
  SCHEMA_VERSION,
  createEmptyProject,
  createStarterProject,
  getDefaultLayerIdForType,
  getDefaultStyleForType,
  generateId,
} from "@/engine/defaults";
import { getCatalogItemById } from "@/engine/furnitureCatalog";
import {
  detectObjectCollisions,
  findContainingRoom,
  getObjectBoundingBox,
  mergeBoundingBoxes,
  mirrorObject,
  rotateObject,
  snapFurnitureToNearestWall,
  translateObject,
} from "@/engine/geometry";
import {
  HistoryStack,
  canRedo,
  canUndo,
  createHistoryStack,
  pushHistory,
  redoHistory,
  undoHistory,
} from "@/engine/history";
import { detectRoomsFromWalls } from "@/engine/roomDetection";
import { getMepCatalogItem } from "@/engine/mep";
import { cloneObjectsWithOffset } from "@/engine/selection";
import { getDefaultGridForUnit, parseDimensionInput } from "@/engine/units";
import {
  createOffsetWall,
  extendWallToTargets,
  joinTwoWalls,
  splitWallAtPoint,
  trimWallAtIntersection,
} from "@/engine/walls";
import {
  ProjectSummary,
  clearRecoveryDraft,
  deleteProjectSnapshot,
  getProjectFromDb,
  getRecoveryDraft,
  listProjectSnapshots,
  listProjectsFromDb,
  normalizeProjectSchema,
  saveProjectSnapshot,
  saveProjectToDb,
  saveRecoveryDraft,
} from "@/persistence/indexedDb";

export interface DraftState {
  points: Point2D[];
  previewPoint: Point2D | null;
  numericInput: string;
  measurementResult: { p1: Point2D; p2: Point2D; distanceMm: number } | null;
}

export interface ContextMenuState {
  screenX: number;
  screenY: number;
  worldPoint: Point2D;
}

export type ModalType = "projects" | "settings" | "export" | "floors" | "bom" | null;
export type RightPanelTab = "properties" | "layers" | "floors" | "lighting";
export type LeftSidebarTab = "tools" | "library" | "mep";

export interface CadStoreState {
  // Project metadata
  projectId: string;
  projectName: string;
  createdAt: string;
  updatedAt: string;
  isDirty: boolean;
  settings: ProjectSettings;
  layers: Layer[];
  floors: FloorLevel[];
  activeFloorId: string;
  showAllFloorsIn3D: boolean;
  history: HistoryStack<CadObject[]>;
  customModels: CustomModelAsset[];
  savedProjects: ProjectSummary[];
  snapshots: ProjectSnapshot[];
  recoveryOffer: { savedAt: string; project: CadProject } | null;
  autoSaveEnabled: boolean;
  dbReady: boolean;

  // Viewport & UI
  viewport: ViewportState;
  viewMode: ViewMode;
  camera3dProjection: Camera3DProjection;
  camera3dPreset: Camera3DPreset;
  camera3dTrigger: number;
  gizmoMode: TransformGizmoMode;
  walkthroughMode: boolean;
  walkthroughEyeHeightM: number;
  leftSidebarTab: LeftSidebarTab;
  rightPanelTab: RightPanelTab;
  activeTool: ToolType;
  activeCatalogItemId: string;
  activeCustomModelId: string | null;
  activeLightKind: LightKind;
  activeMepKind: MepKind;
  cursorWorld: Point2D;
  activeSnap: SnapResult;
  selectedIds: string[];
  hoveredId: string | null;
  clipboard: CadObject[];
  draft: DraftState;
  contextMenu: ContextMenuState | null;
  activeModal: ModalType;
  toast: { message: string; kind: "info" | "success" | "error" } | null;

  // Initialization & Persistence
  bootstrapPersistence: () => Promise<void>;
  refreshProjectList: () => Promise<void>;
  initFromProject: (project: CadProject, markClean?: boolean) => void;
  newProject: (name?: string, unit?: Unit, starter?: boolean) => Promise<void>;
  loadProject: (id: string) => Promise<void>;
  saveProject: () => Promise<void>;
  renameProject: (name: string) => void;
  importProject: (project: CadProject) => Promise<void>;
  getSerializableProject: () => CadProject;

  // Settings
  setUnit: (unit: Unit) => void;
  updateSettings: (partial: Partial<ProjectSettings>) => void;
  updateSnapSettings: (partial: Partial<SnapSettings>) => void;

  // Layers & Multi-Floor Building System
  toggleLayerVisibility: (layerId: string) => void;
  toggleLayerLock: (layerId: string) => void;
  renameLayer: (layerId: string, name: string) => void;
  switchFloor: (floorId: string) => void;
  addFloor: (kind: FloorLevelKind, name?: string, heightMm?: number) => FloorLevel;
  duplicateFloor: (floorId: string) => FloorLevel | null;
  renameFloor: (floorId: string, name: string) => void;
  updateFloorHeight: (floorId: string, heightMm: number) => void;
  toggleFloorVisibility: (floorId: string) => void;
  deleteFloor: (floorId: string) => void;
  setShowAllFloorsIn3D: (show: boolean) => void;

  // Tools, Views & Viewport
  setActiveTool: (tool: ToolType) => void;
  setViewMode: (mode: ViewMode) => void;
  setCamera3DProjection: (proj: Camera3DProjection) => void;
  setCamera3DPreset: (preset: Camera3DPreset) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setViewportSize: (width: number, height: number) => void;
  setViewport: (updater: (prev: ViewportState) => ViewportState) => void;
  zoomBy: (factor: number, screenCenter?: Point2D) => void;
  resetZoom: () => void;
  zoomToFit: () => void;
  setCursorWorld: (pt: Point2D, snap: SnapResult) => void;

  // Object Mutations
  addObject: (obj: CadObject) => void;
  addObjects: (objs: CadObject[]) => void;
  updateObject: (id: string, updater: (obj: CadObject) => CadObject) => void;
  setObjectsWithoutHistory: (objects: CadObject[]) => void;
  commitObjectsWithHistory: (
    nextObjects: CadObject[],
    previousPresent?: CadObject[]
  ) => void;
  deleteSelected: () => void;
  deleteObjectById: (id: string) => void;

  // Wall & Room Architectural Actions
  joinSelectedWalls: () => boolean;
  splitWallAt: (wallId: string, splitPoint: Point2D) => boolean;
  extendWallAt: (wallId: string, clickPoint: Point2D) => boolean;
  trimWallAt: (wallId: string, clickPoint: Point2D) => boolean;
  offsetWallAt: (wallId: string, distanceMm: number, sidePoint: Point2D) => boolean;
  detectRoomsOnActiveFloor: () => RoomObject[];

  // Selection, Grouping, Alignment, Mirroring & Clipboard
  setSelectedIds: (ids: string[]) => void;
  toggleSelectId: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  setHoveredId: (id: string | null) => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  duplicateSelected: () => void;
  rotateSelected: (angleDeg: number) => void;
  mirrorSelected: (axis: "horizontal" | "vertical") => void;
  alignSelected: (
    mode: "left" | "center-x" | "right" | "top" | "middle-y" | "bottom"
  ) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  bringSelectedToFront: () => void;
  sendSelectedToBack: () => void;

  // Undo / Redo
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Draft & Numeric Input
  setDraftPoints: (points: Point2D[]) => void;
  setDraftPreview: (pt: Point2D | null) => void;
  setDraftMeasurement: (
    m: { p1: Point2D; p2: Point2D; distanceMm: number } | null
  ) => void;
  appendNumericInput: (char: string) => void;
  backspaceNumericInput: () => void;
  setNumericInput: (val: string) => void;
  commitNumericDraft: () => boolean;
  finalizePolylineOrRoomDraft: () => boolean;
  clearDraft: () => void;

  // Overlays & Toasts
  setContextMenu: (menu: ContextMenuState | null) => void;
  setActiveModal: (modal: ModalType) => void;
  showToast: (message: string, kind?: "info" | "success" | "error") => void;
  clearToast: () => void;

  // Stage 3: Furniture, Lighting, Materials, Gizmos, Walkthrough & Recovery
  setLeftSidebarTab: (tab: LeftSidebarTab) => void;
  setActiveCatalogItem: (catalogId: string) => void;
  setActiveCustomModel: (modelId: string | null) => void;
  setActiveLightKind: (kind: LightKind) => void;
  setGizmoMode: (mode: TransformGizmoMode) => void;
  setWalkthroughMode: (enabled: boolean) => void;
  setWalkthroughEyeHeight: (meters: number) => void;
  updateLightingSettings: (partial: Partial<LightingEnvironmentSettings>) => void;
  setTimeOfDay: (tod: LightingEnvironmentSettings["timeOfDay"]) => void;
  addCustomModel: (asset: CustomModelAsset) => void;
  placeCatalogFurnitureAt: (
    catalogId: string,
    worldPt: Point2D,
    options?: { snapToWall?: boolean }
  ) => FurnitureObject | null;
  placeCustomModelAt: (modelId: string, worldPt: Point2D) => FurnitureObject | null;
  placeLightAt: (kind: LightKind, worldPt: Point2D) => LightObject;
  setActiveMepKind: (kind: MepKind) => void;
  placeMepFixtureAt: (kind: MepKind, worldPt: Point2D) => MepObject;
  finalizeMepRun: () => boolean;
  applyMaterialToSelected: (materialSpec: MaterialSpec) => void;
  setAutoSaveEnabled: (enabled: boolean) => void;
  createSnapshot: (label?: string) => Promise<void>;
  restoreSnapshot: (snapshot: ProjectSnapshot) => Promise<void>;
  removeSnapshot: (snapshotId: string) => Promise<void>;
  refreshSnapshots: () => Promise<void>;
  acceptRecoveryDraft: () => void;
  dismissRecoveryDraft: () => Promise<void>;
  writeRecoverySnapshot: () => Promise<void>;
}

const initialProject = createStarterProject();

const EMPTY_DRAFT: DraftState = {
  points: [],
  previewPoint: null,
  numericInput: "",
  measurementResult: null,
};

function recomputeFloorElevations(floors: FloorLevel[]): FloorLevel[] {
  const sorted = [...floors].sort((a, b) => a.order - b.order);
  // Anchor ground/order-0 at 0mm; stack upper upward and basement downward
  const zeroIdx = sorted.findIndex((f) => f.order >= 0);
  const anchor = zeroIdx === -1 ? sorted.length : zeroIdx;

  let upElev = 0;
  for (let i = anchor; i < sorted.length; i++) {
    sorted[i] = { ...sorted[i], elevationMm: upElev };
    upElev += sorted[i].heightMm;
  }

  let downElev = 0;
  for (let i = anchor - 1; i >= 0; i--) {
    downElev -= sorted[i].heightMm;
    sorted[i] = { ...sorted[i], elevationMm: downElev };
  }

  return sorted;
}

function expandSelectionWithGroups(
  ids: string[],
  objects: CadObject[]
): string[] {
  const groupIds = new Set<string>();
  const idSet = new Set(ids);
  for (const obj of objects) {
    if (idSet.has(obj.id) && obj.groupId) {
      groupIds.add(obj.groupId);
    }
  }
  if (groupIds.size === 0) return ids;
  const expanded = new Set(ids);
  for (const obj of objects) {
    if (obj.groupId && groupIds.has(obj.groupId)) {
      expanded.add(obj.id);
    }
  }
  return Array.from(expanded);
}

export const useCadStore = create<CadStoreState>((set, get) => ({
  projectId: initialProject.id,
  projectName: initialProject.name,
  createdAt: initialProject.createdAt,
  updatedAt: initialProject.updatedAt,
  isDirty: false,
  settings: initialProject.settings,
  layers: initialProject.layers,
  floors: initialProject.floors,
  activeFloorId: initialProject.activeFloorId,
  showAllFloorsIn3D: true,
  history: createHistoryStack(initialProject.objects),
  customModels: initialProject.customModels ?? [],
  savedProjects: [],
  snapshots: [],
  recoveryOffer: null,
  autoSaveEnabled: true,
  dbReady: false,

  viewport: {
    centerX: initialProject.viewport.centerX,
    centerY: initialProject.viewport.centerY,
    zoom: initialProject.viewport.zoom,
    width: 1000,
    height: 700,
  },
  viewMode: "2d",
  camera3dProjection: "perspective",
  camera3dPreset: "iso",
  camera3dTrigger: 0,
  gizmoMode: "translate",
  walkthroughMode: false,
  walkthroughEyeHeightM: 1.65,
  leftSidebarTab: "tools",
  rightPanelTab: "properties",
  activeTool: "select",
  activeCatalogItemId: "living-sofa-3",
  activeCustomModelId: null,
  activeLightKind: "ceiling",
  activeMepKind: "outlet",
  cursorWorld: { x: 0, y: 0 },
  activeSnap: { point: { x: 0, y: 0 }, type: null },
  selectedIds: [],
  hoveredId: null,
  clipboard: [],
  draft: EMPTY_DRAFT,
  contextMenu: null,
  activeModal: null,
  toast: null,

  bootstrapPersistence: async () => {
    try {
      const recovery = await getRecoveryDraft();
      const list = await listProjectsFromDb();
      if (list.length === 0) {
        const starter = get().getSerializableProject();
        await saveProjectToDb(starter);
        const updatedList = await listProjectsFromDb();
        set({
          savedProjects: updatedList,
          dbReady: true,
          isDirty: false,
          recoveryOffer: recovery,
        });
      } else {
        const latest = await getProjectFromDb(list[0].id);
        if (latest) {
          get().initFromProject(latest, true);
        }
        const snaps = latest ? await listProjectSnapshots(latest.id) : [];
        set({
          savedProjects: list,
          snapshots: snaps,
          dbReady: true,
          recoveryOffer:
            recovery && (!latest || recovery.savedAt > latest.updatedAt)
              ? recovery
              : null,
        });
      }
    } catch {
      set({ dbReady: false });
    }
  },

  refreshProjectList: async () => {
    try {
      const list = await listProjectsFromDb();
      set({ savedProjects: list });
    } catch {
      // ignore if IndexedDB unavailable
    }
  },

  initFromProject: (rawProject, markClean = true) => {
    const project = normalizeProjectSchema(rawProject);
    set((state) => ({
      projectId: project.id,
      projectName: project.name,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      isDirty: !markClean,
      settings: project.settings,
      layers: project.layers,
      floors: project.floors,
      activeFloorId: project.activeFloorId,
      customModels: project.customModels ?? [],
      history: createHistoryStack(project.objects),
      selectedIds: [],
      hoveredId: null,
      draft: EMPTY_DRAFT,
      contextMenu: null,
      viewport: {
        ...state.viewport,
        centerX: project.viewport.centerX,
        centerY: project.viewport.centerY,
        zoom: project.viewport.zoom,
      },
    }));
  },

  newProject: async (name, unit, starter = false) => {
    const activeUnit = unit ?? get().settings.unit;
    const proj = starter
      ? createStarterProject()
      : createEmptyProject(name?.trim() || "Untitled Residence", activeUnit);
    if (name?.trim()) proj.name = name.trim();
    get().initFromProject(proj, true);
    try {
      await saveProjectToDb(proj);
      await get().refreshProjectList();
    } catch {
      // offline/test fallback
    }
    get().showToast(`Created "${proj.name}"`, "success");
  },

  loadProject: async (id) => {
    const proj = await getProjectFromDb(id);
    if (!proj) {
      get().showToast("Project not found in local database.", "error");
      return;
    }
    get().initFromProject(proj, true);
    set({ activeModal: null });
    get().showToast(`Opened "${proj.name}"`, "info");
  },

  saveProject: async () => {
    const proj = get().getSerializableProject();
    try {
      const saved = await saveProjectToDb(proj);
      const list = await listProjectsFromDb();
      set({
        updatedAt: saved.updatedAt,
        isDirty: false,
        savedProjects: list,
      });
      get().showToast(`Saved "${saved.name}"`, "success");
    } catch (err) {
      get().showToast(
        err instanceof Error ? err.message : "Failed to save project",
        "error"
      );
    }
  },

  renameProject: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set({ projectName: trimmed, isDirty: true });
  },

  importProject: async (project) => {
    const normalized = normalizeProjectSchema(project);
    get().initFromProject(normalized, false);
    try {
      await saveProjectToDb(normalized);
      await get().refreshProjectList();
      set({ isDirty: false });
    } catch {
      // ignore if IndexedDB unavailable
    }
    set({ activeModal: null });
    get().showToast(`Imported "${normalized.name}"`, "success");
  },

  getSerializableProject: () => {
    const s = get();
    return {
      id: s.projectId,
      name: s.projectName,
      schemaVersion: SCHEMA_VERSION,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      settings: s.settings,
      layers: s.layers,
      floors: s.floors,
      activeFloorId: s.activeFloorId,
      objects: s.history.present,
      customModels: s.customModels,
      viewport: {
        centerX: s.viewport.centerX,
        centerY: s.viewport.centerY,
        zoom: s.viewport.zoom,
      },
    };
  },

  setUnit: (unit) => {
    const { gridSpacingMm, majorGridEvery } = getDefaultGridForUnit(unit);
    set((state) => ({
      isDirty: true,
      settings: {
        ...state.settings,
        unit,
        gridSpacingMm,
        majorGridEvery,
      },
    }));
  },

  updateSettings: (partial) => {
    set((state) => ({
      isDirty: true,
      settings: {
        ...state.settings,
        ...partial,
      },
    }));
  },

  updateSnapSettings: (partial) => {
    set((state) => ({
      isDirty: true,
      settings: {
        ...state.settings,
        snap: {
          ...state.settings.snap,
          ...partial,
        },
      },
    }));
  },

  // Layers
  toggleLayerVisibility: (layerId) => {
    set((state) => ({
      isDirty: true,
      layers: state.layers.map((l) =>
        l.id === layerId ? { ...l, visible: !l.visible } : l
      ),
    }));
  },

  toggleLayerLock: (layerId) => {
    set((state) => ({
      isDirty: true,
      layers: state.layers.map((l) =>
        l.id === layerId ? { ...l, locked: !l.locked } : l
      ),
    }));
  },

  renameLayer: (layerId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((state) => ({
      isDirty: true,
      layers: state.layers.map((l) =>
        l.id === layerId ? { ...l, name: trimmed } : l
      ),
    }));
  },

  // Floors
  switchFloor: (floorId) => {
    const exists = get().floors.some((f) => f.id === floorId);
    if (!exists) return;
    set({
      activeFloorId: floorId,
      selectedIds: [],
      hoveredId: null,
      draft: EMPTY_DRAFT,
      contextMenu: null,
    });
  },

  addFloor: (kind, customName, heightMm = 3000) => {
    const s = get();
    const minOrder = Math.min(...s.floors.map((f) => f.order));
    const maxOrder = Math.max(...s.floors.map((f) => f.order));

    let order = maxOrder + 1;
    let defaultName = `Level ${order}`;
    if (kind === "basement") {
      order = Math.min(-1, minOrder - 1);
      defaultName = minOrder < 0 ? `Basement ${Math.abs(order)}` : "Basement";
    } else if (kind === "terrace") {
      order = maxOrder + 1;
      defaultName = "Terrace";
    } else if (kind === "upper") {
      const upperCount = s.floors.filter((f) => f.order > 0 && f.kind !== "terrace").length + 1;
      defaultName =
        upperCount === 1
          ? "First Floor"
          : upperCount === 2
          ? "Second Floor"
          : `Floor ${upperCount}`;
    }

    const newFloor: FloorLevel = {
      id: generateId("floor"),
      name: customName?.trim() || defaultName,
      kind,
      order,
      elevationMm: 0,
      heightMm,
      visible: true,
    };

    const nextFloors = recomputeFloorElevations([...s.floors, newFloor]);
    const finalFloor = nextFloors.find((f) => f.id === newFloor.id) ?? newFloor;

    set({
      floors: nextFloors,
      activeFloorId: finalFloor.id,
      selectedIds: [],
      draft: EMPTY_DRAFT,
      isDirty: true,
    });
    s.showToast(`Added "${finalFloor.name}"`, "success");
    return finalFloor;
  },

  duplicateFloor: (floorId) => {
    const s = get();
    const src = s.floors.find((f) => f.id === floorId);
    if (!src) return null;

    const maxOrder = Math.max(...s.floors.map((f) => f.order));
    const newFloor: FloorLevel = {
      id: generateId("floor"),
      name: `${src.name} (Copy)`,
      kind: src.kind === "ground" ? "upper" : src.kind,
      order: src.kind === "basement" ? Math.min(...s.floors.map((f) => f.order)) - 1 : maxOrder + 1,
      elevationMm: 0,
      heightMm: src.heightMm,
      visible: true,
    };

    const nextFloors = recomputeFloorElevations([...s.floors, newFloor]);

    // Clone objects on source floor and remap wallIds for doors/windows
    const srcObjects = s.history.present.filter((o) => o.floorId === floorId);
    const idMap = new Map<string, string>();
    for (const obj of srcObjects) {
      idMap.set(obj.id, generateId(obj.type));
    }

    const clonedObjects = srcObjects.map((obj) => {
      const copy = structuredClone(obj);
      copy.id = idMap.get(obj.id)!;
      copy.floorId = newFloor.id;
      if (copy.groupId) copy.groupId = undefined;
      if (copy.type === "door" || copy.type === "window") {
        const mappedWall = idMap.get(copy.wallId);
        if (mappedWall) copy.wallId = mappedWall;
      }
      return copy;
    });

    set({
      floors: nextFloors,
      activeFloorId: newFloor.id,
      history: pushHistory(s.history, [...s.history.present, ...clonedObjects]),
      selectedIds: [],
      draft: EMPTY_DRAFT,
      isDirty: true,
    });
    s.showToast(`Duplicated "${src.name}"`, "success");
    return nextFloors.find((f) => f.id === newFloor.id) ?? newFloor;
  },

  renameFloor: (floorId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((state) => ({
      isDirty: true,
      floors: state.floors.map((f) =>
        f.id === floorId ? { ...f, name: trimmed } : f
      ),
    }));
  },

  updateFloorHeight: (floorId, heightMm) => {
    if (heightMm < 1500) return;
    set((state) => ({
      isDirty: true,
      floors: recomputeFloorElevations(
        state.floors.map((f) =>
          f.id === floorId ? { ...f, heightMm } : f
        )
      ),
    }));
  },

  toggleFloorVisibility: (floorId) => {
    set((state) => ({
      isDirty: true,
      floors: state.floors.map((f) =>
        f.id === floorId ? { ...f, visible: !f.visible } : f
      ),
    }));
  },

  deleteFloor: (floorId) => {
    const s = get();
    if (s.floors.length <= 1) {
      s.showToast("Cannot delete the only floor in the project.", "error");
      return;
    }
    const remainingFloors = recomputeFloorElevations(
      s.floors.filter((f) => f.id !== floorId)
    );
    const nextActive =
      s.activeFloorId === floorId ? remainingFloors[0].id : s.activeFloorId;
    const remainingObjects = s.history.present.filter(
      (o) => o.floorId !== floorId
    );
    set({
      floors: remainingFloors,
      activeFloorId: nextActive,
      history: pushHistory(s.history, remainingObjects),
      selectedIds: [],
      isDirty: true,
    });
    s.showToast("Deleted floor level", "info");
  },

  setShowAllFloorsIn3D: (show) => set({ showAllFloorsIn3D: show }),

  setActiveTool: (tool) => {
    set({
      activeTool: tool,
      draft: EMPTY_DRAFT,
      contextMenu: null,
    });
  },

  setViewMode: (mode) => set({ viewMode: mode, contextMenu: null }),
  setCamera3DProjection: (camera3dProjection) => set({ camera3dProjection }),
  setCamera3DPreset: (camera3dPreset) =>
    set((state) => ({
      camera3dPreset,
      camera3dTrigger: state.camera3dTrigger + 1,
    })),
  setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),

  setViewportSize: (width, height) => {
    set((state) => {
      if (state.viewport.width === width && state.viewport.height === height) {
        return state;
      }
      return {
        viewport: {
          ...state.viewport,
          width: Math.max(100, width),
          height: Math.max(100, height),
        },
      };
    });
  },

  setViewport: (updater) => {
    set((state) => ({
      viewport: updater(state.viewport),
    }));
  },

  zoomBy: (factor, screenCenter) => {
    set((state) => {
      const target = screenCenter ?? {
        x: state.viewport.width / 2,
        y: state.viewport.height / 2,
      };
      return {
        viewport: zoomAtScreenPoint(state.viewport, target, factor),
      };
    });
  },

  resetZoom: () => {
    set((state) => ({
      viewport: {
        ...state.viewport,
        centerX: 0,
        centerY: 0,
        zoom: BASE_ZOOM_PX_PER_MM,
      },
    }));
  },

  zoomToFit: () => {
    const s = get();
    const objs = s.history.present.filter((o) => o.floorId === s.activeFloorId);
    if (objs.length === 0) {
      s.resetZoom();
      return;
    }
    const merged = mergeBoundingBoxes(
      objs.map((o) => getObjectBoundingBox(o, objs))
    );
    if (!merged) return;
    set({
      viewport: fitBoundsToViewport(
        merged,
        s.viewport.width,
        s.viewport.height,
        90
      ),
    });
  },

  setCursorWorld: (pt, snap) => {
    set({ cursorWorld: pt, activeSnap: snap });
  },

  addObject: (obj) => {
    set((state) => {
      const ensured: CadObject = {
        ...obj,
        floorId: obj.floorId || state.activeFloorId,
        layerId: obj.layerId || getDefaultLayerIdForType(obj.type),
      };
      return {
        history: pushHistory(state.history, [...state.history.present, ensured]),
        isDirty: true,
      };
    });
  },

  addObjects: (objs) => {
    if (objs.length === 0) return;
    set((state) => {
      const ensured = objs.map((obj) => ({
        ...obj,
        floorId: obj.floorId || state.activeFloorId,
        layerId: obj.layerId || getDefaultLayerIdForType(obj.type),
      }));
      return {
        history: pushHistory(state.history, [...state.history.present, ...ensured]),
        isDirty: true,
      };
    });
  },

  updateObject: (id, updater) => {
    set((state) => {
      const next = state.history.present.map((obj) =>
        obj.id === id ? updater(obj) : obj
      );
      return {
        history: pushHistory(state.history, next),
        isDirty: true,
      };
    });
  },

  setObjectsWithoutHistory: (objects) => {
    set((state) => ({
      history: {
        ...state.history,
        present: objects,
      },
      isDirty: true,
    }));
  },

  commitObjectsWithHistory: (nextObjects, previousPresent) => {
    set((state) => {
      const baseStack = previousPresent
        ? { ...state.history, present: previousPresent }
        : state.history;
      return {
        history: pushHistory(baseStack, nextObjects),
        isDirty: true,
      };
    });
  },

  deleteSelected: () => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const lockedLayerIds = new Set(
      s.layers.filter((l) => l.locked).map((l) => l.id)
    );
    const delSet = new Set(
      s.history.present
        .filter(
          (o) =>
            s.selectedIds.includes(o.id) &&
            !o.locked &&
            !lockedLayerIds.has(o.layerId)
        )
        .map((o) => o.id)
    );
    if (delSet.size === 0) {
      s.showToast("Selected object(s) are locked.", "error");
      return;
    }
    // Cascade delete doors/windows attached to deleted walls
    const next = s.history.present.filter((o) => {
      if (delSet.has(o.id)) return false;
      if ((o.type === "door" || o.type === "window") && delSet.has(o.wallId)) {
        return false;
      }
      return true;
    });
    set({
      history: pushHistory(s.history, next),
      selectedIds: [],
      isDirty: true,
      contextMenu: null,
    });
  },

  deleteObjectById: (id) => {
    const s = get();
    const target = s.history.present.find((o) => o.id === id);
    if (!target) return;
    const layer = s.layers.find((l) => l.id === target.layerId);
    if (target.locked || layer?.locked) {
      s.showToast("Object is on a locked layer.", "error");
      return;
    }
    set((state) => ({
      history: pushHistory(
        state.history,
        state.history.present.filter((o) => {
          if (o.id === id) return false;
          if ((o.type === "door" || o.type === "window") && o.wallId === id) {
            return false;
          }
          return true;
        })
      ),
      selectedIds: state.selectedIds.filter((sid) => sid !== id),
      isDirty: true,
    }));
  },

  // Wall & Room Operations
  joinSelectedWalls: () => {
    const s = get();
    const selectedWalls = s.history.present.filter(
      (o): o is WallObject =>
        o.type === "wall" &&
        o.floorId === s.activeFloorId &&
        s.selectedIds.includes(o.id)
    );
    if (selectedWalls.length !== 2) {
      s.showToast("Select exactly 2 walls to join.", "error");
      return false;
    }
    const joined = joinTwoWalls(selectedWalls[0], selectedWalls[1]);
    if (!joined) {
      s.showToast("Selected walls are parallel and cannot be joined.", "error");
      return false;
    }
    const [w1, w2] = joined;
    const next = s.history.present.map((o) =>
      o.id === w1.id ? w1 : o.id === w2.id ? w2 : o
    );
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
      contextMenu: null,
    });
    s.showToast("Joined walls at intersection", "success");
    return true;
  },

  splitWallAt: (wallId, splitPoint) => {
    const s = get();
    const wall = s.history.present.find(
      (o): o is WallObject => o.type === "wall" && o.id === wallId
    );
    if (!wall) return false;
    const splitRes = splitWallAtPoint(
      wall,
      splitPoint,
      s.history.present,
      generateId
    );
    if (!splitRes) {
      s.showToast("Click closer to the middle of the wall to split.", "error");
      return false;
    }
    const openingMap = new Map(splitRes.updatedOpenings.map((op) => [op.id, op]));
    const next: CadObject[] = [];
    for (const o of s.history.present) {
      if (o.id === wall.id) {
        next.push(splitRes.wall1, splitRes.wall2);
      } else if (openingMap.has(o.id)) {
        next.push(openingMap.get(o.id)!);
      } else {
        next.push(o);
      }
    }
    set({
      history: pushHistory(s.history, next),
      selectedIds: [splitRes.wall1.id, splitRes.wall2.id],
      isDirty: true,
    });
    s.showToast("Split wall into 2 segments", "success");
    return true;
  },

  extendWallAt: (wallId, clickPoint) => {
    const s = get();
    const wall = s.history.present.find(
      (o): o is WallObject => o.type === "wall" && o.id === wallId
    );
    if (!wall) return false;
    const floorWalls = s.history.present.filter(
      (o): o is WallObject => o.type === "wall" && o.floorId === wall.floorId
    );
    const extended = extendWallToTargets(wall, floorWalls, clickPoint);
    if (!extended) {
      s.showToast("No intersecting target wall found ahead of endpoint.", "error");
      return false;
    }
    const next = s.history.present.map((o) => (o.id === wall.id ? extended : o));
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
    });
    s.showToast("Extended wall to target", "success");
    return true;
  },

  trimWallAt: (wallId, clickPoint) => {
    const s = get();
    const wall = s.history.present.find(
      (o): o is WallObject => o.type === "wall" && o.id === wallId
    );
    if (!wall) return false;
    const floorWalls = s.history.present.filter(
      (o): o is WallObject => o.type === "wall" && o.floorId === wall.floorId
    );
    const trimmed = trimWallAtIntersection(wall, floorWalls, clickPoint);
    if (!trimmed) {
      s.showToast("No intersecting wall found to trim against.", "error");
      return false;
    }
    const next = s.history.present.map((o) => (o.id === wall.id ? trimmed : o));
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
    });
    s.showToast("Trimmed wall at intersection", "success");
    return true;
  },

  offsetWallAt: (wallId, distanceMm, sidePoint) => {
    const s = get();
    const wall = s.history.present.find(
      (o): o is WallObject => o.type === "wall" && o.id === wallId
    );
    if (!wall) return false;
    const newWall = createOffsetWall(wall, distanceMm, sidePoint, generateId);
    set({
      history: pushHistory(s.history, [...s.history.present, newWall]),
      selectedIds: [newWall.id],
      isDirty: true,
    });
    s.showToast("Created offset wall", "success");
    return true;
  },

  detectRoomsOnActiveFloor: () => {
    const s = get();
    const floorWalls = s.history.present.filter(
      (o): o is WallObject =>
        o.type === "wall" && o.floorId === s.activeFloorId && o.visible
    );
    const existingRooms = s.history.present.filter(
      (o): o is RoomObject => o.type === "room" && o.floorId === s.activeFloorId
    );
    const detected = detectRoomsFromWalls(
      floorWalls,
      existingRooms,
      s.activeFloorId,
      generateId
    );

    if (detected.length === 0) {
      s.showToast(
        "No closed wall loops found on the current floor.",
        "info"
      );
      return [];
    }

    // Replace previous auto-detected rooms on this floor while keeping manual non-matching rooms
    const detectedIds = new Set(detected.map((d) => d.id));
    const kept = s.history.present.filter((o) => {
      if (o.floorId !== s.activeFloorId) return true;
      if (o.type !== "room") return true;
      if (detectedIds.has(o.id)) return false;
      return !o.autoDetected;
    });

    const next = [...detected, ...kept];
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
    });
    s.showToast(`Detected ${detected.length} enclosed room(s)`, "success");
    return detected;
  },

  // Selection, Grouping, Alignment, Mirroring
  setSelectedIds: (ids) => {
    const objs = get().history.present;
    set({ selectedIds: expandSelectionWithGroups(ids, objs) });
  },

  toggleSelectId: (id) => {
    set((state) => {
      const exists = state.selectedIds.includes(id);
      const base = exists
        ? state.selectedIds.filter((sid) => sid !== id)
        : [...state.selectedIds, id];
      return {
        selectedIds: expandSelectionWithGroups(base, state.history.present),
      };
    });
  },

  selectAll: () => {
    const s = get();
    const visibleLayers = new Set(
      s.layers.filter((l) => l.visible).map((l) => l.id)
    );
    set({
      selectedIds: s.history.present
        .filter(
          (o) =>
            o.visible &&
            o.floorId === s.activeFloorId &&
            visibleLayers.has(o.layerId)
        )
        .map((o) => o.id),
    });
  },

  clearSelection: () => set({ selectedIds: [], contextMenu: null }),
  setHoveredId: (id) => set({ hoveredId: id }),

  copySelected: () => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const copied = s.history.present
      .filter((o) => selSet.has(o.id))
      .map((o) => structuredClone(o));
    set({ clipboard: copied });
    s.showToast(`Copied ${copied.length} object(s)`, "info");
  },

  pasteClipboard: () => {
    const s = get();
    if (s.clipboard.length === 0) return;
    const offset = s.settings.gridSpacingMm || 304.8;
    const clones = cloneObjectsWithOffset(
      s.clipboard,
      offset,
      offset,
      () => generateId("obj")
    ).map((c) => ({ ...c, floorId: s.activeFloorId, groupId: undefined }));

    set({
      history: pushHistory(s.history, [...s.history.present, ...clones]),
      selectedIds: clones.map((c) => c.id),
      clipboard: clones.map((c) => structuredClone(c)),
      isDirty: true,
      contextMenu: null,
    });
    s.showToast(`Pasted ${clones.length} object(s)`, "info");
  },

  duplicateSelected: () => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const selected = s.history.present.filter((o) => selSet.has(o.id));
    const offset = s.settings.gridSpacingMm || 304.8;
    const clones = cloneObjectsWithOffset(
      selected,
      offset,
      offset,
      () => generateId("obj")
    ).map((c) => ({ ...c, groupId: undefined }));

    set({
      history: pushHistory(s.history, [...s.history.present, ...clones]),
      selectedIds: clones.map((c) => c.id),
      isDirty: true,
      contextMenu: null,
    });
  },

  rotateSelected: (angleDeg) => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const selObjs = s.history.present.filter((o) => selSet.has(o.id));
    const bb = mergeBoundingBoxes(
      selObjs.map((o) => getObjectBoundingBox(o, s.history.present))
    );
    if (!bb) return;
    const pivot = { x: bb.cx, y: bb.cy };
    const next = s.history.present.map((obj) =>
      selSet.has(obj.id) ? rotateObject(obj, angleDeg, pivot) : obj
    );
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
      contextMenu: null,
    });
  },

  mirrorSelected: (axis) => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const selObjs = s.history.present.filter((o) => selSet.has(o.id));
    const bb = mergeBoundingBoxes(
      selObjs.map((o) => getObjectBoundingBox(o, s.history.present))
    );
    if (!bb) return;
    const pivot = { x: bb.cx, y: bb.cy };
    const next = s.history.present.map((obj) =>
      selSet.has(obj.id) ? mirrorObject(obj, axis, pivot) : obj
    );
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
      contextMenu: null,
    });
  },

  alignSelected: (mode) => {
    const s = get();
    if (s.selectedIds.length < 2) return;
    const selSet = new Set(s.selectedIds);
    const selObjs = s.history.present.filter((o) => selSet.has(o.id));
    const boxes = new Map(
      selObjs.map((o) => [o.id, getObjectBoundingBox(o, s.history.present)])
    );
    const target = mergeBoundingBoxes(Array.from(boxes.values()));
    if (!target) return;

    const next = s.history.present.map((obj) => {
      if (!selSet.has(obj.id)) return obj;
      const bb = boxes.get(obj.id)!;
      let dx = 0;
      let dy = 0;
      if (mode === "left") dx = target.minX - bb.minX;
      else if (mode === "center-x") dx = target.cx - bb.cx;
      else if (mode === "right") dx = target.maxX - bb.maxX;
      else if (mode === "top") dy = target.minY - bb.minY;
      else if (mode === "middle-y") dy = target.cy - bb.cy;
      else if (mode === "bottom") dy = target.maxY - bb.maxY;
      return translateObject(obj, dx, dy);
    });

    set({
      history: pushHistory(s.history, next),
      isDirty: true,
      contextMenu: null,
    });
  },

  groupSelected: () => {
    const s = get();
    if (s.selectedIds.length < 2) return;
    const gid = generateId("grp");
    const selSet = new Set(s.selectedIds);
    const next = s.history.present.map((o) =>
      selSet.has(o.id) ? { ...o, groupId: gid } : o
    );
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
      contextMenu: null,
    });
    s.showToast(`Grouped ${selSet.size} objects`, "info");
  },

  ungroupSelected: () => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const next = s.history.present.map((o) =>
      selSet.has(o.id) ? { ...o, groupId: undefined } : o
    );
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
      contextMenu: null,
    });
    s.showToast("Ungrouped selection", "info");
  },

  bringSelectedToFront: () => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const rest = s.history.present.filter((o) => !selSet.has(o.id));
    const sel = s.history.present.filter((o) => selSet.has(o.id));
    set({
      history: pushHistory(s.history, [...rest, ...sel]),
      isDirty: true,
      contextMenu: null,
    });
  },

  sendSelectedToBack: () => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const sel = s.history.present.filter((o) => selSet.has(o.id));
    const rest = s.history.present.filter((o) => !selSet.has(o.id));
    set({
      history: pushHistory(s.history, [...sel, ...rest]),
      isDirty: true,
      contextMenu: null,
    });
  },

  undo: () => {
    set((state) => {
      if (!canUndo(state.history)) return state;
      const nextHistory = undoHistory(state.history);
      const validIds = new Set(nextHistory.present.map((o) => o.id));
      return {
        history: nextHistory,
        selectedIds: state.selectedIds.filter((id) => validIds.has(id)),
        isDirty: true,
      };
    });
  },

  redo: () => {
    set((state) => {
      if (!canRedo(state.history)) return state;
      const nextHistory = redoHistory(state.history);
      const validIds = new Set(nextHistory.present.map((o) => o.id));
      return {
        history: nextHistory,
        selectedIds: state.selectedIds.filter((id) => validIds.has(id)),
        isDirty: true,
      };
    });
  },

  canUndo: () => canUndo(get().history),
  canRedo: () => canRedo(get().history),

  setDraftPoints: (points) =>
    set((state) => ({
      draft: { ...state.draft, points },
    })),

  setDraftPreview: (previewPoint) =>
    set((state) => ({
      draft: { ...state.draft, previewPoint },
    })),

  setDraftMeasurement: (measurementResult) =>
    set((state) => ({
      draft: { ...state.draft, measurementResult },
    })),

  appendNumericInput: (char) =>
    set((state) => ({
      draft: {
        ...state.draft,
        numericInput: state.draft.numericInput + char,
      },
    })),

  backspaceNumericInput: () =>
    set((state) => ({
      draft: {
        ...state.draft,
        numericInput: state.draft.numericInput.slice(0, -1),
      },
    })),

  setNumericInput: (val) =>
    set((state) => ({
      draft: { ...state.draft, numericInput: val },
    })),

  commitNumericDraft: () => {
    const s = get();
    const { points, previewPoint, numericInput } = s.draft;
    if (points.length === 0) return false;

    const raw = numericInput.trim();
    if (!raw) {
      if (
        s.activeTool === "polyline" ||
        s.activeTool === "room" ||
        s.activeTool === "slab" ||
        s.activeTool === "balcony" ||
        s.activeTool === "ceiling" ||
        s.activeTool === "roof"
      ) {
        return s.finalizePolylineOrRoomDraft();
      }
      return false;
    }

    const unit = s.settings.unit;
    const anchor = points[points.length - 1];
    const target = previewPoint ?? { x: anchor.x + 1000, y: anchor.y };
    const dx = target.x - anchor.x;
    const dy = target.y - anchor.y;
    const mag = Math.hypot(dx, dy);
    const ux = mag > 1e-6 ? dx / mag : 1;
    const uy = mag > 1e-6 ? dy / mag : 0;

    if (s.activeTool === "rectangle") {
      const parts = raw.split(/\s*[xX*,]\s*/).filter(Boolean);
      const wMm = parseDimensionInput(parts[0], unit);
      const hMm =
        parts.length > 1 ? parseDimensionInput(parts[1], unit) : wMm;
      if (!wMm || !hMm || Math.abs(wMm) < 1 || Math.abs(hMm) < 1) {
        s.showToast("Invalid rectangle dimensions (e.g. 12ft x 10ft)", "error");
        return false;
      }
      const signX = dx < 0 ? -1 : 1;
      const signY = dy < 0 ? -1 : 1;
      const rectX = signX >= 0 ? anchor.x : anchor.x - Math.abs(wMm);
      const rectY = signY >= 0 ? anchor.y : anchor.y - Math.abs(hMm);
      s.addObject({
        id: generateId("rect"),
        type: "rectangle",
        name: "Rectangle",
        layerId: "layer_arch",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("rectangle"),
        metadata: {},
        x: rectX,
        y: rectY,
        width: Math.abs(wMm),
        height: Math.abs(hMm),
      });
      s.clearDraft();
      return true;
    }

    const lenMm = parseDimensionInput(raw, unit);
    if (lenMm === null || lenMm <= 0) {
      s.showToast("Invalid dimension input (e.g. 12ft, 12'6\", 3500mm)", "error");
      return false;
    }

    if (s.activeTool === "circle") {
      s.addObject({
        id: generateId("circ"),
        type: "circle",
        name: "Circle",
        layerId: "layer_arch",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("circle"),
        metadata: {},
        cx: anchor.x,
        cy: anchor.y,
        radius: lenMm,
      });
      s.clearDraft();
      return true;
    }

    const endPt: Point2D = {
      x: anchor.x + ux * lenMm,
      y: anchor.y + uy * lenMm,
    };

    if (s.activeTool === "line") {
      s.addObject({
        id: generateId("line"),
        type: "line",
        name: "Line",
        layerId: "layer_arch",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("line"),
        metadata: {},
        x1: anchor.x,
        y1: anchor.y,
        x2: endPt.x,
        y2: endPt.y,
      });
      s.clearDraft();
      return true;
    }

    if (s.activeTool === "wall") {
      const floor = s.floors.find((f) => f.id === s.activeFloorId);
      s.addObject({
        id: generateId("wall"),
        type: "wall",
        name: "Wall",
        layerId: "layer_walls",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("wall"),
        metadata: {},
        x1: anchor.x,
        y1: anchor.y,
        x2: endPt.x,
        y2: endPt.y,
        thickness: s.settings.defaultWallThicknessMm,
        height: floor?.heightMm ?? s.settings.defaultWallHeightMm,
        wallType: "exterior",
        material: "brick",
        alignment: "center",
      });
      s.clearDraft();
      return true;
    }

    if (s.activeTool === "beam") {
      const floor = s.floors.find((f) => f.id === s.activeFloorId);
      s.addObject({
        id: generateId("beam"),
        type: "beam",
        name: "Beam",
        layerId: "layer_beams",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("beam"),
        metadata: {},
        x1: anchor.x,
        y1: anchor.y,
        x2: endPt.x,
        y2: endPt.y,
        width: 250,
        depth: 350,
        elevationMm: (floor?.heightMm ?? 3000) - 350,
        material: "concrete",
      });
      s.clearDraft();
      return true;
    }

    if (s.activeTool === "dimension") {
      s.addObject({
        id: generateId("dim"),
        type: "dimension",
        name: "Dimension",
        layerId: "layer_dims",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("dimension"),
        metadata: {},
        x1: anchor.x,
        y1: anchor.y,
        x2: endPt.x,
        y2: endPt.y,
        offset: -300,
      });
      s.clearDraft();
      return true;
    }

    if (s.activeTool === "measure") {
      set({
        draft: {
          points: [],
          previewPoint: null,
          numericInput: "",
          measurementResult: { p1: anchor, p2: endPt, distanceMm: lenMm },
        },
      });
      return true;
    }

    if (
      s.activeTool === "polyline" ||
      s.activeTool === "room" ||
      s.activeTool === "slab" ||
      s.activeTool === "balcony" ||
      s.activeTool === "ceiling" ||
      s.activeTool === "roof" ||
      s.activeTool === "mep"
    ) {
      set((state) => ({
        draft: {
          ...state.draft,
          points: [...state.draft.points, endPt],
          numericInput: "",
        },
      }));
      return true;
    }

    return false;
  },

  finalizePolylineOrRoomDraft: () => {
    const s = get();
    const { points } = s.draft;
    const floor = s.floors.find((f) => f.id === s.activeFloorId);
    const floorH = floor?.heightMm ?? 3000;

    if (s.activeTool === "mep") {
      return s.finalizeMepRun();
    }

    if (s.activeTool === "polyline") {
      if (points.length < 2) {
        s.clearDraft();
        return false;
      }
      s.addObject({
        id: generateId("poly"),
        type: "polyline",
        name: "Polyline",
        layerId: "layer_arch",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("polyline"),
        metadata: {},
        points,
        closed: false,
      });
      s.clearDraft();
      return true;
    }

    if (points.length < 3) {
      s.showToast("Requires at least 3 corner points.", "error");
      return false;
    }

    if (s.activeTool === "room") {
      const roomCount =
        s.history.present.filter(
          (o) => o.type === "room" && o.floorId === s.activeFloorId
        ).length + 1;
      const label = `Room ${roomCount}`;
      s.addObject({
        id: generateId("room"),
        type: "room",
        name: label,
        label,
        roomType: "other",
        floorFinish: "wood",
        ceilingHeightMm: floorH,
        layerId: "layer_rooms",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("room"),
        metadata: {},
        points,
      });
      s.clearDraft();
      return true;
    }

    if (
      s.activeTool === "slab" ||
      s.activeTool === "balcony" ||
      s.activeTool === "ceiling"
    ) {
      const slabKind =
        s.activeTool === "balcony"
          ? "balcony"
          : s.activeTool === "ceiling"
          ? "ceiling"
          : "floor";
      s.addObject({
        id: generateId("slab"),
        type: "slab",
        name:
          slabKind === "balcony"
            ? "Balcony"
            : slabKind === "ceiling"
            ? "Ceiling"
            : "Floor Slab",
        layerId: "layer_floors",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("slab"),
        metadata: {},
        points,
        thickness: slabKind === "ceiling" ? 120 : 200,
        elevationMm: slabKind === "ceiling" ? floorH - 120 : 0,
        slabKind,
        hasRailing: slabKind === "balcony",
        railingHeightMm: 1050,
        material: slabKind === "balcony" ? "tile" : "concrete",
      });
      s.clearDraft();
      return true;
    }

    if (s.activeTool === "roof") {
      s.addObject({
        id: generateId("roof"),
        type: "roof",
        name: "Roof",
        layerId: "layer_roofs",
        floorId: s.activeFloorId,
        visible: true,
        locked: false,
        rotation: 0,
        style: getDefaultStyleForType("roof"),
        metadata: {},
        points,
        roofType: "gable",
        pitchDeg: 25,
        overhangMm: 450,
        thickness: 200,
        elevationMm: floorH,
        material: "shingle",
      });
      s.clearDraft();
      return true;
    }

    return false;
  },

  clearDraft: () => set({ draft: EMPTY_DRAFT }),

  setContextMenu: (contextMenu) => set({ contextMenu }),
  setActiveModal: (activeModal) => set({ activeModal, contextMenu: null }),

  showToast: (message, kind = "info") => set({ toast: { message, kind } }),
  clearToast: () => set({ toast: null }),

  setLeftSidebarTab: (leftSidebarTab) => set({ leftSidebarTab }),
  setActiveCatalogItem: (activeCatalogItemId) =>
    set({
      activeCatalogItemId,
      activeCustomModelId: null,
      activeTool: "furniture",
      draft: EMPTY_DRAFT,
    }),
  setActiveCustomModel: (modelId) =>
    set({
      activeCustomModelId: modelId,
      activeTool: "furniture",
      draft: EMPTY_DRAFT,
    }),
  setActiveLightKind: (activeLightKind) =>
    set({ activeLightKind, activeTool: "light", draft: EMPTY_DRAFT }),
  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  setWalkthroughMode: (walkthroughMode) =>
    set((state) => ({
      walkthroughMode,
      viewMode: walkthroughMode && state.viewMode === "2d" ? "3d" : state.viewMode,
    })),
  setWalkthroughEyeHeight: (meters) =>
    set({ walkthroughEyeHeightM: Math.max(1.1, Math.min(2.2, meters)) }),

  updateLightingSettings: (partial) =>
    set((state) => ({
      isDirty: true,
      settings: {
        ...state.settings,
        lighting: {
          ...state.settings.lighting,
          ...partial,
        },
      },
    })),

  setTimeOfDay: (tod) => {
    const preset: Partial<LightingEnvironmentSettings> =
      tod === "night"
        ? { timeOfDay: "night", sunElevationDeg: 5, sunIntensity: 0.15, ambientIntensity: 0.25 }
        : tod === "sunset"
        ? { timeOfDay: "sunset", sunElevationDeg: 18, sunAzimuthDeg: 255, sunIntensity: 0.95, ambientIntensity: 0.45 }
        : { timeOfDay: "day", sunElevationDeg: 52, sunAzimuthDeg: 42, sunIntensity: 1.25, ambientIntensity: 0.65 };
    get().updateLightingSettings(preset);
  },

  addCustomModel: (asset) => {
    set((state) => ({
      customModels: [...state.customModels, asset],
      activeCustomModelId: asset.id,
      activeTool: "furniture",
      isDirty: true,
    }));
    get().showToast(`Imported 3D model "${asset.name}"`, "success");
  },

  placeCatalogFurnitureAt: (catalogId, worldPt, options) => {
    const item = getCatalogItemById(catalogId);
    if (!item) return null;
    const s = get();
    const floorObjs = s.history.present.filter(
      (o) => o.floorId === s.activeFloorId && o.visible
    );
    const walls = floorObjs.filter((o): o is WallObject => o.type === "wall");

    let cx = worldPt.x;
    let cy = worldPt.y;
    let rotation = 0;

    if (options?.snapToWall !== false) {
      const snapped = snapFurnitureToNearestWall(
        worldPt,
        item.depthMm,
        walls,
        item.mountType === "wall" ? 700 : 380
      );
      if (snapped) {
        cx = snapped.cx;
        cy = snapped.cy;
        rotation = snapped.rotation;
      }
    }

    const elevMm =
      item.mountType === "wall" ? 1200 : item.mountType === "ceiling" ? 2600 : 0;

    const furn: FurnitureObject = {
      id: generateId("furn"),
      type: "furniture",
      name: item.name,
      catalogId: item.id,
      category: item.category,
      layerId: "layer_furniture",
      floorId: s.activeFloorId,
      visible: true,
      locked: false,
      rotation,
      style: {
        ...getDefaultStyleForType("furniture"),
        fill: item.defaultColor,
      },
      metadata: {},
      cx,
      cy,
      elevationMm: elevMm,
      width: item.widthMm,
      depth: item.depthMm,
      height: item.heightMm,
      mountType: item.mountType,
    };

    const collisions = detectObjectCollisions(furn, floorObjs);
    const room = findContainingRoom({ x: cx, y: cy }, s.history.present, s.activeFloorId);

    s.addObject(furn);
    s.setSelectedIds([furn.id]);

    if (collisions.length > 0) {
      s.showToast(
        `Placed ${item.name} (overlap warning with ${collisions[0].name})`,
        "info"
      );
    } else if (room) {
      s.showToast(`Placed ${item.name} inside ${room.label}`, "success");
    }
    return furn;
  },

  placeCustomModelAt: (modelId, worldPt) => {
    const s = get();
    const asset = s.customModels.find((m) => m.id === modelId);
    if (!asset) return null;
    const furn: FurnitureObject = {
      id: generateId("furn"),
      type: "furniture",
      name: asset.name,
      catalogId: "custom-model",
      category: "decor",
      layerId: "layer_furniture",
      floorId: s.activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("furniture"),
      metadata: {},
      cx: worldPt.x,
      cy: worldPt.y,
      elevationMm: 0,
      width: asset.defaultWidthMm,
      depth: asset.defaultDepthMm,
      height: asset.defaultHeightMm,
      mountType: "floor",
      customModelId: asset.id,
      customModelFormat: asset.format,
    };
    s.addObject(furn);
    s.setSelectedIds([furn.id]);
    s.showToast(`Placed custom 3D model "${asset.name}"`, "success");
    return furn;
  },

  placeLightAt: (kind, worldPt) => {
    const s = get();
    const floor = s.floors.find((f) => f.id === s.activeFloorId);
    const floorH = floor?.heightMm ?? 3000;
    const elevMm =
      kind === "lamp"
        ? 1500
        : kind === "outdoor"
        ? 1200
        : Math.max(2000, floorH - 180);
    const light: LightObject = {
      id: generateId("light"),
      type: "light",
      name:
        kind === "spot"
          ? "Spotlight"
          : kind === "lamp"
          ? "Accent Lamp"
          : kind === "outdoor"
          ? "Outdoor Light"
          : "Ceiling Light",
      lightKind: kind,
      layerId: "layer_lighting",
      floorId: s.activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("light"),
      metadata: {},
      cx: worldPt.x,
      cy: worldPt.y,
      elevationMm: elevMm,
      color: kind === "outdoor" ? "#fef08a" : "#fff4d2",
      intensity: 1.8,
      rangeMm: 7500,
      coneAngleDeg: 65,
      isOn: true,
      castShadow: false,
    };
    s.addObject(light);
    s.setSelectedIds([light.id]);
    return light;
  },

  applyMaterialToSelected: (materialSpec) => {
    const s = get();
    if (s.selectedIds.length === 0) return;
    const selSet = new Set(s.selectedIds);
    const next = s.history.present.map((obj) => {
      if (!selSet.has(obj.id)) return obj;
      return {
        ...obj,
        materialSpec: { ...materialSpec },
        style: {
          ...obj.style,
          fill: materialSpec.color,
        },
      };
    });
    set({
      history: pushHistory(s.history, next),
      isDirty: true,
    });
  },

  setAutoSaveEnabled: (autoSaveEnabled) => set({ autoSaveEnabled }),

  refreshSnapshots: async () => {
    try {
      const snaps = await listProjectSnapshots(get().projectId);
      set({ snapshots: snaps });
    } catch {
      // ignore if IndexedDB unavailable
    }
  },

  createSnapshot: async (label) => {
    const proj = get().getSerializableProject();
    try {
      await saveProjectSnapshot(proj, label);
      await get().refreshSnapshots();
      get().showToast("Saved version snapshot", "success");
    } catch {
      get().showToast("Could not save snapshot", "error");
    }
  },

  restoreSnapshot: async (snapshot) => {
    get().initFromProject(snapshot.project, false);
    get().showToast(`Restored snapshot "${snapshot.label}"`, "info");
  },

  removeSnapshot: async (snapshotId) => {
    await deleteProjectSnapshot(snapshotId);
    await get().refreshSnapshots();
  },

  acceptRecoveryDraft: () => {
    const offer = get().recoveryOffer;
    if (!offer) return;
    get().initFromProject(offer.project, false);
    set({ recoveryOffer: null });
    get().showToast("Recovered unsaved session draft", "success");
  },

  dismissRecoveryDraft: async () => {
    set({ recoveryOffer: null });
    try {
      await clearRecoveryDraft();
    } catch {
      // ignore
    }
  },

  writeRecoverySnapshot: async () => {
    try {
      await saveRecoveryDraft(get().getSerializableProject());
    } catch {
      // ignore
    }
  },

  setActiveMepKind: (activeMepKind) =>
    set({ activeMepKind, activeTool: "mep", draft: EMPTY_DRAFT }),

  placeMepFixtureAt: (kind, worldPt) => {
    const s = get();
    const spec = getMepCatalogItem(kind);
    const mep: MepObject = {
      id: generateId("mep"),
      type: "mep",
      name: spec.name,
      discipline: spec.discipline,
      mepKind: spec.kind,
      isLinear: false,
      cx: worldPt.x,
      cy: worldPt.y,
      points: [],
      elevationMm: spec.defaultElevationMm,
      diameterMm: spec.defaultDiameterMm,
      heightMm: spec.defaultHeightMm,
      layerId: spec.layerId,
      floorId: s.activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: {
        ...getDefaultStyleForType("mep"),
        stroke: spec.color,
        fill: spec.color,
      },
      metadata: {},
    };
    s.addObject(mep);
    s.setSelectedIds([mep.id]);
    return mep;
  },

  finalizeMepRun: () => {
    const s = get();
    const { points } = s.draft;
    if (points.length < 2) {
      s.clearDraft();
      return false;
    }
    const spec = getMepCatalogItem(s.activeMepKind);
    const mep: MepObject = {
      id: generateId("mep"),
      type: "mep",
      name: spec.name,
      discipline: spec.discipline,
      mepKind: spec.kind,
      isLinear: true,
      cx: points[0].x,
      cy: points[0].y,
      points,
      elevationMm: spec.defaultElevationMm,
      diameterMm: spec.defaultDiameterMm,
      heightMm: spec.defaultHeightMm,
      layerId: spec.layerId,
      floorId: s.activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: {
        ...getDefaultStyleForType("mep"),
        stroke: spec.color,
        fill: spec.color,
      },
      metadata: {},
    };
    s.addObject(mep);
    s.setSelectedIds([mep.id]);
    s.clearDraft();
    return true;
  },
}));
