"use client";

import React from "react";
import {
  Building2,
  Calculator,
  Compass,
  Download,
  FilePlus2,
  FolderOpen,
  Maximize2,
  Redo2,
  Save,
  ScanSearch,
  Settings,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import { zoomToPercent } from "@/engine/coordinates";

export function TopToolbar() {
  const projectName = useCadStore((s) => s.projectName);
  const isDirty = useCadStore((s) => s.isDirty);
  const viewMode = useCadStore((s) => s.viewMode);
  const viewport = useCadStore((s) => s.viewport);
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const canUndo = useCadStore((s) => s.history.past.length > 0);
  const canRedo = useCadStore((s) => s.history.future.length > 0);

  const newProject = useCadStore((s) => s.newProject);
  const saveProject = useCadStore((s) => s.saveProject);
  const undo = useCadStore((s) => s.undo);
  const redo = useCadStore((s) => s.redo);
  const zoomBy = useCadStore((s) => s.zoomBy);
  const resetZoom = useCadStore((s) => s.resetZoom);
  const zoomToFit = useCadStore((s) => s.zoomToFit);
  const setViewMode = useCadStore((s) => s.setViewMode);
  const switchFloor = useCadStore((s) => s.switchFloor);
  const setRightPanelTab = useCadStore((s) => s.setRightPanelTab);
  const detectRoomsOnActiveFloor = useCadStore(
    (s) => s.detectRoomsOnActiveFloor
  );
  const setActiveModal = useCadStore((s) => s.setActiveModal);

  const zoomPercent = zoomToPercent(viewport.zoom);
  const sortedFloors = [...floors].sort((a, b) => b.order - a.order);

  return (
    <header className="h-12 shrink-0 bg-cad-panel border-b border-cad-border px-3 flex items-center justify-between gap-2 select-none z-20 overflow-x-auto">
      {/* Left: Brand & File Actions */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-2 pr-2.5 border-r border-cad-border">
          <div className="w-7 h-7 rounded bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400">
            <Compass className="w-4 h-4" />
          </div>
          <div className="leading-tight hidden xl:block">
            <div className="text-xs font-semibold tracking-wide text-cad-text">
              HouseCraft Studio
            </div>
            <div className="text-[10px] text-cad-muted uppercase tracking-wider">
              Architectural BIM/CAD
            </div>
          </div>
        </div>

        {/* Project Name Pill */}
        <button
          onClick={() => setActiveModal("projects")}
          title="Open Project Manager"
          className="flex items-center gap-1.5 px-2 py-1 rounded bg-cad-panelAlt hover:bg-[#1f2937] border border-cad-border text-xs font-medium text-cad-text max-w-[165px] truncate transition-colors"
        >
          <span className="truncate">{projectName}</span>
          {isDirty && (
            <span
              className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
              title="Unsaved changes"
            />
          )}
        </button>

        {/* File Operations */}
        <div className="flex items-center gap-0.5 pl-0.5">
          <ToolbarButton
            onClick={() => newProject(undefined, undefined, false)}
            title="New Blank Project"
            icon={<FilePlus2 className="w-3.5 h-3.5" />}
            label="New"
          />
          <ToolbarButton
            onClick={() => setActiveModal("projects")}
            title="Open / Manage Local Projects"
            icon={<FolderOpen className="w-3.5 h-3.5" />}
            label="Open"
          />
          <ToolbarButton
            onClick={() => saveProject()}
            title="Save Project Locally (Ctrl+S)"
            icon={<Save className="w-3.5 h-3.5" />}
            label="Save"
            highlight={isDirty}
          />
          <ToolbarButton
            onClick={() => setActiveModal("export")}
            title="Export / Import JSON or SVG"
            icon={<Download className="w-3.5 h-3.5" />}
            label="Export"
          />
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 pl-1.5 border-l border-cad-border">
          <ToolbarButton
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            icon={<Undo2 className="w-3.5 h-3.5" />}
          />
          <ToolbarButton
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            icon={<Redo2 className="w-3.5 h-3.5" />}
          />
        </div>

        {/* Active Floor Switcher + Room Detection */}
        <div className="flex items-center gap-1.5 pl-2 border-l border-cad-border">
          <div className="flex items-center gap-1 bg-cad-panelAlt border border-cad-border rounded px-1.5 py-0.5">
            <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <select
              aria-label="Active Building Floor"
              value={activeFloorId}
              onChange={(e) => switchFloor(e.target.value)}
              className="bg-transparent text-xs text-cad-text focus:outline-none max-w-[130px]"
            >
              {sortedFloors.map((f) => (
                <option key={f.id} value={f.id} className="bg-cad-panel">
                  {f.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setRightPanelTab("floors")}
              title="Open Multi-Floor Manager"
              className="text-[10px] px-1 py-0.5 rounded bg-cad-bg hover:bg-[#232e3e] text-cad-muted hover:text-sky-300 border border-cad-border"
            >
              Floors
            </button>
          </div>

          <ToolbarButton
            onClick={() => detectRoomsOnActiveFloor()}
            title="Auto-Detect Enclosed Rooms from Connected Walls"
            icon={<ScanSearch className="w-3.5 h-3.5 text-emerald-400" />}
            label="Detect Rooms"
          />
          <ToolbarButton
            onClick={() => setActiveModal("bom")}
            title="View Bill of Materials & Cost Estimation"
            icon={<Calculator className="w-3.5 h-3.5 text-amber-400" />}
            label="BOM / Cost"
          />
        </div>
      </div>

      {/* Right: Zoom, 2D / Split / 3D View Mode, Settings */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Zoom Controls */}
        <div className="flex items-center bg-cad-panelAlt border border-cad-border rounded overflow-hidden">
          <button
            onClick={() => zoomBy(0.8)}
            title="Zoom Out"
            className="p-1.5 hover:bg-[#232e3e] text-cad-muted hover:text-cad-text transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={resetZoom}
            title="Reset Zoom to 100%"
            className="px-2 py-1 text-[11px] font-mono-tabular text-cad-text hover:bg-[#232e3e] border-x border-cad-border min-w-[50px] text-center"
          >
            {zoomPercent}%
          </button>
          <button
            onClick={() => zoomBy(1.25)}
            title="Zoom In"
            className="p-1.5 hover:bg-[#232e3e] text-cad-muted hover:text-cad-text transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={zoomToFit}
            title="Zoom to Fit Drawing"
            className="p-1.5 hover:bg-[#232e3e] text-cad-muted hover:text-cad-text border-l border-cad-border transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 2D / Split / 3D View Selector */}
        <div
          className="flex items-center bg-cad-panelAlt border border-cad-border rounded p-0.5"
          role="group"
          aria-label="View Mode Selector"
        >
          {(
            [
              ["2d", "2D Plan"],
              ["split", "Split 2D/3D"],
              ["3d", "3D View"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                viewMode === mode
                  ? "bg-sky-500 text-slate-950 font-semibold"
                  : "text-cad-muted hover:text-cad-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Project Settings */}
        <ToolbarButton
          onClick={() => setActiveModal("settings")}
          title="Project & Grid Settings"
          icon={<Settings className="w-3.5 h-3.5" />}
          label="Settings"
        />
      </div>
    </header>
  );
}

function ToolbarButton({
  onClick,
  icon,
  label,
  title,
  disabled,
  highlight,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label?: string;
  title: string;
  disabled?: boolean;
  highlight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-medium border transition-colors ${
        disabled
          ? "opacity-35 cursor-not-allowed border-transparent text-cad-muted"
          : highlight
          ? "bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25"
          : "bg-transparent border-transparent hover:bg-cad-panelAlt hover:border-cad-border text-cad-muted hover:text-cad-text"
      }`}
    >
      {icon}
      {label && <span className="hidden 2xl:inline">{label}</span>}
    </button>
  );
}
