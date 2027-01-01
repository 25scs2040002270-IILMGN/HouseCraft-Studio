import type { Point2D, RoomCategory, RoomObject, WallObject } from "@/types/cad";
import { getDefaultLayerIdForType, getDefaultStyleForType } from "@/engine/defaults";
import {
  distance,
  polygonArea,
  polygonCentroid,
  segmentIntersection,
} from "@/engine/geometry";

interface GraphVertex {
  id: number;
  x: number;
  y: number;
}

interface HalfEdge {
  id: number;
  from: number;
  to: number;
  angle: number;
  twin: number;
  visited: boolean;
}

function signedArea(points: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return sum / 2;
}

function inferRoomCategory(areaSqMm: number, index: number): {
  roomType: RoomCategory;
  label: string;
} {
  const sqM = areaSqMm / 1_000_000;
  if (sqM < 4.5) return { roomType: "bathroom", label: `Bathroom ${index}` };
  if (sqM < 9) return { roomType: "hallway", label: `Hallway ${index}` };
  if (sqM < 16) return { roomType: "bedroom", label: `Bedroom ${index}` };
  return { roomType: "living", label: `Living Room ${index}` };
}

/**
 * Automatically detects enclosed room cycles formed by connected walls.
 * Handles wall-wall intersections, prunes open dead-end walls, and extracts
 * minimal interior cycles using planar half-edge face traversal.
 */
