import type {
  CadObject,
  DoorObject,
  Point2D,
  WallObject,
  WindowObject,
} from "@/types/cad";
import { distance, pointToSegmentDistance, segmentIntersection } from "@/engine/geometry";

export type WallOpeningObject = DoorObject | WindowObject;

export function getWallAlignmentOffsets(wall: WallObject): {
  left: number;
  right: number;
} {
  const t = wall.thickness;
  switch (wall.alignment) {
    case "left":
      return { left: t, right: 0 };
    case "right":
      return { left: 0, right: -t };
    case "center":
    default:
      return { left: t / 2, right: -t / 2 };
  }
}

export function getWallBasis(wall: WallObject): {
  length: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
} {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const length = Math.hypot(dx, dy);
  const safeLen = length > 1e-6 ? length : 1;
  const tx = dx / safeLen;
  const ty = dy / safeLen;
  // Left-hand normal
  const nx = -ty;
  const ny = tx;
  return { length, tx, ty, nx, ny };
}

export function getWallPolygon(wall: WallObject): [Point2D, Point2D, Point2D, Point2D] {
  const { nx, ny } = getWallBasis(wall);
  const { left, right } = getWallAlignmentOffsets(wall);
  return [
    { x: wall.x1 + nx * left, y: wall.y1 + ny * left },
    { x: wall.x2 + nx * left, y: wall.y2 + ny * left },
    { x: wall.x2 + nx * right, y: wall.y2 + ny * right },
    { x: wall.x1 + nx * right, y: wall.y1 + ny * right },
  ];
}

function lineLineIntersectionInfinite(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): Point2D | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const dx = b1.x - a1.x;
  const dy = b1.y - a1.y;
  const t = (dx * dby - dy * dbx) / denom;
  return { x: a1.x + t * dax, y: a1.y + t * day };
}

/**
 * Computes miter-trimmed 4-corner polygons for connected walls so corners
 * meet cleanly in 2D architectural plan view.
 */
export function computeJoinedWallPolygons(
  walls: WallObject[],
  toleranceMm = 15
): Map<string, [Point2D, Point2D, Point2D, Point2D]> {
  const result = new Map<string, [Point2D, Point2D, Point2D, Point2D]>();

  // Base polygons
  const bases = walls.map((w) => ({
    wall: w,
    poly: getWallPolygon(w),
    basis: getWallBasis(w),
  }));

  for (let i = 0; i < bases.length; i++) {
    const a = bases[i];
    const poly: [Point2D, Point2D, Point2D, Point2D] = [
      { ...a.poly[0] },
      { ...a.poly[1] },
      { ...a.poly[2] },
      { ...a.poly[3] },
    ];
    const pStart = { x: a.wall.x1, y: a.wall.y1 };
    const pEnd = { x: a.wall.x2, y: a.wall.y2 };

    for (let j = 0; j < bases.length; j++) {
      if (i === j) continue;
      const b = bases[j];
      const qStart = { x: b.wall.x1, y: b.wall.y1 };
      const qEnd = { x: b.wall.x2, y: b.wall.y2 };

      // Check which endpoint of wall A touches an endpoint of wall B
      const miterEnd = (
        endPoint: Point2D,
        isEndOfA: boolean,
        leftCornerIdx: number,
        rightCornerIdx: number
      ) => {
        const touchesStart = distance(endPoint, qStart) <= toleranceMm;
        const touchesEnd = distance(endPoint, qEnd) <= toleranceMm;
        if (!touchesStart && !touchesEnd) return;

        // Parallel walls don't miter
        const cross = Math.abs(a.basis.tx * b.basis.ty - a.basis.ty * b.basis.tx);
        if (cross < 0.08) return;

        const maxMiter = Math.max(a.wall.thickness, b.wall.thickness) * 1.8;

        // Vector along A pointing INTO the joint, and along B pointing OUT of the joint
        const intoAx = isEndOfA ? a.basis.tx : -a.basis.tx;
        const intoAy = isEndOfA ? a.basis.ty : -a.basis.ty;
        const outBx = touchesStart ? b.basis.tx : -b.basis.tx;
        const outBy = touchesStart ? b.basis.ty : -b.basis.ty;

        // Pick B's edge facing toward (-intoA) for inner corners vs (+intoA) for outer corners
        const bLeftDotIntoA = b.basis.nx * intoAx + b.basis.ny * intoAy;
        const aLeftDotOutB = a.basis.nx * outBx + a.basis.ny * outBy;

        const bInnerEdge: [Point2D, Point2D] =
          bLeftDotIntoA < 0 ? [b.poly[0], b.poly[1]] : [b.poly[3], b.poly[2]];
        const bOuterEdge: [Point2D, Point2D] =
          bLeftDotIntoA < 0 ? [b.poly[3], b.poly[2]] : [b.poly[0], b.poly[1]];

        const targetEdgeForLeft = aLeftDotOutB > 0 ? bInnerEdge : bOuterEdge;
        const targetEdgeForRight = aLeftDotOutB > 0 ? bOuterEdge : bInnerEdge;

        const interL = lineLineIntersectionInfinite(
          a.poly[0],
          a.poly[1],
          targetEdgeForLeft[0],
          targetEdgeForLeft[1]
        );
        if (interL && distance(interL, endPoint) <= maxMiter) {
          poly[leftCornerIdx] = interL;
        }

        const interR = lineLineIntersectionInfinite(
          a.poly[3],
          a.poly[2],
          targetEdgeForRight[0],
          targetEdgeForRight[1]
        );
        if (interR && distance(interR, endPoint) <= maxMiter) {
          poly[rightCornerIdx] = interR;
        }
      };

      miterEnd(pStart, false, 0, 3);
      miterEnd(pEnd, true, 1, 2);
    }

    result.set(a.wall.id, poly);
  }

  return result;
}

