import type {
  BeamObject,
  BoundingBox,
  CadObject,
  ColumnObject,
  DimensionObject,
  DoorObject,
  FurnitureObject,
  Point2D,
  RectangleObject,
  ResizeHandle,
  RoomObject,
  StaircaseObject,
  WallObject,
  WindowObject,
} from "@/types/cad";

export function distance(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function angleDegrees(a: Point2D, b: Point2D): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

export function normalizeAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

export function rotatePointAround(
  point: Point2D,
  center: Point2D,
  angleDeg: number
): Point2D {
  if (Math.abs(angleDeg) < 1e-9) return point;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function pointToSegmentDistance(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { dist: number; closest: Point2D } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    return { dist: distance(p, a), closest: a };
  }
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq)
  );
  const closest = { x: a.x + t * dx, y: a.y + t * dy };
  return { dist: distance(p, closest), closest };
}

export function segmentIntersection(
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
  if (Math.abs(denom) < 1e-9) return null;

  const dx = b1.x - a1.x;
  const dy = b1.y - a1.y;
  const t = (dx * dby - dy * dbx) / denom;
  const u = (dx * day - dy * dax) / denom;

  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    return {
      x: a1.x + t * dax,
      y: a1.y + t * day,
    };
  }
  return null;
}

export function polygonArea(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonPerimeter(points: Point2D[], closed = true): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += distance(points[i], points[i + 1]);
  }
  if (closed && points.length > 2) {
    total += distance(points[points.length - 1], points[0]);
  }
  return total;
}

