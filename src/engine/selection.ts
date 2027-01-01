import type { BoundingBox, CadObject, Point2D } from "@/types/cad";
import {
  getObjectBoundingBox,
  hitTestObject,
  isObjectInMarquee,
  mergeBoundingBoxes,
  translateObject,
} from "@/engine/geometry";

export function selectObjectAtPoint(
  objects: CadObject[],
  point: Point2D,
  toleranceMm: number,
  allObjects?: CadObject[]
): CadObject | null {
  const context = allObjects ?? objects;
  // Prioritize wall-hosted openings (doors/windows) over walls when clicked directly
  for (let i = objects.length - 1; i >= 0; i--) {
    const obj = objects[i];
    if (
      (obj.type === "door" || obj.type === "window") &&
      hitTestObject(obj, point, toleranceMm, context)
    ) {
      return obj;
    }
  }
  for (let i = objects.length - 1; i >= 0; i--) {
    const obj = objects[i];
    if (hitTestObject(obj, point, toleranceMm, context)) {
      return obj;
    }
  }
  return null;
}

export function selectObjectsInMarquee(
  objects: CadObject[],
  marquee: BoundingBox,
  crossingMode = true,
  allObjects?: CadObject[]
): string[] {
  const context = allObjects ?? objects;
  return objects
    .filter(
      (obj) =>
        obj.visible && isObjectInMarquee(obj, marquee, crossingMode, context)
    )
    .map((obj) => obj.id);
}

export function getSelectionBoundingBox(
  objects: CadObject[],
  selectedIds: string[]
): BoundingBox | null {
  const idSet = new Set(selectedIds);
  const boxes = objects
    .filter((o) => idSet.has(o.id))
    .map((o) => getObjectBoundingBox(o, objects));
  return mergeBoundingBoxes(boxes);
}

export function cloneObjectsWithOffset(
  objects: CadObject[],
  offsetX: number,
  offsetY: number,
  generateId: () => string
): CadObject[] {
  return objects.map((obj) => {
    const cloned = structuredClone(obj);
    const shifted = translateObject(cloned, offsetX, offsetY);
    shifted.id = generateId();
    shifted.name = `${obj.name} Copy`;
    return shifted;
  });
}
