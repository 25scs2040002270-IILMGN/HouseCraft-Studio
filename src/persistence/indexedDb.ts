import type { CadObject, CadProject, FloorLevel, Layer, ProjectSnapshot } from "@/types/cad";
import {
  SCHEMA_VERSION,
  createDefaultFloors,
  createDefaultLayers,
  createDefaultLightingSettings,
  createDefaultSettings,
  getDefaultLayerIdForType,
  generateId,
} from "@/engine/defaults";

const DB_NAME = "housecraft-studio-db";
const DB_VERSION = 2;
const STORE_PROJECTS = "projects";
const STORE_SNAPSHOTS = "snapshots";
const STORE_RECOVERY = "recovery";

export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  objectCount: number;
  floorCount: number;
  unit: CadProject["settings"]["unit"];
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const snapStore = db.createObjectStore(STORE_SNAPSHOTS, {
          keyPath: "id",
        });
        snapStore.createIndex("projectId", "projectId", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_RECOVERY)) {
        db.createObjectStore(STORE_RECOVERY, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open IndexedDB."));
  });
}

function txRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB transaction failed."));
  });
}

/**
 * Migrates Stage 1 & Stage 2 projects seamlessly to Stage 3 schema.
 */
export function normalizeProjectSchema(raw: CadProject): CadProject {
  const defaultFloors = createDefaultFloors();
  const floors: FloorLevel[] =
    Array.isArray(raw.floors) && raw.floors.length > 0
      ? raw.floors
      : defaultFloors;
  const activeFloorId =
    raw.activeFloorId && floors.some((f) => f.id === raw.activeFloorId)
      ? raw.activeFloorId
      : floors[0].id;

  const defaultLayers = createDefaultLayers();
  const existingLayers: Layer[] = Array.isArray(raw.layers) ? raw.layers : [];
  const mergedLayers = [...existingLayers];
  for (const dl of defaultLayers) {
    if (!mergedLayers.some((l) => l.id === dl.id)) {
      mergedLayers.push(dl);
    }
  }

  const objects: CadObject[] = (raw.objects ?? []).map((obj) => {
    const floorId = obj.floorId || activeFloorId;
    const layerId = obj.layerId || getDefaultLayerIdForType(obj.type);
    if (obj.type === "wall") {
      return {
        ...obj,
        floorId,
        layerId: layerId === "layer_arch" ? "layer_walls" : layerId,
        material: obj.material ?? "brick",
        alignment: obj.alignment ?? "center",
      };
    }
    if (obj.type === "room") {
      return {
        ...obj,
        floorId,
        layerId,
        roomType: obj.roomType ?? "other",
        floorFinish: obj.floorFinish ?? "wood",
        ceilingHeightMm: obj.ceilingHeightMm ?? 3000,
      };
    }
    return {
      ...obj,
      floorId,
      layerId,
    };
  });

  const defaultLighting = createDefaultLightingSettings();
  const settings = {
    ...raw.settings,
    lighting: {
      ...defaultLighting,
      ...(raw.settings?.lighting ?? {}),
    },
  };

  return {
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    settings,
    layers: mergedLayers,
    floors,
    activeFloorId,
    objects,
    customModels: Array.isArray(raw.customModels) ? raw.customModels : [],
  };
}

export async function saveProjectToDb(project: CadProject): Promise<CadProject> {
  const db = await openDatabase();
  const updated: CadProject = {
    ...normalizeProjectSchema(project),
    schemaVersion: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  const tx = db.transaction(STORE_PROJECTS, "readwrite");
  const store = tx.objectStore(STORE_PROJECTS);
  await txRequest(store.put(updated));
  db.close();
  return updated;
}

export async function getProjectFromDb(id: string): Promise<CadProject | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, "readonly");
  const store = tx.objectStore(STORE_PROJECTS);
  const result = await txRequest<CadProject | undefined>(store.get(id));
  db.close();
  return result ? normalizeProjectSchema(result) : null;
}

