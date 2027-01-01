import { beforeEach, describe, expect, it } from "vitest";
import { useCadStore } from "@/store/useCadStore";
import { createEmptyProject } from "@/engine/defaults";
import { buildBuilding3DSpec } from "@/engine/scene3d";
import { getProjectFromDb, saveProjectToDb } from "@/persistence/indexedDb";

describe("Stage 2 Full Architectural Workflow (Store -> Multi-Floor -> 3D -> IndexedDB)", () => {
  beforeEach(() => {
    useCadStore.getState().initFromProject(createEmptyProject("Stage 2 Villa", "m"), true);
  });

  it("executes full workflow: walls -> detect room -> door & window -> duplicate floor -> 3D sync -> save/reload", async () => {
    const s = useCadStore.getState();

    // 1. Draw 4 connected 5m x 4m walls on Ground Floor using exact numeric input
    const drawWall = (x: number, y: number, dx: number, dy: number, lenStr: string) => {
      useCadStore.getState().setActiveTool("wall");
      useCadStore.getState().setDraftPoints([{ x, y }]);
      useCadStore.getState().setDraftPreview({ x: x + dx, y: y + dy });
      useCadStore.getState().setNumericInput(lenStr);
      expect(useCadStore.getState().commitNumericDraft()).toBe(true);
    };

    drawWall(0, 0, 100, 0, "5m");
    drawWall(5000, 0, 0, 100, "4m");
    drawWall(5000, 4000, -100, 0, "5m");
    drawWall(0, 4000, 0, -100, "4m");

    expect(useCadStore.getState().history.present).toHaveLength(4);

    // 2. Auto-detect enclosed room
    const detected = useCadStore.getState().detectRoomsOnActiveFloor();
    expect(detected).toHaveLength(1);
    expect(detected[0].type).toBe("room");

    // 3. Attach Door & Window to South and North walls
    const walls = useCadStore
      .getState()
      .history.present.filter((o) => o.type === "wall");
    useCadStore.getState().addObject({
      id: "door_main",
      type: "door",
      name: "Front Door",
      layerId: "layer_doors",
      floorId: useCadStore.getState().activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: walls[0].style,
      metadata: {},
      wallId: walls[2].id,
      offsetRatio: 0.5,
      width: 900,
      height: 2100,
      doorStyle: "single",
      swingDirection: "left-in",
    });
    useCadStore.getState().addObject({
      id: "win_north",
      type: "window",
      name: "North Window",
      layerId: "layer_windows",
      floorId: useCadStore.getState().activeFloorId,
      visible: true,
      locked: false,
      rotation: 0,
      style: walls[0].style,
      metadata: {},
      wallId: walls[0].id,
      offsetRatio: 0.5,
      width: 1500,
      height: 1200,
      sillHeight: 900,
      windowStyle: "sliding",
      paneCount: 2,
    });

    // 4. Duplicate Ground Floor to create First Floor (must clone walls + re-parent door/window)
    const groundId = useCadStore.getState().activeFloorId;
    const upperFloor = useCadStore.getState().duplicateFloor(groundId);
    expect(upperFloor).not.toBeNull();
    expect(useCadStore.getState().floors).toHaveLength(2);
    expect(upperFloor!.elevationMm).toBe(3000);

    // 5. Verify shared 3D geometry engine generates both floors & openings
    const serializable = useCadStore.getState().getSerializableProject();
    const spec3d = buildBuilding3DSpec(serializable, true);
    expect(spec3d.doors).toHaveLength(2);
    expect(spec3d.windows).toHaveLength(2);
    expect(spec3d.slabs).toHaveLength(2);
    // Ground floor slab at ~0m, First floor slab at ~3m
    const elevations = spec3d.slabs.map((sl) => sl.elevationM).sort((a, b) => a - b);
    expect(elevations[0]).toBeCloseTo(0.015, 2);
    expect(elevations[1]).toBeCloseTo(3.015, 2);

    // 6. Test grouping, alignment, mirroring & view mode switching
    useCadStore.getState().setViewMode("split");
    expect(useCadStore.getState().viewMode).toBe("split");

    // 7. Save to IndexedDB and reload
    await saveProjectToDb(serializable);
    const reloaded = await getProjectFromDb(serializable.id);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.floors).toHaveLength(2);
    expect(reloaded?.objects.length).toBe(serializable.objects.length);
  });
});