export interface WallOpeningInterval {
  opening: WallOpeningObject;
  centerDist: number;
  startDist: number;
  endDist: number;
  width: number;
  centerPoint: Point2D;
  angleDeg: number;
}

export function getWallOpenings(
  wall: WallObject,
  allObjects: CadObject[]
): WallOpeningInterval[] {
  const { length, tx, ty } = getWallBasis(wall);
  if (length < 100) return [];

  const angleDeg = (Math.atan2(ty, tx) * 180) / Math.PI;
  const attached = allObjects.filter(
    (o): o is WallOpeningObject =>
      (o.type === "door" || o.type === "window") &&
      o.wallId === wall.id &&
      o.visible
  );

  const margin = Math.min(40, length * 0.1);
  const intervals: WallOpeningInterval[] = [];

  for (const opening of attached) {
    const clampedWidth = Math.min(opening.width, Math.max(100, length - margin * 2));
    const half = clampedWidth / 2;
    const rawCenter = opening.offsetRatio * length;
    const centerDist = Math.max(margin + half, Math.min(length - margin - half, rawCenter));
    const startDist = centerDist - half;
    const endDist = centerDist + half;
    intervals.push({
      opening,
      centerDist,
      startDist,
      endDist,
      width: clampedWidth,
      centerPoint: {
        x: wall.x1 + tx * centerDist,
        y: wall.y1 + ty * centerDist,
      },
      angleDeg,
    });
  }

  intervals.sort((a, b) => a.startDist - b.startDist);
  return intervals;
}

export function computeWallSolidSpans(
  wallLength: number,
  openings: WallOpeningInterval[]
): Array<{ start: number; end: number }> {
  if (openings.length === 0) return [{ start: 0, end: wallLength }];
  const spans: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  for (const op of openings) {
    if (op.startDist > cursor + 1) {
      spans.push({ start: cursor, end: op.startDist });
    }
    cursor = Math.max(cursor, op.endDist);
  }
  if (cursor < wallLength - 1) {
    spans.push({ start: cursor, end: wallLength });
  }
  return spans;
}

export function projectPointOntoWall(
  wall: WallObject,
  point: Point2D
): {
  closestPoint: Point2D;
  perpDist: number;
  distAlongWall: number;
  offsetRatio: number;
} {
  const { dist, closest } = pointToSegmentDistance(
    point,
    { x: wall.x1, y: wall.y1 },
    { x: wall.x2, y: wall.y2 }
  );
  const { length } = getWallBasis(wall);
  const distAlong = distance({ x: wall.x1, y: wall.y1 }, closest);
  const ratio = length > 1e-6 ? Math.max(0.05, Math.min(0.95, distAlong / length)) : 0.5;
  return {
    closestPoint: closest,
    perpDist: dist,
    distAlongWall: distAlong,
    offsetRatio: ratio,
  };
}

