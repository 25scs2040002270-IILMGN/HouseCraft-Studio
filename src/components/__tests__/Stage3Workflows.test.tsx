import { beforeEach, describe, expect, it } from "vitest";
import { useCadStore } from "@/store/useCadStore";
import { createEmptyProject } from "@/engine/defaults";
import { createMaterialSpecById } from "@/engine/materials";
import { buildBuilding3DSpec } from "@/engine/scene3d";
import { exportFloorToDxf } from "@/export/dxfExporter";
import { exportProjectToGltf } from "@/export/gltfExporter";
import { getProjectFromDb, saveProjectToDb } from "@/persistence/indexedDb";

describe("Stage 3 End-to-End QA Workflow (16-Step Verification)", () => {
  beforeEach(() => {
    useCadStore.getState().initFromProject(createEmptyProject("Stage 3 Dream Home", "m"), true);
  });

  it("completes full design workflow from 2D walls to furniture, lighting, walkthrough, save & export", async () => {
    // 1-3. Create house walls in 2D and detect room
    const drawWall = (x: number, y: number, dx: number, dy: number, len: string) => {
      useCadStore.getState().setActiveTool("wall");
      useCadStore.getState().setDraftPoints([{ x, y }]);
      useCadStore.getState().setDraftPreview({ x: x + dx, y: y + dy });
      useCadStore.getState().setNumericInput(len);
      expect(useCadStore.getState().commitNumericDraft()).toBe(true);
    };
    drawWall(0, 0, 100, 0, "6m");
    drawWall(6000, 0, 0, 100, "5m");
    drawWall(6000, 5000, -100, 0, "6m");
    drawWall(0, 5000, 0, -100, "5m");
    const rooms = useCadStore.getState().detectRoomsOnActiveFloor();
    expect(rooms).toHaveLength(1);

    // 4. Insert door & window
    const walls = useCadStore.getState().history.present.filter((o) => o.type === "wall");
    useCadStore.getState().addObject({
      id: "d_entry",
      type: "door",
      name: "Entry Door",
      layerId: "layer_doors",
      floorId: useCadStore.getState().activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: walls[0].style,
      metadata: {},
      wallId: walls[2].id,
      offsetRatio: 0.5,
      width: 950,
      height: 2100,
      doorStyle: "single",
      swingDirection: "left-in",
    });
    useCadStore.getState().addObject({
      id: "w_north",
      type: "window",
      name: "Picture Window",
      layerId: "layer_windows",
      floorId: useCadStore.getState().activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: walls[0].style,
      metadata: {},
      wallId: walls[0].id,
      offsetRatio: 0.5,
      width: 1800,
      height: 1200,
      sillHeight: 900,
      windowStyle: "casement",
      paneCount: 2,
    });

    // 5. Create multiple floors
    useCadStore.getState().addFloor("upper", "First Floor", 3000);
    expect(useCadStore.getState().floors).toHaveLength(2);
    useCadStore.getState().switchFloor(useCadStore.getState().floors[0].id);

    // 6-8. Select & modify wall thickness/material and verify 2D & 3D synchronization
    useCadStore.getState().setSelectedIds([walls[0].id]);
    const brickMat = createMaterialSpecById("brick-red")!;
    useCadStore.getState().applyMaterialToSelected(brickMat);
    useCadStore.getState().updateObject(walls[0].id, (prev) =>
      prev.type === "wall" ? { ...prev, thickness: 250 } : prev
    );
    const updatedWall = useCadStore
      .getState()
      .history.present.find((o) => o.id === walls[0].id);
    expect(updatedWall?.type === "wall" && updatedWall.thickness).toBe(250);
    expect(updatedWall?.materialSpec?.presetId).toBe("brick-red");

    // 9-11. Place furniture, resize/move it, apply material
    const sofa = useCadStore
      .getState()
      .placeCatalogFurnitureAt("living-sofa-3", { x: 2500, y: 2000 }, { snapToWall: false });
    expect(sofa).not.toBeNull();
    useCadStore.getState().updateObject(sofa!.id, (prev) =>
      prev.type === "furniture" ? { ...prev, width: 2400, cx: 2800 } : prev
    );
    useCadStore.getState().setSelectedIds([sofa!.id]);
    useCadStore.getState().applyMaterialToSelected(createMaterialSpecById("wood-walnut")!);

    // 12. Add lighting & set night mode
    const light = useCadStore.getState().placeLightAt("ceiling", { x: 3000, y: 2500 });
    expect(light.type).toBe("light");
    useCadStore.getState().setTimeOfDay("night");
    expect(useCadStore.getState().settings.lighting.timeOfDay).toBe("night");

    // 13. Enter & exit walkthrough mode
    useCadStore.getState().setWalkthroughMode(true);
    expect(useCadStore.getState().walkthroughMode).toBe(true);
    useCadStore.getState().setWalkthroughMode(false);
    expect(useCadStore.getState().walkthroughMode).toBe(false);

    // 14-15. Save project, reopen from IndexedDB
    const projToSave = useCadStore.getState().getSerializableProject();
    await saveProjectToDb(projToSave);
    const reopened = await getProjectFromDb(projToSave.id);
    expect(reopened).not.toBeNull();
    expect(reopened?.settings.lighting.timeOfDay).toBe("night");
    expect(reopened?.objects.some((o) => o.type === "furniture")).toBe(true);

    // 16. Export floor plan & 3D model
    const dxf = exportFloorToDxf(reopened!);
    expect(dxf).toContain("WALLS");
    const spec3d = buildBuilding3DSpec(reopened!, true);
    expect(spec3d.furniture).toHaveLength(1);
    expect(spec3d.lights).toHaveLength(1);
    const gltf = await exportProjectToGltf(reopened!, false);
    expect(String(gltf)).toContain("HouseCraftStudio_Building");
  });
});