export function detectRoomsFromWalls(
  walls: WallObject[],
  existingRooms: RoomObject[],
  floorId: string,
  createId: (prefix: string) => string,
  snapEpsMm = 30
): RoomObject[] {
  const activeWalls = walls.filter((w) => w.visible);
  if (activeWalls.length < 3) return [];

  // 1. Split wall segments at all pairwise intersections
  const splitParams: number[][] = activeWalls.map(() => [0, 1]);

  for (let i = 0; i < activeWalls.length; i++) {
    const a = activeWalls[i];
    const p1 = { x: a.x1, y: a.y1 };
    const p2 = { x: a.x2, y: a.y2 };
    const lenA = distance(p1, p2);
    if (lenA < 50) continue;

    for (let j = i + 1; j < activeWalls.length; j++) {
      const b = activeWalls[j];
      const q1 = { x: b.x1, y: b.y1 };
      const q2 = { x: b.x2, y: b.y2 };
      const lenB = distance(q1, q2);
      if (lenB < 50) continue;

      const inter = segmentIntersection(p1, p2, q1, q2);
      if (!inter) continue;

      const tA = distance(p1, inter) / lenA;
      const tB = distance(q1, inter) / lenB;
      if (tA > 0.005 && tA < 0.995) splitParams[i].push(tA);
      if (tB > 0.005 && tB < 0.995) splitParams[j].push(tB);
    }
  }

  // 2. Cluster vertices within snapEpsMm
  const vertices: GraphVertex[] = [];
  const getOrAddVertex = (pt: Point2D): number => {
    for (const v of vertices) {
      if (Math.hypot(v.x - pt.x, v.y - pt.y) <= snapEpsMm) {
        return v.id;
      }
    }
    const id = vertices.length;
    vertices.push({ id, x: pt.x, y: pt.y });
    return id;
  };

  // Build deduplicated undirected edges
  const edgeKeys = new Set<string>();
  const undirectedEdges: Array<[number, number]> = [];

  for (let i = 0; i < activeWalls.length; i++) {
    const w = activeWalls[i];
    const params = Array.from(new Set(splitParams[i])).sort((x, y) => x - y);
    for (let k = 0; k < params.length - 1; k++) {
      const t0 = params[k];
      const t1 = params[k + 1];
      if (t1 - t0 < 1e-4) continue;
      const p0 = { x: w.x1 + (w.x2 - w.x1) * t0, y: w.y1 + (w.y2 - w.y1) * t0 };
      const p1 = { x: w.x1 + (w.x2 - w.x1) * t1, y: w.y1 + (w.y2 - w.y1) * t1 };
      const v0 = getOrAddVertex(p0);
      const v1 = getOrAddVertex(p1);
      if (v0 === v1) continue;
      const key = v0 < v1 ? `${v0}_${v1}` : `${v1}_${v0}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        undirectedEdges.push([v0, v1]);
      }
    }
  }

  // 3. Iteratively prune degree <= 1 dead-end vertices
  let edges = [...undirectedEdges];
  let pruned = true;
  while (pruned) {
    pruned = false;
    const deg = new Map<number, number>();
    for (const [u, v] of edges) {
      deg.set(u, (deg.get(u) ?? 0) + 1);
      deg.set(v, (deg.get(v) ?? 0) + 1);
    }
    const filtered = edges.filter(
      ([u, v]) => (deg.get(u) ?? 0) >= 2 && (deg.get(v) ?? 0) >= 2
    );
    if (filtered.length !== edges.length) {
      edges = filtered;
      pruned = true;
    }
  }

  if (edges.length < 3) return [];

  // 4. Create half-edges and sort outgoing half-edges CCW at each vertex
  const halfEdges: HalfEdge[] = [];
  const outgoing = new Map<number, number[]>();

  const pushOut = (vId: number, heId: number) => {
    const arr = outgoing.get(vId) ?? [];
    arr.push(heId);
    outgoing.set(vId, arr);
  };

  for (const [u, v] of edges) {
    const vu = vertices[u];
    const vv = vertices[v];
    const id1 = halfEdges.length;
    const id2 = id1 + 1;
    halfEdges.push({
      id: id1,
      from: u,
      to: v,
      angle: Math.atan2(vv.y - vu.y, vv.x - vu.x),
      twin: id2,
      visited: false,
    });
    halfEdges.push({
      id: id2,
      from: v,
      to: u,
      angle: Math.atan2(vu.y - vv.y, vu.x - vv.x),
      twin: id1,
      visited: false,
    });
    pushOut(u, id1);
    pushOut(v, id2);
  }

  for (const [, list] of outgoing) {
    list.sort((a, b) => halfEdges[a].angle - halfEdges[b].angle);
  }

  // Next half-edge around interior face (turn sharpest right / clockwise)
  const getNextHalfEdge = (he: HalfEdge): HalfEdge | null => {
    const list = outgoing.get(he.to);
    if (!list || list.length === 0) return null;
    const twinIdx = list.indexOf(he.twin);
    if (twinIdx === -1) return null;
    const nextIdx = (twinIdx - 1 + list.length) % list.length;
    return halfEdges[list[nextIdx]];
  };

  // 5. Extract faces
  const rawPolygons: Point2D[][] = [];
  for (const startHe of halfEdges) {
    if (startHe.visited) continue;
    const cycle: Point2D[] = [];
    let curr: HalfEdge | null = startHe;
    let safety = 0;

    while (curr && !curr.visited && safety < 500) {
      curr.visited = true;
      cycle.push({ x: vertices[curr.from].x, y: vertices[curr.from].y });
      curr = getNextHalfEdge(curr);
      safety++;
      if (curr && curr.id === startHe.id) break;
    }

    if (curr && curr.id === startHe.id && cycle.length >= 3) {
      // In screen/CAD Y-down coordinates, interior minimal faces walked via
      // previous-CCW-edge have positive signed area (>0), whereas the outer face is negative
      const sa = signedArea(cycle);
      if (sa > 250_000) {
        // At least 0.25 m² (~2.7 sq ft)
        rawPolygons.push(cycle);
      }
    }
  }

  // Deduplicate faces with identical centroid & area
  const detected: RoomObject[] = [];
  const defaultWallHeight = activeWalls[0]?.height ?? 3000;

  rawPolygons.forEach((poly, idx) => {
    const area = polygonArea(poly);
    const centroid = polygonCentroid(poly);
    const dup = detected.some(
      (r) =>
        Math.abs(polygonArea(r.points) - area) < 1000 &&
        distance(polygonCentroid(r.points), centroid) < 100
    );
    if (dup) return;

    // Preserve existing room metadata if matched
    const matched = existingRooms.find(
      (er) =>
        Math.abs(polygonArea(er.points) - area) < area * 0.15 &&
        distance(polygonCentroid(er.points), centroid) < 500
    );

    const inferred = inferRoomCategory(area, detected.length + 1);

    detected.push({
      id: matched?.id ?? createId("room"),
      type: "room",
      name: matched?.name ?? inferred.label,
      label: matched?.label ?? inferred.label,
      roomType: matched?.roomType ?? inferred.roomType,
      floorFinish: matched?.floorFinish ?? "wood",
      ceilingHeightMm: matched?.ceilingHeightMm ?? defaultWallHeight,
      autoDetected: true,
      layerId: matched?.layerId ?? getDefaultLayerIdForType("room"),
      floorId,
      visible: matched?.visible ?? true,
      locked: matched?.locked ?? false,
      rotation: 0,
      style: matched?.style ?? getDefaultStyleForType("room"),
      metadata: matched?.metadata ?? { detectedIndex: idx },
      points: poly,
    });
  });

  return detected;
}