export function findNearestHostWall(
  walls: WallObject[],
  point: Point2D,
  maxDistMm: number
): {
  wall: WallObject;
  offsetRatio: number;
  closestPoint: Point2D;
  perpDist: number;
} | null {
  let best: {
    wall: WallObject;
    offsetRatio: number;
    closestPoint: Point2D;
    perpDist: number;
  } | null = null;

  for (const w of walls) {
    if (!w.visible || w.locked) continue;
    const proj = projectPointOntoWall(w, point);
    const threshold = Math.max(maxDistMm, w.thickness * 0.9);
    if (proj.perpDist <= threshold) {
      if (!best || proj.perpDist < best.perpDist) {
        best = {
          wall: w,
          offsetRatio: proj.offsetRatio,
          closestPoint: proj.closestPoint,
          perpDist: proj.perpDist,
        };
      }
    }
  }
  return best;
}

/**
 * Joins two walls by extending/trimming their closest endpoints to meet at
 * the intersection of their centerlines.
 */
export function joinTwoWalls(
  wallA: WallObject,
  wallB: WallObject
): [WallObject, WallObject] | null {
  const inter = lineLineIntersectionInfinite(
    { x: wallA.x1, y: wallA.y1 },
    { x: wallA.x2, y: wallA.y2 },
    { x: wallB.x1, y: wallB.y1 },
    { x: wallB.x2, y: wallB.y2 }
  );
  if (!inter) return null;

  const dA1 = distance(inter, { x: wallA.x1, y: wallA.y1 });
  const dA2 = distance(inter, { x: wallA.x2, y: wallA.y2 });
  const nextA: WallObject =
    dA1 <= dA2
      ? { ...wallA, x1: inter.x, y1: inter.y }
      : { ...wallA, x2: inter.x, y2: inter.y };

  const dB1 = distance(inter, { x: wallB.x1, y: wallB.y1 });
  const dB2 = distance(inter, { x: wallB.x2, y: wallB.y2 });
  const nextB: WallObject =
    dB1 <= dB2
      ? { ...wallB, x1: inter.x, y1: inter.y }
      : { ...wallB, x2: inter.x, y2: inter.y };

  return [nextA, nextB];
}

/**
 * Extends a wall's closest endpoint along its axis to meet the nearest
 * intersecting target wall.
 */
export function extendWallToTargets(
  wall: WallObject,
  targets: WallObject[],
  clickPoint: Point2D
): WallObject | null {
  const a1 = { x: wall.x1, y: wall.y1 };
  const a2 = { x: wall.x2, y: wall.y2 };
  const extendEnd: "start" | "end" =
    distance(clickPoint, a1) < distance(clickPoint, a2) ? "start" : "end";

  const { length, tx, ty } = getWallBasis(wall);
  if (length < 1e-6) return null;

  // Direction away from the wall at the selected end
  const origin = extendEnd === "start" ? a1 : a2;
  const dirX = extendEnd === "start" ? -tx : tx;
  const dirY = extendEnd === "start" ? -ty : ty;

  let bestDist = Infinity;
  let bestPoint: Point2D | null = null;

  for (const target of targets) {
    if (target.id === wall.id) continue;
    const inter = lineLineIntersectionInfinite(
      a1,
      a2,
      { x: target.x1, y: target.y1 },
      { x: target.x2, y: target.y2 }
    );
    if (!inter) continue;

    // Must lie ahead of the selected endpoint and on the target wall segment (with tolerance)
    const alongRay = (inter.x - origin.x) * dirX + (inter.y - origin.y) * dirY;
    if (alongRay <= 1) continue;

    const { dist: distToTarget } = pointToSegmentDistance(
      inter,
      { x: target.x1, y: target.y1 },
      { x: target.x2, y: target.y2 }
    );
    if (distToTarget > 50) continue;

    if (alongRay < bestDist) {
      bestDist = alongRay;
      bestPoint = inter;
    }
  }

  if (!bestPoint) return null;
  return extendEnd === "start"
    ? { ...wall, x1: bestPoint.x, y1: bestPoint.y }
    : { ...wall, x2: bestPoint.x, y2: bestPoint.y };
}

/**
 * Trims the portion of `wall` on the side of `clickPoint` back to the
 * nearest intersection with `cutters`.
 */
