import { describe, expect, it } from "vitest";
import {
  distance,
  getObjectArea,
  getObjectBoundingBox,
  hitTestObject,
  isObjectInMarquee,
  polygonArea,
  resizeObjectByHandle,
  rotateObject,
  segmentIntersection,
  translateObject,
} from "@/engine/geometry";
import { getDefaultStyleForType } from "@/engine/defaults";
import type { CircleObject, LineObject, RectangleObject, RoomObject } from "@/types/cad";

describe("Geometry Engine & Object Transforms", () => {
  const rect: RectangleObject = {
    id: "r1",
    type: "rectangle",
    name: "Rect",
    layerId: "layer_arch",
    floorId: "floor_ground",
    visible: true,
    locked: false,
    rotation: 0,
    style: getDefaultStyleForType("rectangle"),
    metadata: {},
    x: 0,
    y: 0,
    width: 3048,
    height: 1524,
  };

  it("computes distance, intersection, and polygon area accurately", () => {
    expect(distance({ x: 0, y: 0 }, { x: 300, y: 400 })).toBeCloseTo(500, 5);

    const inter = segmentIntersection(
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
      { x: 100, y: 0 }
    );
    expect(inter).toEqual({ x: 50, y: 50 });

    const room: RoomObject = {
      id: "rm1",
      type: "room",
      name: "Room",
      label: "Kitchen",
      roomType: "kitchen",
      floorFinish: "tile",
      ceilingHeightMm: 3000,
      layerId: "layer_rooms",
      floorId: "floor_ground",
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("room"),
      metadata: {},
      points: [
        { x: 0, y: 0 },
        { x: 4000, y: 0 },
        { x: 4000, y: 3000 },
        { x: 0, y: 3000 },
      ],
    };
    expect(polygonArea(room.points)).toBeCloseTo(12_000_000, 5);
    expect(getObjectArea(room)).toBeCloseTo(12_000_000, 5);
  });

  it("performs hit-testing and marquee selection (window vs crossing)", () => {
    const line: LineObject = {
      id: "l1",
      type: "line",
      name: "Line",
      layerId: "layer_arch",
      floorId: "floor_ground",
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("line"),
      metadata: {},
      x1: 0,
      y1: 0,
      x2: 1000,
      y2: 0,
    };

    expect(hitTestObject(line, { x: 500, y: 5 }, 10)).toBe(true);
    expect(hitTestObject(line, { x: 500, y: 50 }, 10)).toBe(false);

    const partialMarquee = {
      minX: 500,
      minY: -100,
      maxX: 1500,
      maxY: 100,
      width: 1000,
      height: 200,
      cx: 1000,
      cy: 0,
    };
    expect(isObjectInMarquee(line, partialMarquee, true)).toBe(true); // crossing
    expect(isObjectInMarquee(line, partialMarquee, false)).toBe(false); // window
  });

  it("translates, resizes, and rotates objects accurately", () => {
    const moved = translateObject(rect, 500, 250);
    expect(moved.x).toBe(500);
    expect(moved.y).toBe(250);

    const resized = resizeObjectByHandle(rect, "se", { x: 4000, y: 2000 });
    expect(resized.width).toBe(4000);
    expect(resized.height).toBe(2000);

    const rotated = rotateObject(rect, 90);
    expect(rotated.rotation).toBe(90);
    const bb = getObjectBoundingBox(rotated);
    expect(bb.width).toBeCloseTo(1524, 3);
    expect(bb.height).toBeCloseTo(3048, 3);

    const circle: CircleObject = {
      id: "c1",
      type: "circle",
      name: "Circle",
      layerId: "layer_arch",
      floorId: "floor_ground",
      visible: true,
      locked: false,
      rotation: 0,
      style: getDefaultStyleForType("circle"),
      metadata: {},
      cx: 100,
      cy: 100,
      radius: 500,
    };
    const resizedCircle = resizeObjectByHandle(circle, "e", { x: 900, y: 100 });
    expect(resizedCircle.radius).toBeCloseTo(800, 5);
  });
});
