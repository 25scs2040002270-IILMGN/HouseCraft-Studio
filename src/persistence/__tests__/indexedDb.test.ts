import { describe, expect, it } from "vitest";
import {
  deleteProjectFromDb,
  duplicateProjectInDb,
  exportProjectToJson,
  getProjectFromDb,
  listProjectsFromDb,
  parseAndValidateProjectJson,
  renameProjectInDb,
  saveProjectToDb,
} from "@/persistence/indexedDb";
import { createEmptyProject, getDefaultStyleForType } from "@/engine/defaults";

describe("IndexedDB Project Persistence & JSON Import/Export", () => {
  it("saves, reopens, renames, duplicates, lists, and deletes projects", async () => {
    const project = createEmptyProject("Test Cottage", "ft");
    project.objects.push({
      id: "w1",
      type: "wall",
      name: "Wall 1",
      layerId: "layer_walls",
      floorId: project.activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("wall"),
      metadata: {},
      x1: 0,
      y1: 0,
      x2: 3657.6,
      y2: 0,
      thickness: 152.4,
      height: 2800,
      wallType: "exterior",
      material: "brick",
      alignment: "center",
    });

    await saveProjectToDb(project);

    const loaded = await getProjectFromDb(project.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.name).toBe("Test Cottage");
    expect(loaded?.objects).toHaveLength(1);

    await renameProjectInDb(project.id, "Renamed Cottage");
    const renamed = await getProjectFromDb(project.id);
    expect(renamed?.name).toBe("Renamed Cottage");

    const copy = await duplicateProjectInDb(project.id);
    expect(copy).not.toBeNull();
    expect(copy?.id).not.toBe(project.id);
    expect(copy?.objects).toHaveLength(1);

    const list = await listProjectsFromDb();
    expect(list.length).toBeGreaterThanOrEqual(2);

    await deleteProjectFromDb(project.id);
    if (copy) await deleteProjectFromDb(copy.id);

    const afterDelete = await getProjectFromDb(project.id);
    expect(afterDelete).toBeNull();
  });

  it("exports valid JSON and re-imports with validation", () => {
    const project = createEmptyProject("Export House", "m");
    const json = exportProjectToJson(project);
    const imported = parseAndValidateProjectJson(json);

    expect(imported.name).toBe("Export House");
    expect(imported.settings.unit).toBe("m");
    expect(imported.id).not.toBe(project.id);
    expect(() => parseAndValidateProjectJson("{bad json")).toThrow();
  });
});
