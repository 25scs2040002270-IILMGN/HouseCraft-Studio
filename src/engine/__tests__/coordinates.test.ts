import { describe, expect, it } from "vitest";
import {
  computeRulerTicks,
  fitBoundsToViewport,
  panByScreenDelta,
  screenToWorld,
  worldToScreen,
  zoomAtScreenPoint,
} from "@/engine/coordinates";
import type { ViewportState } from "@/types/cad";

describe("Coordinate Transformations", () => {
  const viewport: ViewportState = {
    centerX: 1000,
    centerY: -500,
    zoom: 0.1, // 1 px = 10 mm
    width: 1000,
    height: 800,
  };

  it("maps viewport center to screen center and round-trips world <-> screen", () => {
    const centerScreen = worldToScreen({ x: 1000, y: -500 }, viewport);
    expect(centerScreen.x).toBeCloseTo(500, 6);
    expect(centerScreen.y).toBeCloseTo(400, 6);

    const worldPt = { x: 3657.6, y: 1219.2 };
    const screenPt = worldToScreen(worldPt, viewport);
    const back = screenToWorld(screenPt, viewport);
    expect(back.x).toBeCloseTo(worldPt.x, 6);
    expect(back.y).toBeCloseTo(worldPt.y, 6);
  });

  it("preserves world coordinate under cursor when zooming at a screen point", () => {
    const cursorScreen = { x: 720, y: 240 };
    const worldBefore = screenToWorld(cursorScreen, viewport);
    const zoomed = zoomAtScreenPoint(viewport, cursorScreen, 1.5);
    const worldAfter = screenToWorld(cursorScreen, zoomed);

    expect(zoomed.zoom).toBeCloseTo(0.15, 6);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 5);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 5);
  });

  it("pans accurately by screen pixel delta", () => {
    const panned = panByScreenDelta(viewport, 100, -50);
    // Moving mouse right (+100px) shifts world center left by 100 / 0.1 = 1000mm
    expect(panned.centerX).toBeCloseTo(0, 6);
    expect(panned.centerY).toBeCloseTo(0, 6);
  });

  it("fits world bounds inside viewport with padding", () => {
    const fitted = fitBoundsToViewport(
      { minX: 0, minY: 0, maxX: 6000, maxY: 4000, width: 6000, height: 4000, cx: 3000, cy: 2000 },
      1000,
      800,
      100
    );
    expect(fitted.centerX).toBeCloseTo(3000, 5);
    expect(fitted.centerY).toBeCloseTo(2000, 5);
    expect(fitted.zoom).toBeCloseTo(Math.min(800 / 6000, 600 / 4000), 6);
  });

  it("computes ruler ticks with monotonically increasing positions", () => {
    const ticks = computeRulerTicks("x", viewport, "ft", 75);
    expect(ticks.length).toBeGreaterThan(3);
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i].worldPosMm).toBeGreaterThan(ticks[i - 1].worldPosMm);
    }
  });
});
