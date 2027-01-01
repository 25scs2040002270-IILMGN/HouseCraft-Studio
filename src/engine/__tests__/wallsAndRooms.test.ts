import { describe, expect, it } from "vitest";
import { getDefaultStyleForType, generateId } from "@/engine/defaults";
import { polygonArea } from "@/engine/geometry";
import { detectRoomsFromWalls } from "@/engine/roomDetection";
import {
  computeJoinedWallPolygons,
  createOffsetWall,
  extendWallToTargets,
  getWallPolygon,
  joinTwoWalls,
  splitWallAtPoint,
  trimWallAtIntersection,
} from "@/engine/walls";
import type { DoorObject, WallObject } from "@/types/cad";

function makeWall(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness = 200
): WallObject {
  return {
    id,
    type: "wall",
    name: id,
    layerId: "layer_walls",
    floorId: "floor_ground",
    visible: true,
    locked: false,
    rotation: 0,
    style: getDefaultStyleForType("wall"),
    metadata: {},
    x1,
    y1,
    x2,
    y2,
    thickness,
    height: 3000,
    wallType: "exterior",
    material: "brick",
    alignment: "center",
  };
}

describe("Advanced Wall System & Automatic Room Detection", () => {
  it("supports wall alignments, mitered corners, join, extend, trim, split, and offset", () => {
    const leftWall = { ...makeWall("wl", 0, 0, 4000, 0, 200), alignment: "left" as const };
    const leftPoly = getWallPolygon(leftWall);
    expect(leftPoly[0].y).toBeCloseTo(200, 4);
    expect(leftPoly[3].y).toBeCloseTo(0, 4);

    // Mitered corner join (inner corner at 3900,100; outer corner at 4100,-100)
    const wA = makeWall("wA", 0, 0, 4000, 0, 200);
    const wB = makeWall("wB", 4000, 0, 4000, 3000, 200);
    const joinedPolys = computeJoinedWallPolygons([wA, wB]);
    expect(joinedPolys.get("wA")?.[1]).toEqual({ x: 3900, y: 100 });
    expect(joinedPolys.get("wA")?.[2]).toEqual({ x: 4100, y: -100 });

    // Join 2 disconnected perpendicular walls
    const j1 = makeWall("j1", 0, 0, 3000, 0);
    const j2 = makeWall("j2", 4000, 1000, 4000, 3000);
    const joined = joinTwoWalls(j1, j2);
    expect(joined).not.toBeNull();
    expect(joined![0].x2).toBeCloseTo(4000, 4);
    expect(joined![1].y1).toBeCloseTo(0, 4);

    // Extend wall to target
    const shortWall = makeWall("sw", 0, 1500, 2000, 1500);
    const targetWall = makeWall("tw", 4000, 0, 4000, 3000);
    const extended = extendWallToTargets(shortWall, [targetWall], { x: 1900, y: 1500 });
    expect(extended?.x2).toBeCloseTo(4000, 4);

    // Trim overhanging wall
    const overhang = makeWall("ov", 0, 1500, 5000, 1500);
    const trimmed = trimWallAtIntersection(overhang, [targetWall], { x: 4800, y: 1500 });
    expect(trimmed?.x2).toBeCloseTo(4000, 4);

    // Split wall and re-parent attached door
    const host = makeWall("hw", 0, 0, 6000, 0);
    const door: DoorObject = {
      id: "d1",
      type: "door",
      name: "Door",
      layerId: "layer_doors",
      floorId: "floor_ground",
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("door"),
      metadata: {},
      wallId: host.id,
      offsetRatio: 0.75,
      width: 900,
      height: 2100,
      doorStyle: "single",
      swingDirection: "left-in",
    };
    const split = splitWallAtPoint(host, { x: 3000, y: 0 }, [host, door], generateId);
    expect(split).not.toBeNull();
    expect(split!.wall1.x2).toBeCloseTo(3000, 4);
    expect(split!.wall2.x1).toBeCloseTo(3000, 4);
    expect(split!.updatedOpenings[0].wallId).toBe(split!.wall2.id);
    expect(split!.updatedOpenings[0].offsetRatio).toBeCloseTo(0.5, 3);

    // Offset wall
    const offset = createOffsetWall(host, 1200, { x: 3000, y: 500 }, generateId);
    expect(offset.y1).toBeCloseTo(1200, 4);
    expect(offset.y2).toBeCloseTo(1200, 4);
  });

  it("automatically detects multiple enclosed rooms from connected and intersecting walls", () => {
    // Two adjacent rooms: 4m x 3m and 3m x 3m sharing a central partition wall at x=4000
    const walls: WallObject[] = [
      makeWall("n", 0, 0, 7000, 0),
      makeWall("e", 7000, 0, 7000, 3000),
      makeWall("s", 7000, 3000, 0, 3000),
      makeWall("w", 0, 3000, 0, 0),
      makeWall("mid", 4000, 0, 4000, 3000),
    ];

    const rooms = detectRoomsFromWalls(walls, [], "floor_ground", generateId);
    expect(rooms).toHaveLength(2);
    const areas = rooms.map((r) => polygonArea(r.points)).sort((a, b) => a - b);
    expect(areas[0]).toBeCloseTo(9_000_000, -2); // 3m x 3m
    expect(areas[1]).toBeCloseTo(12_000_000, -2); // 4m x 3m
  });
});
