import type { BoundingBox, Point2D, Unit, ViewportState } from "@/types/cad";
import { MM_PER_UNIT, fromMillimetres } from "@/engine/units";

export const MIN_ZOOM = 0.002; // px per mm (e.g. 2px = 1m)
export const MAX_ZOOM = 5.0; // px per mm (e.g. 5px = 1mm)

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function worldToScreen(
  point: Point2D,
  viewport: ViewportState
): Point2D {
  return {
    x: (point.x - viewport.centerX) * viewport.zoom + viewport.width / 2,
    y: (point.y - viewport.centerY) * viewport.zoom + viewport.height / 2,
  };
}

export function screenToWorld(
  screenPoint: Point2D,
  viewport: ViewportState
): Point2D {
  return {
    x: (screenPoint.x - viewport.width / 2) / viewport.zoom + viewport.centerX,
    y: (screenPoint.y - viewport.height / 2) / viewport.zoom + viewport.centerY,
  };
}

export function zoomAtScreenPoint(
  viewport: ViewportState,
  screenPoint: Point2D,
  zoomFactor: number
): ViewportState {
  const nextZoom = clampZoom(viewport.zoom * zoomFactor);
  if (nextZoom === viewport.zoom) return viewport;

  const worldBefore = screenToWorld(screenPoint, viewport);
  const nextCenterX =
    worldBefore.x - (screenPoint.x - viewport.width / 2) / nextZoom;
  const nextCenterY =
    worldBefore.y - (screenPoint.y - viewport.height / 2) / nextZoom;

  return {
    ...viewport,
    zoom: nextZoom,
    centerX: nextCenterX,
    centerY: nextCenterY,
  };
}

export function panByScreenDelta(
  viewport: ViewportState,
  dxPx: number,
  dyPx: number
): ViewportState {
  return {
    ...viewport,
    centerX: viewport.centerX - dxPx / viewport.zoom,
    centerY: viewport.centerY - dyPx / viewport.zoom,
  };
}

export function fitBoundsToViewport(
  bounds: BoundingBox,
  viewportWidth: number,
  viewportHeight: number,
  paddingPx = 80
): ViewportState {
  const availW = Math.max(100, viewportWidth - paddingPx * 2);
  const availH = Math.max(100, viewportHeight - paddingPx * 2);
  const bw = Math.max(bounds.width, 500);
  const bh = Math.max(bounds.height, 500);

  const zoom = clampZoom(Math.min(availW / bw, availH / bh));
  return {
    centerX: bounds.cx,
    centerY: bounds.cy,
    zoom,
    width: viewportWidth,
    height: viewportHeight,
  };
}

export function getViewportWorldBounds(viewport: ViewportState): BoundingBox {
  const topLeft = screenToWorld({ x: 0, y: 0 }, viewport);
  const bottomRight = screenToWorld(
    { x: viewport.width, y: viewport.height },
    viewport
  );
  return {
    minX: topLeft.x,
    minY: topLeft.y,
    maxX: bottomRight.x,
    maxY: bottomRight.y,
    width: bottomRight.x - topLeft.x,
    height: bottomRight.y - topLeft.y,
    cx: viewport.centerX,
    cy: viewport.centerY,
  };
}

export interface RulerTick {
  worldPosMm: number;
  screenPosPx: number;
  label: string;
  major: boolean;
}

/**
 * Computes readable ruler ticks in the active unit for an axis.
 */
export function computeRulerTicks(
  axis: "x" | "y",
  viewport: ViewportState,
  unit: Unit,
  minPixelSpacing = 70
): RulerTick[] {
  const lengthPx = axis === "x" ? viewport.width : viewport.height;
  if (lengthPx <= 0 || viewport.zoom <= 0) return [];

  const startWorldMm =
    axis === "x"
      ? viewport.centerX - viewport.width / 2 / viewport.zoom
      : viewport.centerY - viewport.height / 2 / viewport.zoom;
  const endWorldMm =
    axis === "x"
      ? viewport.centerX + viewport.width / 2 / viewport.zoom
      : viewport.centerY + viewport.height / 2 / viewport.zoom;

  const minWorldMm = minPixelSpacing / viewport.zoom;
  const minUnits = minWorldMm / MM_PER_UNIT[unit];

  // Nice step progression: 1, 2, 5 * 10^n (with 12 for inches/feet friendliness)
  const exp = Math.floor(Math.log10(Math.max(minUnits, 1e-6)));
  const base = Math.pow(10, exp);
  const candidates = [1, 2, 5, 10, 20, 50].map((m) => m * base);
  const majorStepUnits =
    candidates.find((c) => c >= minUnits) ?? candidates[candidates.length - 1];
  const majorStepMm = majorStepUnits * MM_PER_UNIT[unit];
  const minorStepMm = majorStepMm / 5;

  const firstMinor = Math.floor(startWorldMm / minorStepMm) * minorStepMm;
  const ticks: RulerTick[] = [];

  const maxTicks = 400;
  let count = 0;
  for (
    let pos = firstMinor;
    pos <= endWorldMm + minorStepMm * 0.5 && count < maxTicks;
    pos += minorStepMm, count++
  ) {
    const ratioToMajor = Math.abs(pos / majorStepMm - Math.round(pos / majorStepMm));
    const major = ratioToMajor < 1e-4;
    const screenPosPx =
      axis === "x"
        ? (pos - viewport.centerX) * viewport.zoom + viewport.width / 2
        : (pos - viewport.centerY) * viewport.zoom + viewport.height / 2;

    if (screenPosPx < -20 || screenPosPx > lengthPx + 20) continue;

    const unitVal = fromMillimetres(pos, unit);
    const cleanVal = Math.abs(unitVal) < 1e-6 ? 0 : unitVal;
    const label = major
      ? Number.isInteger(Number(cleanVal.toFixed(2)))
        ? String(Math.round(cleanVal))
        : cleanVal.toFixed(1)
      : "";

    ticks.push({
      worldPosMm: pos,
      screenPosPx,
      label,
      major,
    });
  }

  return ticks;
}

/**
 * Zoom percentage relative to a comfortable 1:100 architectural screen scale
 * where 0.08 px/mm = 100% (1m = 80px on screen).
 */
export const BASE_ZOOM_PX_PER_MM = 0.08;

export function zoomToPercent(zoom: number): number {
  return Math.round((zoom / BASE_ZOOM_PX_PER_MM) * 100);
}
