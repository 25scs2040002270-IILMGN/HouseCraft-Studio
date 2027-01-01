import type { CadObject, CadProject, Point2D } from "@/types/cad";
import {
  getBeamCorners,
  getColumnCorners,
  getDimensionLineEndpoints,
  getFurnitureCorners,
  getRectangleCorners,
  getStaircaseCorners,
  getWallCorners,
  polygonArea,
  polygonCentroid,
} from "@/engine/geometry";
import { formatArea, formatDimension } from "@/engine/units";

function dxfLayerForObject(obj: CadObject): string {
  switch (obj.type) {
    case "wall":
      return "WALLS";
    case "door":
      return "DOORS";
    case "window":
      return "WINDOWS";
    case "room":
      return "ROOMS";
    case "dimension":
      return "DIMENSIONS";
    case "furniture":
      return "FURNITURE";
    case "light":
      return "LIGHTING";
    case "mep":
      return `MEP_${obj.discipline.toUpperCase()}`;
    case "column":
      return "COLUMNS";
    case "beam":
      return "BEAMS";
    case "staircase":
      return "STAIRCASES";
    case "roof":
      return "ROOFS";
    case "slab":
      return "FLOORS";
    default:
      return "GENERAL";
  }
}

function pushLine(
  out: string[],
  layer: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  // Negate Y so CAD Y-up matches screen plan orientation
  out.push(
    "0",
    "LINE",
    "8",
    layer,
    "10",
    x1.toFixed(3),
    "20",
    (-y1).toFixed(3),
    "30",
    "0.0",
    "11",
    x2.toFixed(3),
    "21",
    (-y2).toFixed(3),
    "31",
    "0.0"
  );
}

function pushPolyline(
  out: string[],
  layer: string,
  points: Point2D[],
  closed = true
) {
  if (points.length < 2) return;
  out.push("0", "POLYLINE", "8", layer, "66", "1", "70", closed ? "1" : "0");
  for (const p of points) {
    out.push("0", "VERTEX", "8", layer, "10", p.x.toFixed(3), "20", (-p.y).toFixed(3), "30", "0.0");
  }
  out.push("0", "SEQEND");
}

function pushCircle(
  out: string[],
  layer: string,
  cx: number,
  cy: number,
  radius: number
) {
  out.push(
    "0",
    "CIRCLE",
    "8",
    layer,
    "10",
    cx.toFixed(3),
    "20",
    (-cy).toFixed(3),
    "30",
    "0.0",
    "40",
    radius.toFixed(3)
  );
}

function pushText(
  out: string[],
  layer: string,
  x: number,
  y: number,
  height: number,
  text: string
) {
  out.push(
    "0",
    "TEXT",
    "8",
    layer,
    "10",
    x.toFixed(3),
    "20",
    (-y).toFixed(3),
    "30",
    "0.0",
    "40",
    height.toFixed(1),
    "1",
    text
  );
}

/**
 * Exports the active floor of a HouseCraft Studio project as an AutoCAD-compatible
 * ASCII DXF (AC1009 / R12) file in world millimetres.
 */
export function exportFloorToDxf(
  project: CadProject,
  floorId = project.activeFloorId
): string {
  const out: string[] = [
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$ACADVER",
    "1",
    "AC1009",
    "9",
    "$INSUNITS",
    "70",
    "4", // Millimetres
    "0",
    "ENDSEC",
    "0",
    "SECTION",
    "2",
    "ENTITIES",
  ];

  const floorObjs = project.objects.filter(
    (o) => o.floorId === floorId && o.visible
  );

  for (const obj of floorObjs) {
    const layer = dxfLayerForObject(obj);
    switch (obj.type) {
      case "line":
        pushLine(out, layer, obj.x1, obj.y1, obj.x2, obj.y2);
        break;
      case "wall":
        pushPolyline(out, layer, getWallCorners(obj), true);
        break;
      case "beam":
        pushPolyline(out, layer, getBeamCorners(obj), true);
        break;
      case "rectangle":
        pushPolyline(out, layer, getRectangleCorners(obj), true);
        break;
      case "circle":
        pushCircle(out, layer, obj.cx, obj.cy, obj.radius);
        break;
      case "column":
        if (obj.shape === "circular") {
          pushCircle(out, layer, obj.cx, obj.cy, obj.width / 2);
        } else {
          pushPolyline(out, layer, getColumnCorners(obj), true);
        }
        break;
      case "furniture":
        pushPolyline(out, layer, getFurnitureCorners(obj), true);
        pushText(out, layer, obj.cx, obj.cy, 110, obj.name);
        break;
      case "light":
        pushCircle(out, layer, obj.cx, obj.cy, 150);
        break;
      case "mep":
        if (obj.isLinear && obj.points.length >= 2) {
          pushPolyline(out, layer, obj.points, false);
        } else {
          pushCircle(out, layer, obj.cx, obj.cy, obj.diameterMm / 2);
          pushText(out, layer, obj.cx, obj.cy, 90, obj.mepKind.toUpperCase());
        }
        break;
      case "staircase":
        pushPolyline(out, layer, getStaircaseCorners(obj), true);
        break;
      case "polyline":
        pushPolyline(out, layer, obj.points, obj.closed);
        break;
      case "slab":
      case "roof":
        pushPolyline(out, layer, obj.points, true);
        break;
      case "room": {
        pushPolyline(out, layer, obj.points, true);
        const c = polygonCentroid(obj.points);
        const areaStr = formatArea(polygonArea(obj.points), project.settings.unit);
        pushText(out, layer, c.x, c.y, 180, `${obj.label} (${areaStr})`);
        break;
      }
      case "dimension": {
        const { p1, p2, d1, d2, length } = getDimensionLineEndpoints(obj);
        pushLine(out, layer, p1.x, p1.y, d1.x, d1.y);
        pushLine(out, layer, p2.x, p2.y, d2.x, d2.y);
        pushLine(out, layer, d1.x, d1.y, d2.x, d2.y);
        pushText(
          out,
          layer,
          (d1.x + d2.x) / 2,
          (d1.y + d2.y) / 2,
          140,
          formatDimension(length, project.settings.unit)
        );
        break;
      }
    }
  }

  out.push("0", "ENDSEC", "0", "EOF");
  return out.join("\n");
}
