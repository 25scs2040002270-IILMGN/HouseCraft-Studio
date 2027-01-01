"use client";

import React from "react";
import { Grid, Magnet, Move } from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import { formatDimension } from "@/engine/units";
import { zoomToPercent } from "@/engine/coordinates";
import type { ToolType, Unit } from "@/types/cad";

const TOOL_HINTS: Record<ToolType, string> = {
  select: "Click to select, Shift+Click multi-select, drag empty space for marquee",
  pan: "Drag canvas to pan, or hold Middle Mouse / Space anywhere",
  eraser: "Click any object to remove it",
  line: "Click start point, then click endpoint or type length + Enter",
  wall: "Click wall start, then click end or type length (e.g. 12ft) + Enter",
  rectangle: "Click first corner, then opposite corner or type W x H + Enter",
  circle: "Click center point, then drag radius or type radius + Enter",
  polyline: "Click vertices, double-click or press Enter to finish",
  dimension: "Click two points to place an architectural dimension line",
  measure: "Click two points to measure distance without modifying drawing",
  room: "Click room corners (3+ points), double-click or Enter to compute area",
  door: "Hover over any wall and click to attach a Door opening",
  window: "Hover over any wall and click to attach a Window opening",
  column: "Click on canvas to place a structural Column",
  beam: "Click beam start, then endpoint or type length + Enter",
  slab: "Click slab corners (3+ points), double-click or Enter to finish",
  balcony: "Click balcony corners (3+ points), double-click or Enter to finish",
  ceiling: "Click ceiling corners (3+ points), double-click or Enter to finish",
  staircase: "Click to place a configurable Staircase",
  roof: "Click roof perimeter corners (3+ points), double-click or Enter to finish",
  "wall-split": "Click anywhere along a wall to split it into 2 connected segments",
  "wall-trim": "Click the overhanging end of an intersecting wall to trim it",
  "wall-extend": "Click near the end of a wall to extend it to an intersecting wall",
  "wall-offset": "Click on either side of a wall to create an offset parallel wall",
  furniture: "Click inside the plan to place selected 3D furniture (or drag from Library)",
  light: "Click on the plan to place an indoor/outdoor 3D light source",
  mep: "Click to place MEP fixture, or click multi-point run & double-click for pipes/ducts/conduits",
};

const UNITS: Unit[] = ["ft", "in", "mm", "cm", "m"];

