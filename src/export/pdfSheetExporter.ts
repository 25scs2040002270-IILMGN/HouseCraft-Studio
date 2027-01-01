import { jsPDF } from "jspdf";
import type { CadProject, Point2D, RoomObject } from "@/types/cad";
import {
  getBeamCorners,
  getColumnCorners,
  getDimensionLineEndpoints,
  getFurnitureCorners,
  getObjectBoundingBox,
  getRectangleCorners,
  getStaircaseCorners,
  getWallCorners,
  mergeBoundingBoxes,
  polygonArea,
  polygonCentroid,
} from "@/engine/geometry";
import { formatArea, formatDimension } from "@/engine/units";
import { ROOM_CATEGORY_LABELS } from "@/engine/defaults";

/**
 * Generates an architectural PDF drawing sheet (Landscape A3) containing:
 *  - Border & Title Block (Project title, floor level, scale, unit, date)
 *  - Scaled 2D vector floor plan with walls, rooms, furniture, and dimensions
 *  - Room schedule & Architectural Legend
 */
export function exportFloorSheetPdf(
  project: CadProject,
  floorId = project.activeFloorId
): jsPDF {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a3",
  });

  const pageW = 420;
  const pageH = 297;
  const margin = 10;
  const sidebarW = 86;

  // Outer engineering border
  doc.setDrawColor(40, 50, 65);
  doc.setLineWidth(0.6);
  doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);

  // Drawing viewport region
  const drawX = margin + 4;
  const drawY = margin + 4;
  const drawW = pageW - margin * 2 - sidebarW - 8;
  const drawH = pageH - margin * 2 - 8;

  // Right title block & schedule column
  const panelX = pageW - margin - sidebarW;
  doc.line(panelX, margin, panelX, pageH - margin);

  const floor = project.floors.find((f) => f.id === floorId) ?? project.floors[0];
  const floorObjs = project.objects.filter(
    (o) => o.floorId === floor.id && o.visible
  );

  // Compute world bounds -> paper transform
  const boxes = floorObjs.map((o) => getObjectBoundingBox(o, project.objects));
  const merged = mergeBoundingBoxes(boxes) ?? {
    minX: -5000,
    minY: -4000,
    maxX: 5000,
    maxY: 4000,
    width: 10000,
    height: 8000,
    cx: 0,
    cy: 0,
  };

  const padWorld = 1200;
  const worldW = Math.max(2000, merged.width + padWorld * 2);
  const worldH = Math.max(2000, merged.height + padWorld * 2);
  const scaleMmToPaper = Math.min(drawW / worldW, drawH / worldH);
  const paperCenterX = drawX + drawW / 2;
  const paperCenterY = drawY + drawH / 2;

  const toPaper = (pt: Point2D): [number, number] => [
    paperCenterX + (pt.x - merged.cx) * scaleMmToPaper,
    paperCenterY + (pt.y - merged.cy) * scaleMmToPaper,
  ];

  const drawPoly = (pts: Point2D[], close = true, fill = false) => {
    if (pts.length < 2) return;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = toPaper(pts[i]);
      const [x2, y2] = toPaper(pts[i + 1]);
      doc.line(x1, y1, x2, y2);
    }
    if (close && pts.length > 2) {
      const [x1, y1] = toPaper(pts[pts.length - 1]);
      const [x2, y2] = toPaper(pts[0]);
      doc.line(x1, y1, x2, y2);
    }
    void fill;
  };

  // Draw objects in clean architectural hierarchy
  for (const obj of floorObjs) {
    if (obj.type === "room") {
      doc.setDrawColor(34, 140, 80);
      doc.setLineWidth(0.2);
      drawPoly(obj.points, true);
      const [cx, cy] = toPaper(polygonCentroid(obj.points));
      doc.setFontSize(8);
      doc.setTextColor(20, 30, 45);
      doc.text(obj.label, cx, cy - 1.5, { align: "center" });
      doc.setFontSize(6.5);
      doc.setTextColor(40, 120, 70);
      doc.text(
        formatArea(polygonArea(obj.points), project.settings.unit),
        cx,
        cy + 2.5,
        { align: "center" }
      );
    } else if (obj.type === "wall") {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.45);
      drawPoly(getWallCorners(obj), true);
    } else if (obj.type === "rectangle") {
      doc.setDrawColor(70, 85, 105);
      doc.setLineWidth(0.25);
      drawPoly(getRectangleCorners(obj), true);
    } else if (obj.type === "line") {
      doc.setDrawColor(70, 85, 105);
      doc.setLineWidth(0.25);
      const [x1, y1] = toPaper({ x: obj.x1, y: obj.y1 });
      const [x2, y2] = toPaper({ x: obj.x2, y: obj.y2 });
      doc.line(x1, y1, x2, y2);
    } else if (obj.type === "circle") {
      doc.setDrawColor(70, 85, 105);
      doc.setLineWidth(0.25);
      const [cx, cy] = toPaper({ x: obj.cx, y: obj.cy });
      doc.circle(cx, cy, obj.radius * scaleMmToPaper);
    } else if (obj.type === "column") {
      doc.setDrawColor(50, 60, 75);
      doc.setLineWidth(0.35);
      if (obj.shape === "circular") {
        const [cx, cy] = toPaper({ x: obj.cx, y: obj.cy });
        doc.circle(cx, cy, (obj.width / 2) * scaleMmToPaper);
      } else {
        drawPoly(getColumnCorners(obj), true);
      }
    } else if (obj.type === "beam") {
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.2);
      drawPoly(getBeamCorners(obj), true);
    } else if (obj.type === "staircase") {
      doc.setDrawColor(109, 40, 217);
      doc.setLineWidth(0.3);
      drawPoly(getStaircaseCorners(obj), true);
    } else if (obj.type === "furniture") {
      doc.setDrawColor(180, 110, 20);
      doc.setLineWidth(0.25);
      drawPoly(getFurnitureCorners(obj), true);
      const [cx, cy] = toPaper({ x: obj.cx, y: obj.cy });
      doc.setFontSize(5.5);
      doc.setTextColor(120, 70, 20);
      doc.text(obj.name.slice(0, 16), cx, cy, { align: "center" });
    } else if (obj.type === "dimension") {
      doc.setDrawColor(2, 132, 199);
      doc.setLineWidth(0.2);
      const { p1, p2, d1, d2, length } = getDimensionLineEndpoints(obj);
      const [px1, py1] = toPaper(p1);
      const [px2, py2] = toPaper(p2);
      const [dx1, dy1] = toPaper(d1);
      const [dx2, dy2] = toPaper(d2);
      doc.line(px1, py1, dx1, dy1);
      doc.line(px2, py2, dx2, dy2);
      doc.line(dx1, dy1, dx2, dy2);
      doc.setFontSize(6.5);
      doc.setTextColor(2, 132, 199);
      doc.text(
        formatDimension(length, project.settings.unit),
        (dx1 + dx2) / 2,
        (dy1 + dy2) / 2 - 1,
        { align: "center" }
      );
    }
  }

  // Scale Bar at bottom-left of drawing region
  const barWorldMm = 3000;
  const barPaperMm = barWorldMm * scaleMmToPaper;
  const sbX = drawX + 4;
  const sbY = pageH - margin - 8;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(sbX, sbY, sbX + barPaperMm, sbY);
  doc.line(sbX, sbY - 2, sbX, sbY + 1);
  doc.line(sbX + barPaperMm, sbY - 2, sbX + barPaperMm, sbY + 1);
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Scale Bar: ${formatDimension(barWorldMm, project.settings.unit)}`,
    sbX,
    sbY - 3
  );

  // Right Sidebar: Room Schedule, Legend, and Title Block
  let curY = margin + 8;
  const colX = panelX + 5;

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("ROOM SCHEDULE", colX, curY);
  curY += 5;

  const rooms = floorObjs.filter((o): o is RoomObject => o.type === "room");
  doc.setFontSize(7);
  if (rooms.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text("No rooms defined on this floor.", colX, curY);
    curY += 6;
  } else {
    for (const r of rooms.slice(0, 12)) {
      doc.setTextColor(15, 23, 42);
      doc.text(r.label.slice(0, 18), colX, curY);
      doc.setTextColor(80, 95, 115);
      doc.text(ROOM_CATEGORY_LABELS[r.roomType], colX + 32, curY);
      doc.text(
        formatArea(polygonArea(r.points), project.settings.unit),
        panelX + sidebarW - 5,
        curY,
        { align: "right" }
      );
      curY += 4.8;
    }
  }

  // Legend
  curY = Math.max(curY + 8, 135);
  doc.setDrawColor(200, 210, 220);
  doc.line(panelX, curY - 4, pageW - margin, curY - 4);
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text("LEGEND", colX, curY);
  curY += 6;

  const legendItems: Array<[string, [number, number, number]]> = [
    ["Structural / Exterior Wall", [15, 23, 42]],
    ["Room Boundary & Area", [34, 140, 80]],
    ["Dimension Line", [2, 132, 199]],
    ["Furniture & Fixtures", [180, 110, 20]],
    ["Staircase", [109, 40, 217]],
  ];
  doc.setFontSize(7.5);
  for (const [label, [r, g, b]] of legendItems) {
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(0.7);
    doc.line(colX, curY - 1.2, colX + 8, curY - 1.2);
    doc.setTextColor(30, 41, 59);
    doc.text(label, colX + 11, curY);
    curY += 5.5;
  }

  // Title Block (Bottom Right)
  const tbY = pageH - margin - 62;
  doc.setDrawColor(40, 50, 65);
  doc.setLineWidth(0.5);
  doc.line(panelX, tbY, pageW - margin, tbY);

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("HOUSECRAFT STUDIO", colX, tbY + 7);

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(project.name.slice(0, 28), colX, tbY + 15);

  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const scaleRatio = Math.max(1, Math.round(1 / scaleMmToPaper));
  doc.text(`Floor: ${floor.name}`, colX, tbY + 24);
  doc.text(
    `Floor Elevation: ${formatDimension(floor.elevationMm, project.settings.unit)}`,
    colX,
    tbY + 30
  );
  doc.text(`Approx Scale: 1 : ${scaleRatio}`, colX, tbY + 36);
  doc.text(`Units: ${project.settings.unit}`, colX, tbY + 42);
  doc.text(
    `Date: ${new Date().toLocaleDateString()}`,
    colX,
    tbY + 48
  );
  doc.text(
    `Objects: ${floorObjs.length}`,
    colX,
    tbY + 54
  );

  return doc;
}
