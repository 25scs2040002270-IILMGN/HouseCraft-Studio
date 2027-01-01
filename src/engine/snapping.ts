import type {
  CadObject,
  Point2D,
  ProjectSettings,
  SnapResult,
  SnapType,
} from "@/types/cad";
import {
  distance,
  getColumnCorners,
  getObjectSegments,
  getRectangleCorners,
  midpoint,
  pointToSegmentDistance,
  segmentIntersection,
} from "@/engine/geometry";

export function applyOrthoConstraint(anchor: Point2D, target: Point2D): Point2D {
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: target.x, y: anchor.y };
  }
  return { x: anchor.x, y: target.y };
}

interface SnapCandidate {
  point: Point2D;
  type: SnapType;
  dist: number;
  priority: number;
  sourceObjectId?: string;
}

function getObjectEndpointsAndCenters(obj: CadObject): {
  endpoints: Point2D[];
  centers: Point2D[];
} {
  switch (obj.type) {
    case "line":
    case "wall":
    case "beam":
    case "dimension":
      return {
        endpoints: [
          { x: obj.x1, y: obj.y1 },
          { x: obj.x2, y: obj.y2 },
        ],
        centers: [],
      };
    case "rectangle": {
      const corners = getRectangleCorners(obj);
      return {
        endpoints: corners,
        centers: [{ x: obj.x + obj.width / 2, y: obj.y + obj.height / 2 }],
      };
    }
    case "circle":
      return {
        endpoints: [
          { x: obj.cx + obj.radius, y: obj.cy },
          { x: obj.cx - obj.radius, y: obj.cy },
          { x: obj.cx, y: obj.cy + obj.radius },
          { x: obj.cx, y: obj.cy - obj.radius },
        ],
        centers: [{ x: obj.cx, y: obj.cy }],
      };
    case "column":
      return {
        endpoints: obj.shape === "rectangular" ? getColumnCorners(obj) : [],
        centers: [{ x: obj.cx, y: obj.cy }],
      };
    case "furniture":
      return {
        endpoints: [],
        centers: [{ x: obj.cx, y: obj.cy }],
      };
    case "light":
      return {
        endpoints: [],
        centers: [{ x: obj.cx, y: obj.cy }],
      };
    case "mep":
      return {
        endpoints: obj.isLinear ? obj.points : [],
        centers: obj.isLinear ? [] : [{ x: obj.cx, y: obj.cy }],
      };
    case "staircase":
      return {
        endpoints: [{ x: obj.x, y: obj.y }],
        centers: [],
      };
    case "polyline":
    case "room":
    case "slab":
    case "roof":
      return {
        endpoints: obj.points,
        centers: [],
      };
    case "door":
    case "window":
      return { endpoints: [], centers: [] };
  }
}