export async function listProjectsFromDb(): Promise<ProjectSummary[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, "readonly");
  const store = tx.objectStore(STORE_PROJECTS);
  const projects = await txRequest<CadProject[]>(store.getAll());
  db.close();
  return projects
    .map((p) => ({
      id: p.id,
      name: p.name,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      objectCount: p.objects?.length ?? 0,
      floorCount: p.floors?.length ?? 1,
      unit: p.settings?.unit ?? "ft",
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function renameProjectInDb(
  id: string,
  newName: string
): Promise<CadProject | null> {
  const project = await getProjectFromDb(id);
  if (!project) return null;
  return saveProjectToDb({
    ...project,
    name: newName.trim() || project.name,
  });
}

export async function duplicateProjectInDb(
  id: string,
  newName?: string
): Promise<CadProject | null> {
  const project = await getProjectFromDb(id);
  if (!project) return null;
  const now = new Date().toISOString();
  const copy: CadProject = {
    ...structuredClone(project),
    id: generateId("proj"),
    name: newName?.trim() || `${project.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
  return saveProjectToDb(copy);
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_PROJECTS, "readwrite");
  const store = tx.objectStore(STORE_PROJECTS);
  await txRequest(store.delete(id));
  db.close();
}

// --- Version History Snapshots ---

export async function saveProjectSnapshot(
  project: CadProject,
  label?: string
): Promise<ProjectSnapshot> {
  const db = await openDatabase();
  const snapshot: ProjectSnapshot = {
    id: generateId("snap"),
    projectId: project.id,
    label: label?.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
    createdAt: new Date().toISOString(),
    project: normalizeProjectSchema(structuredClone(project)),
  };
  const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
  await txRequest(tx.objectStore(STORE_SNAPSHOTS).put(snapshot));
  db.close();
  return snapshot;
}

export async function listProjectSnapshots(
  projectId: string
): Promise<ProjectSnapshot[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_SNAPSHOTS, "readonly");
  const all = await txRequest<ProjectSnapshot[]>(
    tx.objectStore(STORE_SNAPSHOTS).getAll()
  );
  db.close();
  return all
    .filter((s) => s.projectId === projectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteProjectSnapshot(snapshotId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
  await txRequest(tx.objectStore(STORE_SNAPSHOTS).delete(snapshotId));
  db.close();
}

// --- Crash / Browser Closure Recovery ---

export async function saveRecoveryDraft(project: CadProject): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_RECOVERY, "readwrite");
  await txRequest(
    tx.objectStore(STORE_RECOVERY).put({
      key: "active_draft",
      savedAt: new Date().toISOString(),
      project: normalizeProjectSchema(project),
    })
  );
  db.close();
}

export async function getRecoveryDraft(): Promise<{
  savedAt: string;
  project: CadProject;
} | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_RECOVERY, "readonly");
  const rec = await txRequest<
    { key: string; savedAt: string; project: CadProject } | undefined
  >(tx.objectStore(STORE_RECOVERY).get("active_draft"));
  db.close();
  if (!rec) return null;
  return {
    savedAt: rec.savedAt,
    project: normalizeProjectSchema(rec.project),
  };
}

export async function clearRecoveryDraft(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_RECOVERY, "readwrite");
  await txRequest(tx.objectStore(STORE_RECOVERY).delete("active_draft"));
  db.close();
}

export function exportProjectToJson(project: CadProject): string {
  return JSON.stringify(
    {
      application: "HouseCraft Studio",
      exportedAt: new Date().toISOString(),
      project: normalizeProjectSchema(project),
    },
    null,
    2
  );
}

export function parseAndValidateProjectJson(rawJson: string): CadProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid JSON file.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("JSON root must be an object.");
  }

  const candidate =
    "project" in parsed && parsed.project && typeof parsed.project === "object"
      ? (parsed.project as Record<string, unknown>)
      : (parsed as Record<string, unknown>);

  if (typeof candidate.name !== "string" || !Array.isArray(candidate.objects)) {
    throw new Error(
      "Missing required project fields (`name` and `objects` array)."
    );
  }

  const now = new Date().toISOString();
  const unit =
    candidate.settings &&
    typeof candidate.settings === "object" &&
    "unit" in candidate.settings &&
    typeof (candidate.settings as Record<string, unknown>).unit === "string"
      ? ((candidate.settings as Record<string, unknown>)
          .unit as CadProject["settings"]["unit"])
      : "ft";

  const defaults = createDefaultSettings(unit);
  const incomingSettings =
    candidate.settings && typeof candidate.settings === "object"
      ? (candidate.settings as Partial<CadProject["settings"]>)
      : {};

  const base: CadProject = {
    id: generateId("proj"),
    name: candidate.name.trim() || "Imported Project",
    schemaVersion: SCHEMA_VERSION,
    createdAt:
      typeof candidate.createdAt === "string" ? candidate.createdAt : now,
    updatedAt: now,
    settings: {
      ...defaults,
      ...incomingSettings,
      snap: {
        ...defaults.snap,
        ...(incomingSettings.snap ?? {}),
      },
      lighting: {
        ...defaults.lighting,
        ...(incomingSettings.lighting ?? {}),
      },
    },
    layers:
      Array.isArray(candidate.layers) && candidate.layers.length > 0
        ? (candidate.layers as CadProject["layers"])
        : createDefaultLayers(),
    floors:
      Array.isArray(candidate.floors) && candidate.floors.length > 0
        ? (candidate.floors as CadProject["floors"])
        : createDefaultFloors(),
    activeFloorId:
      typeof candidate.activeFloorId === "string"
        ? candidate.activeFloorId
        : "floor_ground",
    objects: candidate.objects as CadProject["objects"],
    customModels: Array.isArray(candidate.customModels)
      ? (candidate.customModels as CadProject["customModels"])
      : [],
    viewport:
      candidate.viewport && typeof candidate.viewport === "object"
        ? {
            centerX:
              typeof (candidate.viewport as Record<string, unknown>).centerX ===
              "number"
                ? ((candidate.viewport as Record<string, unknown>)
                    .centerX as number)
                : 0,
            centerY:
              typeof (candidate.viewport as Record<string, unknown>).centerY ===
              "number"
                ? ((candidate.viewport as Record<string, unknown>)
                    .centerY as number)
                : 0,
            zoom:
              typeof (candidate.viewport as Record<string, unknown>).zoom ===
              "number"
                ? ((candidate.viewport as Record<string, unknown>)
                    .zoom as number)
                : 0.08,
          }
        : { centerX: 0, centerY: 0, zoom: 0.08 },
  };

  return normalizeProjectSchema(base);
}