export function trimWallAtIntersection(
  wall: WallObject,
  cutters: WallObject[],
  clickPoint: Point2D
): WallObject | null {
  const a1 = { x: wall.x1, y: wall.y1 };
  const a2 = { x: wall.x2, y: wall.y2 };
  const { length, tx, ty } = getWallBasis(wall);
  if (length < 10) return null;

  const clickProj = projectPointOntoWall(wall, clickPoint).distAlongWall;
  const intersections: number[] = [];

  for (const cutter of cutters) {
    if (cutter.id === wall.id) continue;
    const inter = segmentIntersection(
      a1,
      a2,
      { x: cutter.x1, y: cutter.y1 },
      { x: cutter.x2, y: cutter.y2 }
    );
    if (!inter) continue;
    const d = distance(a1, inter);
    if (d > 5 && d < length - 5) {
      intersections.push(d);
    }
  }

  if (intersections.length === 0) return null;
  intersections.sort((x, y) => x - y);

  // Pick nearest intersection to clickPoint
  let nearest = intersections[0];
  let bestDelta = Math.abs(clickProj - nearest);
  for (const d of intersections) {
    const delta = Math.abs(clickProj - d);
    if (delta < bestDelta) {
      bestDelta = delta;
      nearest = d;
    }
  }

  const cutPt: Point2D = { x: a1.x + tx * nearest, y: a1.y + ty * nearest };
  if (clickProj < nearest) {
    // Trim start side up to cutPt
    return { ...wall, x1: cutPt.x, y1: cutPt.y };
  }
  // Trim end side back to cutPt
  return { ...wall, x2: cutPt.x, y2: cutPt.y };
}

/**
 * Splits a wall at `splitPoint` into two connected walls and re-parents any
 * attached doors or windows onto the appropriate half.
 */
export function splitWallAtPoint(
  wall: WallObject,
  splitPoint: Point2D,
  allObjects: CadObject[],
  createId: (prefix: string) => string
): {
  wall1: WallObject;
  wall2: WallObject;
  updatedOpenings: WallOpeningObject[];
} | null {
  const proj = projectPointOntoWall(wall, splitPoint);
  const { length } = getWallBasis(wall);
  if (proj.distAlongWall < 50 || length - proj.distAlongWall < 50) {
    return null;
  }

  const midPt = proj.closestPoint;
  const splitRatio = proj.distAlongWall / length;

  const wall1: WallObject = {
    ...wall,
    x2: midPt.x,
    y2: midPt.y,
  };
  const wall2: WallObject = {
    ...structuredClone(wall),
    id: createId("wall"),
    name: `${wall.name} (2)`,
    x1: midPt.x,
    y1: midPt.y,
  };

  const updatedOpenings: WallOpeningObject[] = [];
  for (const obj of allObjects) {
    if ((obj.type === "door" || obj.type === "window") && obj.wallId === wall.id) {
      if (obj.offsetRatio <= splitRatio) {
        updatedOpenings.push({
          ...obj,
          wallId: wall1.id,
          offsetRatio: Math.max(0.05, Math.min(0.95, obj.offsetRatio / splitRatio)),
        });
      } else {
        updatedOpenings.push({
          ...obj,
          wallId: wall2.id,
          offsetRatio: Math.max(
            0.05,
            Math.min(0.95, (obj.offsetRatio - splitRatio) / (1 - splitRatio))
          ),
        });
      }
    }
  }

  return { wall1, wall2, updatedOpenings };
}

/**
 * Creates a parallel wall offset by `distanceMm` toward `sidePoint`.
 */
export function createOffsetWall(
  wall: WallObject,
  distanceMm: number,
  sidePoint: Point2D,
  createId: (prefix: string) => string
): WallObject {
  const { nx, ny } = getWallBasis(wall);
  const vx = sidePoint.x - wall.x1;
  const vy = sidePoint.y - wall.y1;
  const sign = vx * nx + vy * ny >= 0 ? 1 : -1;
  const ox = nx * distanceMm * sign;
  const oy = ny * distanceMm * sign;

  return {
    ...structuredClone(wall),
    id: createId("wall"),
    name: `${wall.name} Offset`,
    x1: wall.x1 + ox,
    y1: wall.y1 + oy,
    x2: wall.x2 + ox,
    y2: wall.y2 + oy,
  };
}