export function polygonCentroid(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

export function pointInPolygon(p: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > p.y !== yj > p.y &&
      p.x < ((xj - xi) * (p.y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getWallCorners(wall: WallObject): [Point2D, Point2D, Point2D, Point2D] {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const align = wall.alignment ?? "center";
  const left =
    align === "left" ? wall.thickness : align === "right" ? 0 : wall.thickness / 2;
  const right =
    align === "left" ? 0 : align === "right" ? -wall.thickness : -wall.thickness / 2;

  return [
    { x: wall.x1 + nx * left, y: wall.y1 + ny * left },
    { x: wall.x2 + nx * left, y: wall.y2 + ny * left },
    { x: wall.x2 + nx * right, y: wall.y2 + ny * right },
    { x: wall.x1 + nx * right, y: wall.y1 + ny * right },
  ];
}

export function getBeamCorners(beam: BeamObject): [Point2D, Point2D, Point2D, Point2D] {
  const dx = beam.x2 - beam.x1;
  const dy = beam.y2 - beam.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (beam.width / 2);
  const ny = (dx / len) * (beam.width / 2);

  return [
    { x: beam.x1 + nx, y: beam.y1 + ny },
    { x: beam.x2 + nx, y: beam.y2 + ny },
    { x: beam.x2 - nx, y: beam.y2 - ny },
    { x: beam.x1 - nx, y: beam.y1 - ny },
  ];
}

export function getColumnCorners(col: ColumnObject): [Point2D, Point2D, Point2D, Point2D] {
  const hw = col.width / 2;
  const hd = col.depth / 2;
  const raw: [Point2D, Point2D, Point2D, Point2D] = [
    { x: col.cx - hw, y: col.cy - hd },
    { x: col.cx + hw, y: col.cy - hd },
    { x: col.cx + hw, y: col.cy + hd },
    { x: col.cx - hw, y: col.cy + hd },
  ];
  if (Math.abs(col.rotation) < 1e-9) return raw;
  return raw.map((p) =>
    rotatePointAround(p, { x: col.cx, y: col.cy }, col.rotation)
  ) as [Point2D, Point2D, Point2D, Point2D];
}

export function getFurnitureCorners(
  furn: FurnitureObject
): [Point2D, Point2D, Point2D, Point2D] {
  const hw = furn.width / 2;
  const hd = furn.depth / 2;
  const raw: [Point2D, Point2D, Point2D, Point2D] = [
    { x: furn.cx - hw, y: furn.cy - hd },
    { x: furn.cx + hw, y: furn.cy - hd },
    { x: furn.cx + hw, y: furn.cy + hd },
    { x: furn.cx - hw, y: furn.cy + hd },
  ];
  if (Math.abs(furn.rotation) < 1e-9) return raw;
  return raw.map((p) =>
    rotatePointAround(p, { x: furn.cx, y: furn.cy }, furn.rotation)
  ) as [Point2D, Point2D, Point2D, Point2D];
}

export function getStaircaseCorners(
  stair: StaircaseObject
): [Point2D, Point2D, Point2D, Point2D] {
  const totalWidth =
    stair.stairType === "u-shaped"
      ? stair.width * 2.15
      : stair.stairType === "l-shaped"
      ? stair.width + stair.runLength * 0.55
      : stair.stairType === "spiral"
      ? stair.width * 2
      : stair.width;
  const totalRun =
    stair.stairType === "spiral"
      ? stair.width * 2
      : stair.stairType === "l-shaped"
      ? stair.runLength * 0.55 + stair.width
      : stair.runLength;

  const ox = stair.stairType === "spiral" ? stair.x - stair.width : stair.x;
  const oy =
    stair.stairType === "spiral" ? stair.y - stair.width : stair.y - stair.width / 2;
  const raw: [Point2D, Point2D, Point2D, Point2D] = [
    { x: ox, y: oy },
    { x: ox + totalRun, y: oy },
    { x: ox + totalRun, y: oy + totalWidth },
    { x: ox, y: oy + totalWidth },
  ];
  if (Math.abs(stair.rotation) < 1e-9) return raw;
  return raw.map((p) =>
    rotatePointAround(p, { x: stair.x, y: stair.y }, stair.rotation)
  ) as [Point2D, Point2D, Point2D, Point2D];
}

export function getOpeningWorldCorners(
  opening: DoorObject | WindowObject,
  allObjects?: CadObject[]
): [Point2D, Point2D, Point2D, Point2D] {
  const host = allObjects?.find(
    (o): o is WallObject => o.type === "wall" && o.id === opening.wallId
  );
  if (!host) {
    const hw = opening.width / 2;
    return [
      { x: -hw, y: -100 },
      { x: hw, y: -100 },
      { x: hw, y: 100 },
      { x: -hw, y: 100 },
    ];
  }
  const dx = host.x2 - host.x1;
  const dy = host.y2 - host.y1;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty;
  const ny = tx;
  const align = host.alignment ?? "center";
  const alignShift =
    align === "left"
      ? host.thickness / 2
      : align === "right"
      ? -host.thickness / 2
      : 0;
  const centerDist = opening.offsetRatio * len;
  const cx = host.x1 + tx * centerDist + nx * alignShift;
  const cy = host.y1 + ty * centerDist + ny * alignShift;
  const hw = opening.width / 2;
  const ht = Math.max(host.thickness / 2, 120);

  return [
    { x: cx - tx * hw + nx * ht, y: cy - ty * hw + ny * ht },
    { x: cx + tx * hw + nx * ht, y: cy + ty * hw + ny * ht },
    { x: cx + tx * hw - nx * ht, y: cy + ty * hw - ny * ht },
    { x: cx - tx * hw - nx * ht, y: cy - ty * hw - ny * ht },
  ];
}

export function getRectangleCorners(rect: RectangleObject): [Point2D, Point2D, Point2D, Point2D] {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const raw: [Point2D, Point2D, Point2D, Point2D] = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
  if (Math.abs(rect.rotation) < 1e-9) return raw;
  return raw.map((p) => rotatePointAround(p, { x: cx, y: cy }, rect.rotation)) as [
    Point2D,
    Point2D,
    Point2D,
    Point2D,
  ];
}

export function getDimensionLineEndpoints(dim: DimensionObject): {
  p1: Point2D;
  p2: Point2D;
  d1: Point2D;
  d2: Point2D;
  length: number;
} {
  const p1 = { x: dim.x1, y: dim.y1 };
  const p2 = { x: dim.x2, y: dim.y2 };
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const length = Math.hypot(dx, dy);
  const len = length || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return {
    p1,
    p2,
    d1: { x: p1.x + nx * dim.offset, y: p1.y + ny * dim.offset },
    d2: { x: p2.x + nx * dim.offset, y: p2.y + ny * dim.offset },
    length,
  };
}

export function boundingBoxFromPoints(points: Point2D[]): BoundingBox {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function getObjectBoundingBox(
  obj: CadObject,
  allObjects?: CadObject[]
): BoundingBox {
  switch (obj.type) {
    case "line":
      return boundingBoxFromPoints([
        { x: obj.x1, y: obj.y1 },
        { x: obj.x2, y: obj.y2 },
      ]);
    case "wall":
      return boundingBoxFromPoints(getWallCorners(obj));
    case "beam":
      return boundingBoxFromPoints(getBeamCorners(obj));
    case "column":
      return boundingBoxFromPoints(getColumnCorners(obj));
    case "furniture":
      return boundingBoxFromPoints(getFurnitureCorners(obj));
    case "light":
      return {
        minX: obj.cx - 200,
        minY: obj.cy - 200,
        maxX: obj.cx + 200,
        maxY: obj.cy + 200,
        width: 400,
        height: 400,
        cx: obj.cx,
        cy: obj.cy,
      };
    case "mep":
      if (obj.isLinear && obj.points.length > 0) {
        return boundingBoxFromPoints(obj.points);
      }
      return {
        minX: obj.cx - obj.diameterMm / 2,
        minY: obj.cy - obj.diameterMm / 2,
        maxX: obj.cx + obj.diameterMm / 2,
        maxY: obj.cy + obj.diameterMm / 2,
        width: obj.diameterMm,
        height: obj.diameterMm,
        cx: obj.cx,
        cy: obj.cy,
      };
    case "staircase":
      return boundingBoxFromPoints(getStaircaseCorners(obj));
    case "door":
    case "window":
      return boundingBoxFromPoints(getOpeningWorldCorners(obj, allObjects));
    case "rectangle":
      return boundingBoxFromPoints(getRectangleCorners(obj));
    case "circle":
      return {
        minX: obj.cx - obj.radius,
        minY: obj.cy - obj.radius,
        maxX: obj.cx + obj.radius,
        maxY: obj.cy + obj.radius,
        width: obj.radius * 2,
        height: obj.radius * 2,
        cx: obj.cx,
        cy: obj.cy,
      };
    case "polyline":
    case "room":
    case "slab":
    case "roof":
      return boundingBoxFromPoints(obj.points);
    case "dimension": {
      const { p1, p2, d1, d2 } = getDimensionLineEndpoints(obj);
      return boundingBoxFromPoints([p1, p2, d1, d2]);
    }
  }
}

export function mergeBoundingBoxes(boxes: BoundingBox[]): BoundingBox | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function getObjectSegments(obj: CadObject): Array<[Point2D, Point2D]> {
  switch (obj.type) {
    case "line":
    case "wall":
    case "beam":
      return [
        [
          { x: obj.x1, y: obj.y1 },
          { x: obj.x2, y: obj.y2 },
        ],
      ];
    case "rectangle": {
      const c = getRectangleCorners(obj);
      return [
        [c[0], c[1]],
        [c[1], c[2]],
        [c[2], c[3]],
        [c[3], c[0]],
      ];
    }
    case "column": {
      if (obj.shape === "circular") return [];
      const c = getColumnCorners(obj);
      return [
        [c[0], c[1]],
        [c[1], c[2]],
        [c[2], c[3]],
        [c[3], c[0]],
      ];
    }
    case "furniture": {
      const c = getFurnitureCorners(obj);
      return [
        [c[0], c[1]],
        [c[1], c[2]],
        [c[2], c[3]],
        [c[3], c[0]],
      ];
    }
    case "staircase": {
      const c = getStaircaseCorners(obj);
      return [
        [c[0], c[1]],
        [c[1], c[2]],
        [c[2], c[3]],
        [c[3], c[0]],
      ];
    }
    case "polyline": {
      const segs: Array<[Point2D, Point2D]> = [];
      for (let i = 0; i < obj.points.length - 1; i++) {
        segs.push([obj.points[i], obj.points[i + 1]]);
      }
      if (obj.closed && obj.points.length > 2) {
        segs.push([obj.points[obj.points.length - 1], obj.points[0]]);
      }
      return segs;
    }
    case "room":
    case "slab":
    case "roof": {
      const segs: Array<[Point2D, Point2D]> = [];
      for (let i = 0; i < obj.points.length; i++) {
        segs.push([obj.points[i], obj.points[(i + 1) % obj.points.length]]);
      }
      return segs;
    }
    case "dimension": {
      const { d1, d2 } = getDimensionLineEndpoints(obj);
      return [[d1, d2]];
    }
    case "circle":
    case "door":
    case "window":
    case "light":
      return [];
    case "mep": {
      if (!obj.isLinear || obj.points.length < 2) return [];
      const segs: Array<[Point2D, Point2D]> = [];
      for (let i = 0; i < obj.points.length - 1; i++) {
        segs.push([obj.points[i], obj.points[i + 1]]);
      }
      return segs;
    }
  }
}

export function hitTestObject(
  obj: CadObject,
  point: Point2D,
  toleranceMm: number,
  allObjects?: CadObject[]
): boolean {
  if (!obj.visible) return false;

  switch (obj.type) {
    case "line":
      return (
        pointToSegmentDistance(
          point,
          { x: obj.x1, y: obj.y1 },
          { x: obj.x2, y: obj.y2 }
        ).dist <= toleranceMm
      );
    case "wall": {
      const corners = getWallCorners(obj);
      if (pointInPolygon(point, corners)) return true;
      return (
        pointToSegmentDistance(
          point,
          { x: obj.x1, y: obj.y1 },
          { x: obj.x2, y: obj.y2 }
        ).dist <=
        obj.thickness / 2 + toleranceMm
      );
    }
    case "beam": {
      const corners = getBeamCorners(obj);
      if (pointInPolygon(point, corners)) return true;
      return (
        pointToSegmentDistance(
          point,
          { x: obj.x1, y: obj.y1 },
          { x: obj.x2, y: obj.y2 }
        ).dist <=
        obj.width / 2 + toleranceMm
      );
    }
    case "column": {
      if (obj.shape === "circular") {
        return distance(point, { x: obj.cx, y: obj.cy }) <= obj.width / 2 + toleranceMm;
      }
      const corners = getColumnCorners(obj);
      if (pointInPolygon(point, corners)) return true;
      return getObjectSegments(obj).some(
        ([a, b]) => pointToSegmentDistance(point, a, b).dist <= toleranceMm
      );
    }
    case "furniture": {
      const corners = getFurnitureCorners(obj);
      if (pointInPolygon(point, corners)) return true;
      return getObjectSegments(obj).some(
        ([a, b]) => pointToSegmentDistance(point, a, b).dist <= toleranceMm
      );
    }
    case "light":
      return distance(point, { x: obj.cx, y: obj.cy }) <= 220 + toleranceMm;
    case "mep":
      if (obj.isLinear && obj.points.length >= 2) {
        return getObjectSegments(obj).some(
          ([a, b]) =>
            pointToSegmentDistance(point, a, b).dist <=
            obj.diameterMm / 2 + toleranceMm
        );
      }
      return (
        distance(point, { x: obj.cx, y: obj.cy }) <=
        obj.diameterMm / 2 + toleranceMm
      );
    case "staircase": {
      const corners = getStaircaseCorners(obj);
      if (pointInPolygon(point, corners)) return true;
      return getObjectSegments(obj).some(
        ([a, b]) => pointToSegmentDistance(point, a, b).dist <= toleranceMm
      );
    }
    case "door":
    case "window": {
      const corners = getOpeningWorldCorners(obj, allObjects);
      return pointInPolygon(point, corners);
    }
    case "rectangle": {
      const corners = getRectangleCorners(obj);
      if (obj.style.fill !== "transparent" && obj.style.fill !== "none") {
        if (pointInPolygon(point, corners)) return true;
      }
      return getObjectSegments(obj).some(
        ([a, b]) => pointToSegmentDistance(point, a, b).dist <= toleranceMm
      );
    }
    case "circle": {
      const d = distance(point, { x: obj.cx, y: obj.cy });
      if (obj.style.fill !== "transparent" && obj.style.fill !== "none") {
        if (d <= obj.radius + toleranceMm) return true;
      }
      return Math.abs(d - obj.radius) <= toleranceMm;
    }
    case "polyline":
      return getObjectSegments(obj).some(
        ([a, b]) => pointToSegmentDistance(point, a, b).dist <= toleranceMm
      );
    case "room":
    case "slab":
    case "roof":
      if (pointInPolygon(point, obj.points)) return true;
      return getObjectSegments(obj).some(
        ([a, b]) => pointToSegmentDistance(point, a, b).dist <= toleranceMm
      );
    case "dimension": {
      const { p1, p2, d1, d2 } = getDimensionLineEndpoints(obj);
      return (
        pointToSegmentDistance(point, d1, d2).dist <= toleranceMm * 1.5 ||
        pointToSegmentDistance(point, p1, d1).dist <= toleranceMm ||
        pointToSegmentDistance(point, p2, d2).dist <= toleranceMm
      );
    }
  }
}

export function isObjectInMarquee(
  obj: CadObject,
  marquee: BoundingBox,
  crossingMode = true,
  allObjects?: CadObject[]
): boolean {
  const bb = getObjectBoundingBox(obj, allObjects);
  if (!crossingMode) {
    return (
      bb.minX >= marquee.minX &&
      bb.maxX <= marquee.maxX &&
      bb.minY >= marquee.minY &&
      bb.maxY <= marquee.maxY
    );
  }
  return !(
    bb.maxX < marquee.minX ||
    bb.minX > marquee.maxX ||
    bb.maxY < marquee.minY ||
    bb.minY > marquee.maxY
  );
}

export function translateObject<T extends CadObject>(
  obj: T,
  dx: number,
  dy: number
): T {
  switch (obj.type) {
    case "line":
    case "wall":
    case "beam":
    case "dimension":
      return {
        ...obj,
        x1: obj.x1 + dx,
        y1: obj.y1 + dy,
        x2: obj.x2 + dx,
        y2: obj.y2 + dy,
      };
    case "rectangle":
    case "staircase":
      return {
        ...obj,
        x: obj.x + dx,
        y: obj.y + dy,
      };
    case "circle":
    case "column":
    case "furniture":
    case "light":
      return {
        ...obj,
        cx: obj.cx + dx,
        cy: obj.cy + dy,
      };
    case "mep":
      return {
        ...obj,
        cx: obj.cx + dx,
        cy: obj.cy + dy,
        points: obj.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      };
    case "polyline":
    case "room":
    case "slab":
    case "roof":
      return {
        ...obj,
        points: obj.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      };
    case "door":
    case "window":
      return obj;
  }
}

export function rotateObject<T extends CadObject>(
  obj: T,
  angleDeg: number,
  pivot?: Point2D
): T {
  const bb = getObjectBoundingBox(obj);
  const center = pivot ?? { x: bb.cx, y: bb.cy };

  switch (obj.type) {
    case "line":
    case "wall":
    case "beam":
    case "dimension": {
      const p1 = rotatePointAround({ x: obj.x1, y: obj.y1 }, center, angleDeg);
      const p2 = rotatePointAround({ x: obj.x2, y: obj.y2 }, center, angleDeg);
      return {
        ...obj,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        rotation: normalizeAngle(obj.rotation + angleDeg),
      };
    }
    case "rectangle": {
      const rectCenter = {
        x: obj.x + obj.width / 2,
        y: obj.y + obj.height / 2,
      };
      const nextCenter = rotatePointAround(rectCenter, center, angleDeg);
      return {
        ...obj,
        x: nextCenter.x - obj.width / 2,
        y: nextCenter.y - obj.height / 2,
        rotation: normalizeAngle(obj.rotation + angleDeg),
      };
    }
    case "staircase": {
      const nextOrigin = rotatePointAround({ x: obj.x, y: obj.y }, center, angleDeg);
      return {
        ...obj,
        x: nextOrigin.x,
        y: nextOrigin.y,
        rotation: normalizeAngle(obj.rotation + angleDeg),
      };
    }
    case "circle":
    case "column":
    case "furniture":
    case "light": {
      const nextCenter = rotatePointAround(
        { x: obj.cx, y: obj.cy },
        center,
        angleDeg
      );
      return {
        ...obj,
        cx: nextCenter.x,
        cy: nextCenter.y,
        rotation: normalizeAngle(obj.rotation + angleDeg),
      };
    }
    case "mep": {
      const nextCenter = rotatePointAround(
        { x: obj.cx, y: obj.cy },
        center,
        angleDeg
      );
      return {
        ...obj,
        cx: nextCenter.x,
        cy: nextCenter.y,
        points: obj.points.map((p) => rotatePointAround(p, center, angleDeg)),
        rotation: normalizeAngle(obj.rotation + angleDeg),
      };
    }
    case "polyline":
    case "room":
    case "slab":
    case "roof":
      return {
        ...obj,
        points: obj.points.map((p) => rotatePointAround(p, center, angleDeg)),
        rotation: normalizeAngle(obj.rotation + angleDeg),
      };
    case "door":
    case "window":
      return obj;
  }
}

export function mirrorObject<T extends CadObject>(
  obj: T,
  axis: "horizontal" | "vertical",
  pivot: Point2D
): T {
  const mirrorPt = (p: Point2D): Point2D =>
    axis === "horizontal"
      ? { x: 2 * pivot.x - p.x, y: p.y }
      : { x: p.x, y: 2 * pivot.y - p.y };

  switch (obj.type) {
    case "line":
    case "wall":
    case "beam":
    case "dimension": {
      const p1 = mirrorPt({ x: obj.x1, y: obj.y1 });
      const p2 = mirrorPt({ x: obj.x2, y: obj.y2 });
      return { ...obj, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    }
    case "rectangle": {
      const rectCenter = mirrorPt({
        x: obj.x + obj.width / 2,
        y: obj.y + obj.height / 2,
      });
      return {
        ...obj,
        x: rectCenter.x - obj.width / 2,
        y: rectCenter.y - obj.height / 2,
        rotation: normalizeAngle(-obj.rotation),
      };
    }
    case "circle":
    case "column":
    case "furniture":
    case "light": {
      const c = mirrorPt({ x: obj.cx, y: obj.cy });
      return { ...obj, cx: c.x, cy: c.y, rotation: normalizeAngle(-obj.rotation) };
    }
    case "mep": {
      const c = mirrorPt({ x: obj.cx, y: obj.cy });
      return {
        ...obj,
        cx: c.x,
        cy: c.y,
        points: obj.points.map(mirrorPt),
      };
    }
    case "staircase": {
      const p = mirrorPt({ x: obj.x, y: obj.y });
      return {
        ...obj,
        x: p.x,
        y: p.y,
        rotation: normalizeAngle(
          axis === "horizontal" ? 180 - obj.rotation : -obj.rotation
        ),
      };
    }
    case "polyline":
    case "room":
    case "slab":
    case "roof":
      return { ...obj, points: obj.points.map(mirrorPt) };
    case "door":
      return {
        ...obj,
        offsetRatio: 1 - obj.offsetRatio,
        swingDirection:
          obj.swingDirection === "left-in"
            ? "right-in"
            : obj.swingDirection === "right-in"
            ? "left-in"
            : obj.swingDirection === "left-out"
            ? "right-out"
            : "left-out",
      };
    case "window":
      return { ...obj, offsetRatio: 1 - obj.offsetRatio };
  }
}

export function resizeObjectByHandle<T extends CadObject>(
  obj: T,
  handle: ResizeHandle,
  targetPoint: Point2D
): T {
  const MIN_SIZE = 10;

  if (
    (obj.type === "line" ||
      obj.type === "wall" ||
      obj.type === "beam" ||
      obj.type === "dimension") &&
    (handle === "start" || handle === "end")
  ) {
    if (handle === "start") {
      return { ...obj, x1: targetPoint.x, y1: targetPoint.y };
    }
    return { ...obj, x2: targetPoint.x, y2: targetPoint.y };
  }

  if (obj.type === "circle") {
    const r = Math.max(
      MIN_SIZE,
      distance({ x: obj.cx, y: obj.cy }, targetPoint)
    );
    return { ...obj, radius: r };
  }

  if (obj.type === "rectangle") {
    const center = { x: obj.x + obj.width / 2, y: obj.y + obj.height / 2 };
    const localTarget = rotatePointAround(targetPoint, center, -obj.rotation);
    let left = obj.x;
    let top = obj.y;
    let right = obj.x + obj.width;
    let bottom = obj.y + obj.height;

    if (handle.includes("w")) left = Math.min(localTarget.x, right - MIN_SIZE);
    if (handle.includes("e")) right = Math.max(localTarget.x, left + MIN_SIZE);
    if (handle.includes("n")) top = Math.min(localTarget.y, bottom - MIN_SIZE);
    if (handle.includes("s")) bottom = Math.max(localTarget.y, top + MIN_SIZE);

    const newW = right - left;
    const newH = bottom - top;
    const localNewCenter = { x: left + newW / 2, y: top + newH / 2 };
    const worldNewCenter = rotatePointAround(
      localNewCenter,
      center,
      obj.rotation
    );

    return {
      ...obj,
      x: worldNewCenter.x - newW / 2,
      y: worldNewCenter.y - newH / 2,
      width: newW,
      height: newH,
    };
  }

  if (obj.type === "column") {
    const dx = Math.abs(targetPoint.x - obj.cx) * 2;
    const dy = Math.abs(targetPoint.y - obj.cy) * 2;
    return {
      ...obj,
      width: Math.max(100, dx),
      depth: obj.shape === "circular" ? Math.max(100, dx) : Math.max(100, dy),
    };
  }

  if (obj.type === "furniture") {
    const localTarget = rotatePointAround(
      targetPoint,
      { x: obj.cx, y: obj.cy },
      -obj.rotation
    );
    const nextW =
      handle.includes("e") || handle.includes("w")
        ? Math.max(200, Math.abs(localTarget.x - obj.cx) * 2)
        : obj.width;
    const nextD =
      handle.includes("n") || handle.includes("s")
        ? Math.max(200, Math.abs(localTarget.y - obj.cy) * 2)
        : obj.depth;
    return { ...obj, width: nextW, depth: nextD };
  }

  const bb = getObjectBoundingBox(obj);
  if (bb.width < 1e-6 && bb.height < 1e-6) return obj;

  let newMinX = bb.minX;
  let newMaxX = bb.maxX;
  let newMinY = bb.minY;
  let newMaxY = bb.maxY;

  if (handle.includes("w")) newMinX = Math.min(targetPoint.x, bb.maxX - MIN_SIZE);
  if (handle.includes("e")) newMaxX = Math.max(targetPoint.x, bb.minX + MIN_SIZE);
  if (handle.includes("n")) newMinY = Math.min(targetPoint.y, bb.maxY - MIN_SIZE);
  if (handle.includes("s")) newMaxY = Math.max(targetPoint.y, bb.minY + MIN_SIZE);

  const scaleX = bb.width > 1e-6 ? (newMaxX - newMinX) / bb.width : 1;
  const scaleY = bb.height > 1e-6 ? (newMaxY - newMinY) / bb.height : 1;
  const mapPoint = (p: Point2D): Point2D => ({
    x: newMinX + (p.x - bb.minX) * scaleX,
    y: newMinY + (p.y - bb.minY) * scaleY,
  });

  if (
    obj.type === "polyline" ||
    obj.type === "room" ||
    obj.type === "slab" ||
    obj.type === "roof"
  ) {
    return { ...obj, points: obj.points.map(mapPoint) };
  }
  if (
    obj.type === "line" ||
    obj.type === "wall" ||
    obj.type === "beam" ||
    obj.type === "dimension"
  ) {
    const p1 = mapPoint({ x: obj.x1, y: obj.y1 });
    const p2 = mapPoint({ x: obj.x2, y: obj.y2 });
    return { ...obj, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
  }
  return obj;
}

export function getObjectPrimaryLength(obj: CadObject): number | null {
  switch (obj.type) {
    case "line":
    case "wall":
    case "beam":
    case "dimension":
      return distance({ x: obj.x1, y: obj.y1 }, { x: obj.x2, y: obj.y2 });
    case "polyline":
      return polygonPerimeter(obj.points, obj.closed);
    case "room":
    case "slab":
    case "roof":
      return polygonPerimeter(obj.points, true);
    case "circle":
      return 2 * Math.PI * obj.radius;
    case "rectangle":
      return 2 * (obj.width + obj.height);
    case "door":
    case "window":
    case "furniture":
      return obj.width;
    case "column":
      return obj.shape === "circular"
        ? Math.PI * obj.width
        : 2 * (obj.width + obj.depth);
    case "staircase":
      return obj.runLength;
    case "mep":
      return obj.isLinear ? polygonPerimeter(obj.points, false) : obj.diameterMm;
    case "light":
      return null;
  }
}

export function getObjectArea(obj: CadObject): number | null {
  switch (obj.type) {
    case "rectangle":
      return obj.width * obj.height;
    case "circle":
      return Math.PI * obj.radius * obj.radius;
    case "room":
    case "slab":
    case "roof":
      return polygonArea(obj.points);
    case "polyline":
      return obj.closed ? polygonArea(obj.points) : null;
    case "column":
      return obj.shape === "circular"
        ? Math.PI * (obj.width / 2) * (obj.width / 2)
        : obj.width * obj.depth;
    case "furniture":
      return obj.width * obj.depth;
    default:
      return null;
  }
}

/**
 * Finds the RoomObject containing a given 2D world point.
 */
export function findContainingRoom(
  point: Point2D,
  objects: CadObject[],
  floorId: string
): RoomObject | null {
  for (const obj of objects) {
    if (obj.type === "room" && obj.floorId === floorId && obj.visible) {
      if (pointInPolygon(point, obj.points)) {
        return obj;
      }
    }
  }
  return null;
}

/**
 * Aligns a furniture item flush against the nearest wall when placed nearby.
 */
export function snapFurnitureToNearestWall(
  point: Point2D,
  depthMm: number,
  walls: WallObject[],
  maxDistMm = 450
): { cx: number; cy: number; rotation: number; snappedWallId: string } | null {
  let bestDist = Infinity;
  let bestResult: {
    cx: number;
    cy: number;
    rotation: number;
    snappedWallId: string;
  } | null = null;

  for (const wall of walls) {
    if (!wall.visible) continue;
    const { dist, closest } = pointToSegmentDistance(
      point,
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 }
    );
    const threshold = maxDistMm + wall.thickness / 2;
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist;
      const dx = wall.x2 - wall.x1;
      const dy = wall.y2 - wall.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const sideSign =
        (point.x - closest.x) * nx + (point.y - closest.y) * ny >= 0 ? 1 : -1;
      const offset = wall.thickness / 2 + depthMm / 2 + 10;
      const angleDeg = normalizeAngle((Math.atan2(dy, dx) * 180) / Math.PI);
      bestResult = {
        cx: closest.x + nx * offset * sideSign,
        cy: closest.y + ny * offset * sideSign,
        rotation: sideSign > 0 ? angleDeg : normalizeAngle(angleDeg + 180),
        snappedWallId: wall.id,
      };
    }
  }

  return bestResult;
}

/**
 * Checks whether a furniture or column object overlaps walls or other furniture
 * on the same floor (for collision & overlap warnings).
 */
export function detectObjectCollisions(
  target: FurnitureObject,
  floorObjects: CadObject[]
): CadObject[] {
  // Landscaping / carpets / ceiling items don't collide with floor furniture
  if (
    target.mountType === "ceiling" ||
    target.catalogId === "ext-lawn" ||
    target.catalogId === "ext-parking"
  ) {
    return [];
  }
  const tBox = getObjectBoundingBox(target);
  const pad = 20; // 20mm tolerance so flush wall placement doesn't false-trigger
  const hits: CadObject[] = [];

  for (const other of floorObjects) {
    if (other.id === target.id || !other.visible) continue;
    if (other.type === "wall") {
      // Precise point-to-wall-centerline check against furniture half-extent
      const { dist } = pointToSegmentDistance(
        { x: target.cx, y: target.cy },
        { x: other.x1, y: other.y1 },
        { x: other.x2, y: other.y2 }
      );
      const minClearance =
        other.thickness / 2 + Math.min(target.width, target.depth) / 2 - pad;
      if (dist < minClearance) {
        hits.push(other);
      }
      continue;
    }

    if (other.type === "furniture" || other.type === "column") {
      if (other.type === "furniture" && other.mountType !== target.mountType) {
        continue;
      }
      if (
        other.type === "furniture" &&
        (other.catalogId === "ext-lawn" || other.catalogId === "ext-parking")
      ) {
        continue;
      }
      const oBox = getObjectBoundingBox(other);
      const overlaps = !(
        tBox.maxX - pad <= oBox.minX ||
        tBox.minX + pad >= oBox.maxX ||
        tBox.maxY - pad <= oBox.minY ||
        tBox.minY + pad >= oBox.maxY
      );
      if (overlaps) hits.push(other);
    }
  }

  return hits;
}