export function findSnapPoint(
  rawWorldPoint: Point2D,
  objects: CadObject[],
  settings: ProjectSettings,
  zoomPxPerMm: number,
  options?: {
    excludeObjectIds?: Set<string>;
    extraPoints?: Point2D[];
    snapRadiusPx?: number;
  }
): SnapResult {
  if (!settings.snap.enabled) {
    return { point: rawWorldPoint, type: null };
  }

  const snapRadiusPx = options?.snapRadiusPx ?? 14;
  const thresholdMm = snapRadiusPx / Math.max(zoomPxPerMm, 1e-4);
  const candidates: SnapCandidate[] = [];

  const visibleObjects = objects.filter(
    (o) => o.visible && !options?.excludeObjectIds?.has(o.id)
  );

  if (settings.snap.endpoint && options?.extraPoints) {
    for (const p of options.extraPoints) {
      const d = distance(rawWorldPoint, p);
      if (d <= thresholdMm) {
        candidates.push({
          point: p,
          type: "endpoint",
          dist: d,
          priority: 1,
        });
      }
    }
  }

  const allSegments: Array<{ seg: [Point2D, Point2D]; objectId: string }> = [];

  for (const obj of visibleObjects) {
    const { endpoints, centers } = getObjectEndpointsAndCenters(obj);
    const segments = getObjectSegments(obj);
    for (const seg of segments) {
      allSegments.push({ seg, objectId: obj.id });
    }

    if (settings.snap.endpoint) {
      for (const ep of endpoints) {
        const d = distance(rawWorldPoint, ep);
        if (d <= thresholdMm) {
          candidates.push({
            point: ep,
            type: "endpoint",
            dist: d,
            priority: 1,
            sourceObjectId: obj.id,
          });
        }
      }
    }

    if (settings.snap.midpoint) {
      for (const [a, b] of segments) {
        const mp = midpoint(a, b);
        const d = distance(rawWorldPoint, mp);
        if (d <= thresholdMm) {
          candidates.push({
            point: mp,
            type: "midpoint",
            dist: d,
            priority: 3,
            sourceObjectId: obj.id,
          });
        }
      }
    }

    if (settings.snap.object) {
      for (const c of centers) {
        const d = distance(rawWorldPoint, c);
        if (d <= thresholdMm) {
          candidates.push({
            point: c,
            type: "center",
            dist: d,
            priority: 4,
            sourceObjectId: obj.id,
          });
        }
      }

      for (const [a, b] of segments) {
        const { dist, closest } = pointToSegmentDistance(rawWorldPoint, a, b);
        if (dist <= thresholdMm) {
          candidates.push({
            point: closest,
            type: "nearest",
            dist,
            priority: 5,
            sourceObjectId: obj.id,
          });
        }
      }
      if (obj.type === "circle") {
        const dCenter = distance(rawWorldPoint, { x: obj.cx, y: obj.cy });
        if (Math.abs(dCenter - obj.radius) <= thresholdMm && dCenter > 1e-6) {
          const angle = Math.atan2(
            rawWorldPoint.y - obj.cy,
            rawWorldPoint.x - obj.cx
          );
          candidates.push({
            point: {
              x: obj.cx + Math.cos(angle) * obj.radius,
              y: obj.cy + Math.sin(angle) * obj.radius,
            },
            type: "nearest",
            dist: Math.abs(dCenter - obj.radius),
            priority: 5,
            sourceObjectId: obj.id,
          });
        }
      }
    }
  }

  if (settings.snap.intersection && allSegments.length > 1) {
    const nearbySegments = allSegments.filter(
      ({ seg }) =>
        pointToSegmentDistance(rawWorldPoint, seg[0], seg[1]).dist <=
        thresholdMm * 4
    );
    for (let i = 0; i < nearbySegments.length; i++) {
      for (let j = i + 1; j < nearbySegments.length; j++) {
        const s1 = nearbySegments[i];
        const s2 = nearbySegments[j];
        if (
          s1.objectId === s2.objectId &&
          s1.seg[1].x === s2.seg[0].x &&
          s1.seg[1].y === s2.seg[0].y
        ) {
          continue;
        }
        const inter = segmentIntersection(
          s1.seg[0],
          s1.seg[1],
          s2.seg[0],
          s2.seg[1]
        );
        if (inter) {
          const d = distance(rawWorldPoint, inter);
          if (d <= thresholdMm) {
            candidates.push({
              point: inter,
              type: "intersection",
              dist: d,
              priority: 2,
              sourceObjectId: s1.objectId,
            });
          }
        }
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.dist - b.dist;
    });
    const best = candidates[0];
    return {
      point: best.point,
      type: best.type,
      sourceObjectId: best.sourceObjectId,
      label: best.type.toUpperCase(),
    };
  }

  if (settings.snap.grid && settings.gridSpacingMm > 0) {
    const step = settings.gridSpacingMm;
    const gx = Math.round(rawWorldPoint.x / step) * step;
    const gy = Math.round(rawWorldPoint.y / step) * step;
    return {
      point: { x: gx, y: gy },
      type: "grid",
      label: "GRID",
    };
  }

  return { point: rawWorldPoint, type: null };
}