export function BottomStatusBar() {
  const cursorWorld = useCadStore((s) => s.cursorWorld);
  const activeSnap = useCadStore((s) => s.activeSnap);
  const settings = useCadStore((s) => s.settings);
  const activeTool = useCadStore((s) => s.activeTool);
  const viewport = useCadStore((s) => s.viewport);
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);

  const setUnit = useCadStore((s) => s.setUnit);
  const updateSettings = useCadStore((s) => s.updateSettings);
  const updateSnapSettings = useCadStore((s) => s.updateSnapSettings);
  const resetZoom = useCadStore((s) => s.resetZoom);

  const zoomPercent = zoomToPercent(viewport.zoom);
  const activeFloor = floors.find((f) => f.id === activeFloorId);

  return (
    <footer className="h-8 shrink-0 bg-cad-panel border-t border-cad-border px-3 flex items-center justify-between gap-3 text-[11px] select-none z-20">
      {/* Left: Coordinates & Active Tool */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="flex items-center gap-2 font-mono-tabular bg-cad-bg border border-cad-border rounded px-2 py-0.5 text-cad-text shrink-0"
          data-testid="status-coords"
        >
          <span className="text-cad-muted">X:</span>
          <span className="min-w-[64px]">
            {formatDimension(cursorWorld.x, settings.unit)}
          </span>
          <span className="text-cad-muted">Y:</span>
          <span className="min-w-[64px]">
            {formatDimension(cursorWorld.y, settings.unit)}
          </span>
          {activeSnap.type && (
            <span className="ml-1 px-1 rounded bg-amber-500/20 text-amber-300 text-[10px] uppercase">
              {activeSnap.type}
            </span>
          )}
        </div>

        {activeFloor && (
          <span className="hidden md:inline px-1.5 py-0.5 rounded bg-cad-bg border border-cad-border text-[10px] text-cad-muted shrink-0">
            {activeFloor.name} ({formatDimension(activeFloor.elevationMm, settings.unit)})
          </span>
        )}

        <div className="hidden lg:flex items-center gap-1.5 text-cad-muted truncate">
          <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-medium uppercase text-[10px] shrink-0">
            {activeTool}
          </span>
          <span className="truncate">{TOOL_HINTS[activeTool]}</span>
        </div>
      </div>

      {/* Right: Units, Grid, Snap, Ortho, Zoom */}
      <div className="flex items-center gap-2 shrink-0">
        <label className="flex items-center gap-1 text-cad-muted">
          <span className="hidden sm:inline">Units:</span>
          <select
            aria-label="Drawing Unit"
            value={settings.unit}
            onChange={(e) => setUnit(e.target.value as Unit)}
            className="bg-cad-bg border border-cad-border rounded px-1.5 py-0.5 text-cad-text font-mono-tabular text-[11px] focus:outline-none focus:border-sky-500"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => updateSettings({ showGrid: !settings.showGrid })}
          title={`Toggle Grid (Spacing: ${formatDimension(
            settings.gridSpacingMm,
            settings.unit
          )})`}
          className={`flex items-center gap-1 px-2 py-0.5 rounded border transition-colors ${
            settings.showGrid
              ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
              : "bg-cad-bg border-cad-border text-cad-muted hover:text-cad-text"
          }`}
        >
          <Grid className="w-3 h-3" />
          <span>Grid</span>
        </button>

        <button
          type="button"
          onClick={() =>
            updateSettings({ orthoEnabled: !settings.orthoEnabled })
          }
          title="Toggle Orthogonal Lock (F8)"
          className={`flex items-center gap-1 px-2 py-0.5 rounded border transition-colors ${
            settings.orthoEnabled
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
              : "bg-cad-bg border-cad-border text-cad-muted hover:text-cad-text"
          }`}
        >
          <Move className="w-3 h-3" />
          <span>Ortho</span>
        </button>

        <div className="flex items-center bg-cad-bg border border-cad-border rounded overflow-hidden">
          <button
            type="button"
            onClick={() =>
              updateSnapSettings({ enabled: !settings.snap.enabled })
            }
            title="Toggle All Snapping"
            className={`flex items-center gap-1 px-2 py-0.5 transition-colors ${
              settings.snap.enabled
                ? "bg-amber-500/20 text-amber-300"
                : "text-cad-muted hover:text-cad-text"
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>Snap</span>
          </button>
          <div className="hidden md:flex items-center border-l border-cad-border">
            {(
              [
                ["grid", "GRD"],
                ["endpoint", "END"],
                ["midpoint", "MID"],
                ["intersection", "INT"],
                ["object", "OBJ"],
              ] as const
            ).map(([key, label]) => {
              const active = settings.snap.enabled && settings.snap[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    updateSnapSettings({ [key]: !settings.snap[key] })
                  }
                  title={`Toggle ${key} snap`}
                  className={`px-1.5 py-0.5 text-[10px] font-mono-tabular border-l border-cad-border first:border-l-0 transition-colors ${
                    active
                      ? "text-amber-300 bg-amber-500/10"
                      : "text-cad-muted hover:text-cad-text"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={resetZoom}
          title="Click to reset zoom to 100%"
          className="px-2 py-0.5 rounded bg-cad-bg border border-cad-border font-mono-tabular text-cad-text hover:border-cad-borderBright"
        >
          {zoomPercent}%
        </button>
      </div>
    </footer>
  );
}
