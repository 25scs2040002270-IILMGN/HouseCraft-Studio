"use client";

import React, { useEffect, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  AlertTriangle,
  Building2,
  Calculator,
  Copy,
  Eye,
  EyeOff,
  Files,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Info,
  Layers,
  Lock,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Sunset,
  Trash2,
  Ungroup,
  Unlock,
} from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import { ROOM_CATEGORY_LABELS } from "@/engine/defaults";
import {
  MATERIAL_PRESETS,
  presetToMaterialSpec,
} from "@/engine/materials";
import { computeObjectBomInfo } from "@/engine/bom";
import {
  detectObjectCollisions,
  distance,
  findContainingRoom,
  getObjectArea,
  getObjectBoundingBox,
  getObjectPrimaryLength,
  mergeBoundingBoxes,
  rotateObject,
  translateObject,
} from "@/engine/geometry";
import {
  formatArea,
  formatDimension,
  formatDimensionValue,
  parseDimensionInput,
} from "@/engine/units";
import type {
  CadObject,
  DoorStyle,
  DoorSwing,
  FloorFinish,
  FloorLevelKind,
  FurnitureMountType,
  LightKind,
  LightObject,
  MaterialSpec,
  RenderQuality,
  RoofMaterial,
  RoofType,
  RoomCategory,
  SlabKind,
  StaircaseType,
  StructuralMaterial,
  TexturePatternType,
  Unit,
  WallAlignment,
  WallMaterial,
  WallObject,
  WindowStyle,
} from "@/types/cad";

const STROKE_PRESETS = [
  "#e2e8f0",
  "#cbd5e1",
  "#38bdf8",
  "#22c55e",
  "#f59e0b",
  "#f87171",
  "#a78bfa",
];

export function RightPropertiesPanel() {
  const rightPanelTab = useCadStore((s) => s.rightPanelTab);
  const setRightPanelTab = useCadStore((s) => s.setRightPanelTab);
  const objects = useCadStore((s) => s.history.present);
  const selectedIds = useCadStore((s) => s.selectedIds);
  const layers = useCadStore((s) => s.layers);
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);

  return (
    <aside className="w-72 shrink-0 bg-cad-panel border-l border-cad-border flex flex-col select-none z-10 overflow-hidden">
      {/* Tabs Header */}
      <div className="grid grid-cols-4 border-b border-cad-border bg-cad-panelAlt/60 shrink-0">
        <TabButton
          active={rightPanelTab === "properties"}
          onClick={() => setRightPanelTab("properties")}
          icon={<SlidersHorizontal className="w-3 h-3" />}
          label="Props"
        />
        <TabButton
          active={rightPanelTab === "layers"}
          onClick={() => setRightPanelTab("layers")}
          icon={<Layers className="w-3 h-3" />}
          label="Layers"
        />
        <TabButton
          active={rightPanelTab === "floors"}
          onClick={() => setRightPanelTab("floors")}
          icon={<Building2 className="w-3 h-3" />}
          label="Floors"
        />
        <TabButton
          active={rightPanelTab === "lighting"}
          onClick={() => setRightPanelTab("lighting")}
          icon={<Sun className="w-3 h-3" />}
          label="Light"
        />
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto">
        {rightPanelTab === "properties" && (
          <PropertiesTab
            objects={objects}
            selectedIds={selectedIds}
            layers={layers}
            activeFloorId={activeFloorId}
          />
        )}
        {rightPanelTab === "layers" && <LayersTab />}
        {rightPanelTab === "floors" && <FloorsTab />}
        {rightPanelTab === "lighting" && <LightingTab />}
      </div>
    </aside>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`py-2 px-1.5 flex items-center justify-center gap-1 text-[11px] font-medium border-b-2 transition-colors ${
        active
          ? "border-sky-400 text-sky-300 bg-cad-panel"
          : "border-transparent text-cad-muted hover:text-cad-text"
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

function PropertiesTab({
  objects,
  selectedIds,
  layers,
  activeFloorId,
}: {
  objects: CadObject[];
  selectedIds: string[];
  layers: ReturnType<typeof useCadStore.getState>["layers"];
  activeFloorId: string;
}) {
  const settings = useCadStore((s) => s.settings);
  const updateSettings = useCadStore((s) => s.updateSettings);
  const setActiveModal = useCadStore((s) => s.setActiveModal);
  const updateObject = useCadStore((s) => s.updateObject);
  const duplicateSelected = useCadStore((s) => s.duplicateSelected);
  const copySelected = useCadStore((s) => s.copySelected);
  const rotateSelected = useCadStore((s) => s.rotateSelected);
  const mirrorSelected = useCadStore((s) => s.mirrorSelected);
  const alignSelected = useCadStore((s) => s.alignSelected);
  const groupSelected = useCadStore((s) => s.groupSelected);
  const ungroupSelected = useCadStore((s) => s.ungroupSelected);
  const joinSelectedWalls = useCadStore((s) => s.joinSelectedWalls);
  const deleteSelected = useCadStore((s) => s.deleteSelected);

  const selectedObjects = objects.filter((o) => selectedIds.includes(o.id));
  const unit = settings.unit;

  if (selectedObjects.length === 0) {
    const floorObjs = objects.filter((o) => o.floorId === activeFloorId);
    const wallLengthMm = floorObjs
      .filter((o): o is WallObject => o.type === "wall")
      .reduce(
        (acc, w) => acc + distance({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }),
        0
      );
    const totalRoomAreaSqMm = floorObjs
      .filter((o) => o.type === "room")
      .reduce((acc, r) => acc + (getObjectArea(r) ?? 0), 0);

    return (
      <div className="p-3 space-y-4 text-xs">
        <div className="rounded bg-cad-panelAlt border border-cad-border p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-cad-muted font-medium">
            <Info className="w-3.5 h-3.5 text-sky-400" />
            <span>Active Floor Summary</span>
          </div>
          <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
            <span className="text-cad-muted">Floor Objects</span>
            <span className="font-mono-tabular text-right text-cad-text">
              {floorObjs.length}
            </span>
            <span className="text-cad-muted">Total Building</span>
            <span className="font-mono-tabular text-right text-cad-text">
              {objects.length}
            </span>
            <span className="text-cad-muted">Total Walls</span>
            <span className="font-mono-tabular text-right text-cad-text">
              {formatDimension(wallLengthMm, unit)}
            </span>
            <span className="text-cad-muted">Floor Area</span>
            <span className="font-mono-tabular text-right text-emerald-400">
              {formatArea(totalRoomAreaSqMm, unit)}
            </span>
            <span className="text-cad-muted">Grid Spacing</span>
            <span className="font-mono-tabular text-right text-cad-text">
              {formatDimension(settings.gridSpacingMm, unit)}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-cad-muted">
            Quick Shortcuts
          </div>
          <div className="space-y-1 text-[11px] text-cad-muted">
            <ShortcutRow keys="Type + Enter" desc="Exact length while drawing" />
            <ShortcutRow keys="Shift" desc="Ortho lock / multi-select" />
            <ShortcutRow keys="Space + Drag" desc="Pan viewport" />
            <ShortcutRow keys="Scroll" desc="Zoom toward cursor" />
            <ShortcutRow keys="Ctrl+Z / Y" desc="Undo / Redo" />
            <ShortcutRow keys="Ctrl+C / V" desc="Copy / Paste" />
            <ShortcutRow keys="Ctrl+S" desc="Save locally" />
            <ShortcutRow keys="Del / Esc" desc="Delete / Cancel" />
          </div>
        </div>
      </div>
    );
  }

  if (selectedObjects.length > 1) {
    const merged = mergeBoundingBoxes(
      selectedObjects.map((o) => getObjectBoundingBox(o, objects))
    );
    const wallCount = selectedObjects.filter((o) => o.type === "wall").length;
    const hasGroup = selectedObjects.some((o) => Boolean(o.groupId));

    return (
      <div className="p-3 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-cad-text">Multi-Selection</span>
          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono-tabular text-[10px]">
            {selectedObjects.length} items
          </span>
        </div>

        {merged && (
          <Section title="Combined Bounds">
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-tabular">
              <span className="text-cad-muted">Center X</span>
              <span className="text-right">
                {formatDimension(merged.cx, unit)}
              </span>
              <span className="text-cad-muted">Center Y</span>
              <span className="text-right">
                {formatDimension(merged.cy, unit)}
              </span>
              <span className="text-cad-muted">Width</span>
              <span className="text-right">
                {formatDimension(merged.width, unit)}
              </span>
              <span className="text-cad-muted">Height</span>
              <span className="text-right">
                {formatDimension(merged.height, unit)}
              </span>
            </div>
          </Section>
        )}

        <Section title="Align Objects">
          <div className="grid grid-cols-6 gap-1">
            <IconBtn
              title="Align Left"
              onClick={() => alignSelected("left")}
              icon={<AlignStartVertical className="w-3.5 h-3.5" />}
            />
            <IconBtn
              title="Align Center X"
              onClick={() => alignSelected("center-x")}
              icon={<AlignCenterVertical className="w-3.5 h-3.5" />}
            />
            <IconBtn
              title="Align Right"
              onClick={() => alignSelected("right")}
              icon={<AlignEndVertical className="w-3.5 h-3.5" />}
            />
            <IconBtn
              title="Align Top"
              onClick={() => alignSelected("top")}
              icon={<AlignStartHorizontal className="w-3.5 h-3.5" />}
            />
            <IconBtn
              title="Align Middle Y"
              onClick={() => alignSelected("middle-y")}
              icon={<AlignCenterHorizontal className="w-3.5 h-3.5" />}
            />
            <IconBtn
              title="Align Bottom"
              onClick={() => alignSelected("bottom")}
              icon={<AlignEndHorizontal className="w-3.5 h-3.5" />}
            />
          </div>
        </Section>

        <Section title="Transform & Grouping">
          <div className="grid grid-cols-2 gap-1.5">
            <ActionBtn
              onClick={() => mirrorSelected("horizontal")}
              icon={<FlipHorizontal2 className="w-3.5 h-3.5" />}
              label="Mirror H"
            />
            <ActionBtn
              onClick={() => mirrorSelected("vertical")}
              icon={<FlipVertical2 className="w-3.5 h-3.5" />}
              label="Mirror V"
            />
            <ActionBtn
              onClick={groupSelected}
              icon={<Group className="w-3.5 h-3.5" />}
              label="Group"
            />
            {hasGroup && (
              <ActionBtn
                onClick={ungroupSelected}
                icon={<Ungroup className="w-3.5 h-3.5" />}
                label="Ungroup"
              />
            )}
            {wallCount === 2 && (
              <button
                type="button"
                onClick={() => joinSelectedWalls()}
                className="col-span-2 py-1.5 px-2 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-medium"
              >
                Join 2 Walls at Corner
              </button>
            )}
          </div>
        </Section>

        <div className="grid grid-cols-2 gap-1.5">
          <ActionBtn
            onClick={duplicateSelected}
            icon={<Files className="w-3.5 h-3.5" />}
            label="Duplicate"
          />
          <ActionBtn
            onClick={copySelected}
            icon={<Copy className="w-3.5 h-3.5" />}
            label="Copy"
          />
          <ActionBtn
            onClick={() => rotateSelected(90)}
            icon={<RotateCw className="w-3.5 h-3.5" />}
            label="Rotate 90°"
          />
          <button
            type="button"
            onClick={deleteSelected}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>
    );
  }

  const obj = selectedObjects[0];
  const bb = getObjectBoundingBox(obj, objects);
  const lengthMm = getObjectPrimaryLength(obj);
  const areaSqMm = getObjectArea(obj);
  const bomInfo = computeObjectBomInfo(obj, objects, settings.bomRates);
  const currency = settings.bomCurrency ?? "$";

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-cad-text truncate">{obj.name}</span>
        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] uppercase font-medium shrink-0">
          {obj.type}
        </span>
      </div>

      {/* Identity */}
      <Section title="Identity & Layer">
        <div className="space-y-2">
          <div>
            <label className="block text-[10px] text-cad-muted mb-1">
              Name
            </label>
            <input
              type="text"
              value={obj.name}
              onChange={(e) =>
                updateObject(obj.id, (prev) => ({
                  ...prev,
                  name: e.target.value,
                }))
              }
              className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-cad-muted mb-1">
                Layer
              </label>
              <select
                value={obj.layerId}
                onChange={(e) =>
                  updateObject(obj.id, (prev) => ({
                    ...prev,
                    layerId: e.target.value,
                  }))
                }
                className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
              >
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-1.5 py-1 text-xs text-cad-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={obj.locked}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) => ({
                      ...prev,
                      locked: e.target.checked,
                    }))
                  }
                />
                <span>Locked</span>
              </label>
            </div>
          </div>
        </div>
      </Section>

      {/* Position (for standalone objects) */}
      {obj.type !== "door" && obj.type !== "window" && (
        <Section title={`Position (${unit})`}>
          <div className="grid grid-cols-2 gap-2">
            <DimensionInputField
              label="Center X"
              valueMm={bb.cx}
              unit={unit}
              onCommit={(targetX) => {
                const dx = targetX - bb.cx;
                updateObject(obj.id, (prev) => translateObject(prev, dx, 0));
              }}
            />
            <DimensionInputField
              label="Center Y"
              valueMm={bb.cy}
              unit={unit}
              onCommit={(targetY) => {
                const dy = targetY - bb.cy;
                updateObject(obj.id, (prev) => translateObject(prev, 0, dy));
              }}
            />
          </div>
        </Section>
      )}

      {/* Object-Specific Dimensions & Architectural Properties */}
      <Section title={`Properties (${unit})`}>
        <div className="space-y-2">
          {obj.type === "rectangle" && (
            <div className="grid grid-cols-2 gap-2">
              <DimensionInputField
                label="Width"
                valueMm={obj.width}
                unit={unit}
                minMm={10}
                onCommit={(w) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "rectangle" ? { ...prev, width: w } : prev
                  )
                }
              />
              <DimensionInputField
                label="Height"
                valueMm={obj.height}
                unit={unit}
                minMm={10}
                onCommit={(h) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "rectangle" ? { ...prev, height: h } : prev
                  )
                }
              />
            </div>
          )}

          {obj.type === "circle" && (
            <div className="grid grid-cols-2 gap-2">
              <DimensionInputField
                label="Radius"
                valueMm={obj.radius}
                unit={unit}
                minMm={10}
                onCommit={(r) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "circle" ? { ...prev, radius: r } : prev
                  )
                }
              />
              <DimensionInputField
                label="Diameter"
                valueMm={obj.radius * 2}
                unit={unit}
                minMm={20}
                onCommit={(d) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "circle" ? { ...prev, radius: d / 2 } : prev
                  )
                }
              />
            </div>
          )}

          {(obj.type === "line" || obj.type === "wall" || obj.type === "beam") && (
            <DimensionInputField
              label="Length"
              valueMm={lengthMm ?? 0}
              unit={unit}
              minMm={10}
              onCommit={(newLen) => {
                updateObject(obj.id, (prev) => {
                  if (
                    prev.type !== "line" &&
                    prev.type !== "wall" &&
                    prev.type !== "beam"
                  )
                    return prev;
                  const curLen = distance(
                    { x: prev.x1, y: prev.y1 },
                    { x: prev.x2, y: prev.y2 }
                  );
                  const ux = curLen > 1e-6 ? (prev.x2 - prev.x1) / curLen : 1;
                  const uy = curLen > 1e-6 ? (prev.y2 - prev.y1) / curLen : 0;
                  return {
                    ...prev,
                    x2: prev.x1 + ux * newLen,
                    y2: prev.y1 + uy * newLen,
                  };
                });
              }}
            />
          )}

          {obj.type === "wall" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <DimensionInputField
                  label="Thickness"
                  valueMm={obj.thickness}
                  unit={unit}
                  minMm={30}
                  onCommit={(t) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "wall" ? { ...prev, thickness: t } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="3D Height"
                  valueMm={obj.height}
                  unit={unit}
                  minMm={200}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "wall" ? { ...prev, height: h } : prev
                    )
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Material
                  </label>
                  <select
                    value={obj.material}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "wall"
                          ? { ...prev, material: e.target.value as WallMaterial }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="brick">Brick</option>
                    <option value="concrete">Concrete</option>
                    <option value="drywall">Drywall</option>
                    <option value="wood">Timber</option>
                    <option value="stone">Stone</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Alignment
                  </label>
                  <select
                    value={obj.alignment}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "wall"
                          ? {
                              ...prev,
                              alignment: e.target.value as WallAlignment,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="center">Center</option>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-cad-muted mb-1">
                  Wall Category
                </label>
                <select
                  value={obj.wallType}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "wall"
                        ? {
                            ...prev,
                            wallType: e.target.value as WallObject["wallType"],
                          }
                        : prev
                    )
                  }
                  className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                >
                  <option value="exterior">Exterior Wall</option>
                  <option value="interior">Interior Wall</option>
                  <option value="partition">Partition</option>
                </select>
              </div>
            </>
          )}

          {obj.type === "door" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <DimensionInputField
                  label="Width"
                  valueMm={obj.width}
                  unit={unit}
                  minMm={400}
                  onCommit={(w) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "door" ? { ...prev, width: w } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Height"
                  valueMm={obj.height}
                  unit={unit}
                  minMm={1200}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "door" ? { ...prev, height: h } : prev
                    )
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Door Style
                  </label>
                  <select
                    value={obj.doorStyle}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "door"
                          ? { ...prev, doorStyle: e.target.value as DoorStyle }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="single">Single Hinged</option>
                    <option value="double">Double Hinged</option>
                    <option value="sliding">Sliding Door</option>
                    <option value="pocket">Pocket Door</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Opening Swing
                  </label>
                  <select
                    value={obj.swingDirection}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "door"
                          ? {
                              ...prev,
                              swingDirection: e.target.value as DoorSwing,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="left-in">Left Inward</option>
                    <option value="right-in">Right Inward</option>
                    <option value="left-out">Left Outward</option>
                    <option value="right-out">Right Outward</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-cad-muted mb-1">
                  Position Along Wall ({Math.round(obj.offsetRatio * 100)}%)
                </label>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={Math.round(obj.offsetRatio * 100)}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "door"
                        ? { ...prev, offsetRatio: Number(e.target.value) / 100 }
                        : prev
                    )
                  }
                  className="w-full"
                />
              </div>
            </>
          )}

          {obj.type === "window" && (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                <DimensionInputField
                  label="Width"
                  valueMm={obj.width}
                  unit={unit}
                  minMm={300}
                  onCommit={(w) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "window" ? { ...prev, width: w } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Height"
                  valueMm={obj.height}
                  unit={unit}
                  minMm={300}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "window" ? { ...prev, height: h } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Sill"
                  valueMm={obj.sillHeight}
                  unit={unit}
                  minMm={0}
                  onCommit={(sh) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "window" ? { ...prev, sillHeight: sh } : prev
                    )
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Window Style
                  </label>
                  <select
                    value={obj.windowStyle}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "window"
                          ? {
                              ...prev,
                              windowStyle: e.target.value as WindowStyle,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="sliding">Sliding</option>
                    <option value="casement">Casement</option>
                    <option value="fixed">Fixed Glass</option>
                    <option value="awning">Awning</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Panes
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={obj.paneCount}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "window"
                          ? {
                              ...prev,
                              paneCount: Math.max(
                                1,
                                Math.min(4, Number(e.target.value) || 1)
                              ),
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-cad-muted mb-1">
                  Position Along Wall ({Math.round(obj.offsetRatio * 100)}%)
                </label>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={Math.round(obj.offsetRatio * 100)}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "window"
                        ? { ...prev, offsetRatio: Number(e.target.value) / 100 }
                        : prev
                    )
                  }
                  className="w-full"
                />
              </div>
            </>
          )}

          {obj.type === "room" && (
            <>
              <div>
                <label className="block text-[10px] text-cad-muted mb-1">
                  Room Label
                </label>
                <input
                  type="text"
                  value={obj.label}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "room"
                        ? { ...prev, label: e.target.value, name: e.target.value }
                        : prev
                    )
                  }
                  className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Room Type
                  </label>
                  <select
                    value={obj.roomType}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "room"
                          ? { ...prev, roomType: e.target.value as RoomCategory }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    {(Object.keys(ROOM_CATEGORY_LABELS) as RoomCategory[]).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {ROOM_CATEGORY_LABELS[cat]}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Floor Finish
                  </label>
                  <select
                    value={obj.floorFinish}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "room"
                          ? {
                              ...prev,
                              floorFinish: e.target.value as FloorFinish,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="wood">Hardwood</option>
                    <option value="tile">Ceramic Tile</option>
                    <option value="marble">Marble</option>
                    <option value="carpet">Carpet</option>
                    <option value="concrete">Polished Concrete</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
                <span className="text-cad-muted font-sans">Dimensions</span>
                <span className="text-right">
                  {formatDimension(bb.width, unit)} ×{" "}
                  {formatDimension(bb.height, unit)}
                </span>
              </div>
              <div className="pt-1 border-t border-cad-border/60 space-y-2">
                <label className="flex items-center gap-2 text-xs text-cad-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(obj.hasFalseCeiling)}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "room"
                          ? {
                              ...prev,
                              hasFalseCeiling: e.target.checked,
                              falseCeilingDropMm: prev.falseCeilingDropMm ?? 220,
                              falseCeilingColor:
                                prev.falseCeilingColor ?? "#f1f5f9",
                            }
                          : prev
                      )
                    }
                  />
                  <span>Enable False Ceiling (3D)</span>
                </label>
                {obj.hasFalseCeiling && (
                  <div className="grid grid-cols-2 gap-2">
                    <DimensionInputField
                      label="Drop Height"
                      valueMm={obj.falseCeilingDropMm ?? 220}
                      unit={unit}
                      minMm={50}
                      onCommit={(d) =>
                        updateObject(obj.id, (prev) =>
                          prev.type === "room"
                            ? { ...prev, falseCeilingDropMm: d }
                            : prev
                        )
                      }
                    />
                    <div>
                      <label className="block text-[10px] text-cad-muted mb-1">
                        Ceiling Tint
                      </label>
                      <input
                        type="color"
                        value={obj.falseCeilingColor ?? "#f1f5f9"}
                        onChange={(e) =>
                          updateObject(obj.id, (prev) =>
                            prev.type === "room"
                              ? { ...prev, falseCeilingColor: e.target.value }
                              : prev
                          )
                        }
                        className="w-full h-7 rounded bg-cad-bg border border-cad-border cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {obj.type === "furniture" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <DimensionInputField
                  label="Width"
                  valueMm={obj.width}
                  unit={unit}
                  minMm={100}
                  onCommit={(w) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "furniture" ? { ...prev, width: w } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Depth"
                  valueMm={obj.depth}
                  unit={unit}
                  minMm={50}
                  onCommit={(d) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "furniture" ? { ...prev, depth: d } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Height"
                  valueMm={obj.height}
                  unit={unit}
                  minMm={40}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "furniture" ? { ...prev, height: h } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Elevation"
                  valueMm={obj.elevationMm}
                  unit={unit}
                  minMm={0}
                  onCommit={(el) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "furniture"
                        ? { ...prev, elevationMm: el }
                        : prev
                    )
                  }
                />
              </div>
              <div>
                <label className="block text-[10px] text-cad-muted mb-1">
                  Mount Type
                </label>
                <select
                  value={obj.mountType}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "furniture"
                        ? {
                            ...prev,
                            mountType: e.target.value as FurnitureMountType,
                          }
                        : prev
                    )
                  }
                  className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                >
                  <option value="floor">Floor Placed</option>
                  <option value="wall">Wall Mounted</option>
                  <option value="ceiling">Ceiling Suspended</option>
                </select>
              </div>
              {(() => {
                const floorObjs = objects.filter(
                  (o) => o.floorId === obj.floorId && o.visible
                );
                const containing = findContainingRoom(
                  { x: obj.cx, y: obj.cy },
                  objects,
                  obj.floorId
                );
                const collisions = detectObjectCollisions(obj, floorObjs);
                return (
                  <div className="space-y-1 text-[11px]">
                    <div className="text-emerald-400">
                      {containing
                        ? `Room: ${containing.label}`
                        : "Location: Exterior / Unassigned"}
                    </div>
                    {collisions.length > 0 && (
                      <div className="flex items-center gap-1.5 p-1.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Overlaps {collisions[0].name}
                          {collisions.length > 1
                            ? ` (+${collisions.length - 1})`
                            : ""}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          )}

          {obj.type === "light" && (
            <>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-cad-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={obj.isOn}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "light"
                          ? { ...prev, isOn: e.target.checked }
                          : prev
                      )
                    }
                  />
                  <span>Light Powered On</span>
                </label>
                <input
                  type="color"
                  value={obj.color}
                  aria-label="Light Color"
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "light"
                        ? { ...prev, color: e.target.value }
                        : prev
                    )
                  }
                  className="w-8 h-6 rounded bg-cad-bg border border-cad-border cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Fixture Type
                  </label>
                  <select
                    value={obj.lightKind}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "light"
                          ? {
                              ...prev,
                              lightKind: e.target.value as LightKind,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="ceiling">Ceiling Point</option>
                    <option value="spot">Spotlight</option>
                    <option value="lamp">Accent Lamp</option>
                    <option value="outdoor">Outdoor Light</option>
                    <option value="point">Ambient Point</option>
                  </select>
                </div>
                <DimensionInputField
                  label="Elevation"
                  valueMm={obj.elevationMm}
                  unit={unit}
                  minMm={100}
                  onCommit={(el) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "light"
                        ? { ...prev, elevationMm: el }
                        : prev
                    )
                  }
                />
              </div>
              <div>
                <label className="block text-[10px] text-cad-muted mb-1">
                  Intensity ({obj.intensity.toFixed(1)})
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={5}
                  step={0.1}
                  value={obj.intensity}
                  onChange={(e) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "light"
                        ? { ...prev, intensity: Number(e.target.value) }
                        : prev
                    )
                  }
                  className="w-full"
                />
              </div>
            </>
          )}

          {obj.type === "column" && (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                <DimensionInputField
                  label="Width"
                  valueMm={obj.width}
                  unit={unit}
                  minMm={100}
                  onCommit={(w) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "column" ? { ...prev, width: w } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Depth"
                  valueMm={obj.depth}
                  unit={unit}
                  minMm={100}
                  onCommit={(d) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "column" ? { ...prev, depth: d } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Height"
                  valueMm={obj.height}
                  unit={unit}
                  minMm={500}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "column" ? { ...prev, height: h } : prev
                    )
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Shape
                  </label>
                  <select
                    value={obj.shape}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "column"
                          ? {
                              ...prev,
                              shape: e.target.value as "rectangular" | "circular",
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="rectangular">Rectangular</option>
                    <option value="circular">Circular</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Material
                  </label>
                  <select
                    value={obj.material}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "column"
                          ? {
                              ...prev,
                              material: e.target.value as StructuralMaterial,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="concrete">Concrete</option>
                    <option value="steel">Steel</option>
                    <option value="wood">Timber</option>
                    <option value="brick">Brick</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {obj.type === "beam" && (
            <div className="grid grid-cols-3 gap-1.5">
              <DimensionInputField
                label="Width"
                valueMm={obj.width}
                unit={unit}
                minMm={80}
                onCommit={(w) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "beam" ? { ...prev, width: w } : prev
                  )
                }
              />
              <DimensionInputField
                label="Depth"
                valueMm={obj.depth}
                unit={unit}
                minMm={100}
                onCommit={(d) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "beam" ? { ...prev, depth: d } : prev
                  )
                }
              />
              <DimensionInputField
                label="Elev."
                valueMm={obj.elevationMm}
                unit={unit}
                minMm={0}
                onCommit={(el) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "beam" ? { ...prev, elevationMm: el } : prev
                  )
                }
              />
            </div>
          )}

          {obj.type === "slab" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <DimensionInputField
                  label="Thickness"
                  valueMm={obj.thickness}
                  unit={unit}
                  minMm={50}
                  onCommit={(t) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "slab" ? { ...prev, thickness: t } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Elevation"
                  valueMm={obj.elevationMm}
                  unit={unit}
                  allowNegative
                  onCommit={(el) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "slab" ? { ...prev, elevationMm: el } : prev
                    )
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Slab Kind
                  </label>
                  <select
                    value={obj.slabKind}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "slab"
                          ? { ...prev, slabKind: e.target.value as SlabKind }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="floor">Floor Slab</option>
                    <option value="balcony">Balcony</option>
                    <option value="ceiling">Ceiling</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-1.5 py-1 text-xs text-cad-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={obj.hasRailing}
                      onChange={(e) =>
                        updateObject(obj.id, (prev) =>
                          prev.type === "slab"
                            ? { ...prev, hasRailing: e.target.checked }
                            : prev
                        )
                      }
                    />
                    <span>Railing</span>
                  </label>
                </div>
              </div>
            </>
          )}

          {obj.type === "staircase" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Stair Type
                  </label>
                  <select
                    value={obj.stairType}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "staircase"
                          ? {
                              ...prev,
                              stairType: e.target.value as StaircaseType,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="straight">Straight Run</option>
                    <option value="l-shaped">L-Shaped</option>
                    <option value="u-shaped">U-Shaped</option>
                    <option value="spiral">Spiral</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Steps
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={40}
                    value={obj.stepCount}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "staircase"
                          ? {
                              ...prev,
                              stepCount: Math.max(
                                4,
                                Math.min(40, Number(e.target.value) || 12)
                              ),
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <DimensionInputField
                  label="Width"
                  valueMm={obj.width}
                  unit={unit}
                  minMm={600}
                  onCommit={(w) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "staircase" ? { ...prev, width: w } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Run"
                  valueMm={obj.runLength}
                  unit={unit}
                  minMm={1000}
                  onCommit={(r) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "staircase"
                        ? { ...prev, runLength: r }
                        : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Rise"
                  valueMm={obj.totalHeight}
                  unit={unit}
                  minMm={600}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "staircase"
                        ? { ...prev, totalHeight: h }
                        : prev
                    )
                  }
                />
              </div>
              <div className="text-[10px] font-mono-tabular text-cad-muted">
                Riser: {formatDimension(obj.totalHeight / obj.stepCount, unit)} ·
                Tread: {formatDimension(obj.runLength / obj.stepCount, unit)}
              </div>
            </>
          )}

          {obj.type === "roof" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Roof Type
                  </label>
                  <select
                    value={obj.roofType}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "roof"
                          ? { ...prev, roofType: e.target.value as RoofType }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="gable">Gable</option>
                    <option value="hip">Hip</option>
                    <option value="shed">Shed</option>
                    <option value="flat">Flat</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Material
                  </label>
                  <select
                    value={obj.material}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "roof"
                          ? {
                              ...prev,
                              material: e.target.value as RoofMaterial,
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
                  >
                    <option value="shingle">Shingle</option>
                    <option value="metal">Standing Seam Metal</option>
                    <option value="tile">Clay Tile</option>
                    <option value="concrete">Flat Concrete</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] text-cad-muted mb-1">
                    Pitch (°)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={obj.pitchDeg}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "roof"
                          ? {
                              ...prev,
                              pitchDeg: Math.max(
                                0,
                                Math.min(60, Number(e.target.value) || 0)
                              ),
                            }
                          : prev
                      )
                    }
                    className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text"
                  />
                </div>
                <DimensionInputField
                  label="Overhang"
                  valueMm={obj.overhangMm}
                  unit={unit}
                  minMm={0}
                  onCommit={(ov) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "roof" ? { ...prev, overhangMm: ov } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Elev."
                  valueMm={obj.elevationMm}
                  unit={unit}
                  minMm={0}
                  onCommit={(el) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "roof" ? { ...prev, elevationMm: el } : prev
                    )
                  }
                />
              </div>
              <div className="pt-1 border-t border-cad-border/60 space-y-2">
                <label className="flex items-center gap-2 text-xs text-cad-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(obj.showFraming)}
                    onChange={(e) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "roof"
                          ? {
                              ...prev,
                              showFraming: e.target.checked,
                              rafterSpacingMm: prev.rafterSpacingMm ?? 600,
                            }
                          : prev
                      )
                    }
                  />
                  <span>Parametric Roof Framing (Rafters &amp; Ridge)</span>
                </label>
                {obj.showFraming && (
                  <DimensionInputField
                    label="Rafter Spacing"
                    valueMm={obj.rafterSpacingMm ?? 600}
                    unit={unit}
                    minMm={250}
                    onCommit={(sp) =>
                      updateObject(obj.id, (prev) =>
                        prev.type === "roof"
                          ? { ...prev, rafterSpacingMm: Math.max(250, sp) }
                          : prev
                      )
                    }
                  />
                )}
              </div>
            </>
          )}

          {obj.type === "mep" && (
            <>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <span className="text-cad-muted">Discipline</span>
                <span className="text-right uppercase font-semibold text-emerald-300">
                  {obj.discipline}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <DimensionInputField
                  label="Elevation"
                  valueMm={obj.elevationMm}
                  unit={unit}
                  minMm={0}
                  onCommit={(el) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "mep" ? { ...prev, elevationMm: el } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Dia / W"
                  valueMm={obj.diameterMm}
                  unit={unit}
                  minMm={15}
                  onCommit={(d) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "mep" ? { ...prev, diameterMm: d } : prev
                    )
                  }
                />
                <DimensionInputField
                  label="Height"
                  valueMm={obj.heightMm}
                  unit={unit}
                  minMm={15}
                  onCommit={(h) =>
                    updateObject(obj.id, (prev) =>
                      prev.type === "mep" ? { ...prev, heightMm: h } : prev
                    )
                  }
                />
              </div>
            </>
          )}

          {obj.type === "polyline" && (
            <label className="flex items-center gap-2 text-xs text-cad-text cursor-pointer">
              <input
                type="checkbox"
                checked={obj.closed}
                onChange={(e) =>
                  updateObject(obj.id, (prev) =>
                    prev.type === "polyline"
                      ? { ...prev, closed: e.target.checked }
                      : prev
                  )
                }
                className="rounded border-cad-border bg-cad-bg"
              />
              <span>Closed Polyline</span>
            </label>
          )}

          {obj.type === "dimension" && (
            <DimensionInputField
              label="Offset"
              valueMm={obj.offset}
              unit={unit}
              allowNegative
              onCommit={(off) =>
                updateObject(obj.id, (prev) =>
                  prev.type === "dimension" ? { ...prev, offset: off } : prev
                )
              }
            />
          )}

          {/* Read-only computed metrics */}
          <div className="pt-1 border-t border-cad-border/60 grid grid-cols-2 gap-y-1 text-[11px] font-mono-tabular">
            {lengthMm !== null && (
              <>
                <span className="text-cad-muted font-sans">
                  {obj.type === "circle" ? "Circumference" : "Length / Perim."}
                </span>
                <span className="text-right text-cad-text">
                  {formatDimension(lengthMm, unit)}
                </span>
              </>
            )}
            {areaSqMm !== null && (
              <>
                <span className="text-cad-muted font-sans">Area</span>
                <span className="text-right text-emerald-400">
                  {formatArea(areaSqMm, unit)}
                </span>
              </>
            )}
          </div>
        </div>
      </Section>

      {/* Editable Material / Item Unit Rate & Cost */}
      {bomInfo && (
        <Section title="Rate & Cost Estimate">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <span className="text-cad-muted font-sans">Takeoff Qty</span>
              <span className="text-cad-text">
                {bomInfo.quantity} {bomInfo.unitLabel}
              </span>
            </div>

            <div>
              <label className="block text-[10px] text-cad-muted mb-1">
                {bomInfo.label} Rate ({currency} / {bomInfo.unitLabel})
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="any"
                  aria-label="Material or Item Unit Rate"
                  value={bomInfo.standardRate}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    updateSettings({
                      bomRates: {
                        ...(settings.bomRates ?? {}),
                        [bomInfo.rateKey]: val,
                      },
                    });
                  }}
                  className="flex-1 bg-cad-bg border border-cad-border focus:border-sky-400 rounded px-2 py-1 text-xs font-mono-tabular text-cad-text"
                />
                {bomInfo.standardRate !== bomInfo.defaultRate && (
                  <button
                    type="button"
                    title={`Reset ${bomInfo.label} rate to default (${currency}${bomInfo.defaultRate})`}
                    onClick={() => {
                      const next = { ...(settings.bomRates ?? {}) };
                      delete next[bomInfo.rateKey];
                      updateSettings({ bomRates: next });
                    }}
                    className="p-1.5 rounded bg-cad-bg border border-cad-border hover:border-cad-borderBright text-cad-muted hover:text-cad-text"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] text-cad-muted">
                  This Item Rate Override ({currency} / {bomInfo.unitLabel})
                </label>
                {bomInfo.hasObjectOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      updateObject(obj.id, (prev) => ({
                        ...prev,
                        unitRate: undefined,
                      }))
                    }
                    className="text-[10px] text-amber-300 hover:underline"
                  >
                    Use Default
                  </button>
                )}
              </div>
              <input
                type="number"
                min={0}
                step="any"
                aria-label="Selected Item Custom Rate Override"
                placeholder={`Using ${currency}${bomInfo.standardRate}`}
                value={obj.unitRate ?? ""}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  updateObject(obj.id, (prev) => ({
                    ...prev,
                    unitRate:
                      raw === "" ? undefined : Math.max(0, Number(raw) || 0),
                  }));
                }}
                className="w-full bg-cad-bg border border-cad-border focus:border-amber-400 rounded px-2 py-1 text-xs font-mono-tabular text-cad-text placeholder:text-cad-muted/60"
              />
            </div>

            <div className="pt-1 border-t border-cad-border/60 flex items-center justify-between text-[11px]">
              <span className="text-cad-muted">Item Est. Cost</span>
              <span className="font-mono-tabular font-semibold text-emerald-400">
                {currency}
                {bomInfo.totalCost.toLocaleString()}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setActiveModal("bom")}
              className="w-full flex items-center justify-center gap-1.5 py-1 px-2 rounded bg-cad-panelAlt hover:bg-[#1f2937] border border-cad-border text-[11px] text-amber-300 transition-colors"
            >
              <Calculator className="w-3 h-3" />
              <span>Edit All Rates &amp; BOM</span>
            </button>
          </div>
        </Section>
      )}

      {/* Rotation & Mirror */}
      {obj.type !== "door" && obj.type !== "window" && (
        <Section title="Rotation & Mirror">
          <div className="flex items-center gap-1.5">
            <AngleInputField
              angleDeg={obj.rotation}
              onCommit={(targetDeg) => {
                const delta = targetDeg - obj.rotation;
                updateObject(obj.id, (prev) => rotateObject(prev, delta));
              }}
            />
            <button
              type="button"
              onClick={() => rotateSelected(-90)}
              className="px-2 py-1 rounded bg-cad-bg border border-cad-border hover:border-cad-borderBright text-[11px]"
            >
              -90°
            </button>
            <button
              type="button"
              onClick={() => rotateSelected(90)}
              className="px-2 py-1 rounded bg-cad-bg border border-cad-border hover:border-cad-borderBright text-[11px]"
            >
              +90°
            </button>
            <IconBtn
              title="Mirror Horizontal"
              onClick={() => mirrorSelected("horizontal")}
              icon={<FlipHorizontal2 className="w-3.5 h-3.5" />}
            />
            <IconBtn
              title="Mirror Vertical"
              onClick={() => mirrorSelected("vertical")}
              icon={<FlipVertical2 className="w-3.5 h-3.5" />}
            />
          </div>
        </Section>
      )}

      {/* Material & Texture Editor (for 3D-applicable objects) */}
      {(obj.type === "wall" ||
        obj.type === "room" ||
        obj.type === "slab" ||
        obj.type === "roof" ||
        obj.type === "column" ||
        obj.type === "beam" ||
        obj.type === "door" ||
        obj.type === "window" ||
        obj.type === "staircase" ||
        obj.type === "furniture") && (
        <MaterialEditorSection obj={obj} />
      )}

      {/* Style */}
      <Section title="Appearance">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {STROKE_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() =>
                  updateObject(obj.id, (prev) => ({
                    ...prev,
                    style: { ...prev.style, stroke: c },
                  }))
                }
                className={`w-5 h-5 rounded border ${
                  obj.style.stroke.toLowerCase() === c.toLowerCase()
                    ? "border-white scale-110"
                    : "border-cad-border"
                }`}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-cad-muted mb-1">
                Line Weight
              </label>
              <input
                type="number"
                min={0.5}
                max={8}
                step={0.5}
                value={obj.style.strokeWidth}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v) && v >= 0.5) {
                    updateObject(obj.id, (prev) => ({
                      ...prev,
                      style: { ...prev.style, strokeWidth: v },
                    }));
                  }
                }}
                className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text"
              />
            </div>
            <div>
              <label className="block text-[10px] text-cad-muted mb-1">
                Opacity
              </label>
              <input
                type="number"
                min={0.05}
                max={1}
                step={0.05}
                value={obj.style.opacity}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v) && v >= 0.05 && v <= 1) {
                    updateObject(obj.id, (prev) => ({
                      ...prev,
                      style: { ...prev.style, opacity: v },
                    }));
                  }
                }}
                className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text"
              />
            </div>
          </div>
        </div>
      </Section>

      {/* Actions */}
      <div className="pt-1 grid grid-cols-2 gap-2">
        <ActionBtn
          onClick={duplicateSelected}
          icon={<Files className="w-3.5 h-3.5" />}
          label="Duplicate"
        />
        <button
          type="button"
          onClick={deleteSelected}
          className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete
        </button>
      </div>
    </div>
  );
}

function MaterialEditorSection({ obj }: { obj: CadObject }) {
  const applyMaterialToSelected = useCadStore((s) => s.applyMaterialToSelected);
  const current: MaterialSpec = obj.materialSpec ?? {
    presetId: "custom",
    category: "paint",
    color: obj.style.fill === "transparent" ? "#cbd5e1" : obj.style.fill,
    roughness: 0.72,
    metalness: 0.05,
    opacity: 1,
    textureType: "solid",
  };

  return (
    <Section title="Material & Texture">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded border border-white/25 shrink-0 shadow-inner"
            style={{
              backgroundColor: current.color,
              opacity: current.opacity,
            }}
            title="Live Material Preview"
          />
          <select
            aria-label="Material Preset"
            value={current.presetId}
            onChange={(e) => {
              const found = MATERIAL_PRESETS.find(
                (p) => p.id === e.target.value
              );
              if (found) {
                applyMaterialToSelected(presetToMaterialSpec(found));
              }
            }}
            className="flex-1 min-w-0 bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
          >
            <option value="custom">Custom Material</option>
            {MATERIAL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-cad-muted mb-1 flex items-center gap-1">
              <Palette className="w-3 h-3" /> Color
            </label>
            <input
              type="color"
              aria-label="Material Color"
              value={current.color.startsWith("#") ? current.color : "#cbd5e1"}
              onChange={(e) =>
                applyMaterialToSelected({
                  ...current,
                  presetId: "custom",
                  color: e.target.value,
                })
              }
              className="w-full h-7 rounded bg-cad-bg border border-cad-border cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-[10px] text-cad-muted mb-1">
              Texture
            </label>
            <select
              value={current.textureType}
              onChange={(e) =>
                applyMaterialToSelected({
                  ...current,
                  presetId: "custom",
                  textureType: e.target.value as TexturePatternType,
                })
              }
              className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
            >
              <option value="solid">Solid Paint</option>
              <option value="wood">Wood Grain</option>
              <option value="tile">Floor Tile</option>
              <option value="marble">Marble Vein</option>
              <option value="granite">Granite</option>
              <option value="brick">Brick</option>
              <option value="concrete">Concrete</option>
              <option value="wallpaper">Wallpaper</option>
              <option value="shingle">Roof Shingle</option>
              <option value="metal">Brushed Metal</option>
              <option value="grass">Turf Grass</option>
            </select>
          </div>
        </div>

        <div className="space-y-1 text-[10px]">
          <div className="flex justify-between text-cad-muted">
            <span>Roughness</span>
            <span className="font-mono-tabular">{current.roughness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={current.roughness}
            onChange={(e) =>
              applyMaterialToSelected({
                ...current,
                presetId: "custom",
                roughness: Number(e.target.value),
              })
            }
            className="w-full"
          />
          <div className="flex justify-between text-cad-muted">
            <span>Metallic</span>
            <span className="font-mono-tabular">{current.metalness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={current.metalness}
            onChange={(e) =>
              applyMaterialToSelected({
                ...current,
                presetId: "custom",
                metalness: Number(e.target.value),
              })
            }
            className="w-full"
          />
          <div className="flex justify-between text-cad-muted">
            <span>Opacity</span>
            <span className="font-mono-tabular">{current.opacity.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={current.opacity}
            onChange={(e) =>
              applyMaterialToSelected({
                ...current,
                presetId: "custom",
                opacity: Number(e.target.value),
              })
            }
            className="w-full"
          />
        </div>
      </div>
    </Section>
  );
}

function LightingTab() {
  const lighting = useCadStore((s) => s.settings.lighting);
  const objects = useCadStore((s) => s.history.present);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const updateLightingSettings = useCadStore((s) => s.updateLightingSettings);
  const setTimeOfDay = useCadStore((s) => s.setTimeOfDay);
  const setActiveTool = useCadStore((s) => s.setActiveTool);
  const setSelectedIds = useCadStore((s) => s.setSelectedIds);
  const updateObject = useCadStore((s) => s.updateObject);

  const lights = objects.filter(
    (o): o is LightObject => o.type === "light" && o.floorId === activeFloorId
  );

  return (
    <div className="p-3 space-y-3 text-xs">
      <Section title="Environment & Time of Day">
        <div className="grid grid-cols-3 gap-1.5 mb-2.5">
          <button
            type="button"
            onClick={() => setTimeOfDay("day")}
            className={`py-1.5 rounded border flex items-center justify-center gap-1 text-[11px] ${
              lighting.timeOfDay === "day"
                ? "bg-sky-500/20 border-sky-400 text-sky-300 font-semibold"
                : "bg-cad-bg border-cad-border text-cad-muted"
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Day
          </button>
          <button
            type="button"
            onClick={() => setTimeOfDay("sunset")}
            className={`py-1.5 rounded border flex items-center justify-center gap-1 text-[11px] ${
              lighting.timeOfDay === "sunset"
                ? "bg-amber-500/20 border-amber-400 text-amber-300 font-semibold"
                : "bg-cad-bg border-cad-border text-cad-muted"
            }`}
          >
            <Sunset className="w-3.5 h-3.5" /> Dusk
          </button>
          <button
            type="button"
            onClick={() => setTimeOfDay("night")}
            className={`py-1.5 rounded border flex items-center justify-center gap-1 text-[11px] ${
              lighting.timeOfDay === "night"
                ? "bg-indigo-500/20 border-indigo-400 text-indigo-300 font-semibold"
                : "bg-cad-bg border-cad-border text-cad-muted"
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Night
          </button>
        </div>

        <div className="space-y-1.5 text-[10px]">
          <div className="flex justify-between text-cad-muted">
            <span>Sun Azimuth</span>
            <span className="font-mono-tabular">{lighting.sunAzimuthDeg}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            value={lighting.sunAzimuthDeg}
            onChange={(e) =>
              updateLightingSettings({ sunAzimuthDeg: Number(e.target.value) })
            }
            className="w-full"
          />

          <div className="flex justify-between text-cad-muted">
            <span>Sun Elevation</span>
            <span className="font-mono-tabular">{lighting.sunElevationDeg}°</span>
          </div>
          <input
            type="range"
            min={3}
            max={85}
            value={lighting.sunElevationDeg}
            onChange={(e) =>
              updateLightingSettings({
                sunElevationDeg: Number(e.target.value),
              })
            }
            className="w-full"
          />

          <div className="flex justify-between text-cad-muted">
            <span>Sun Intensity</span>
            <span className="font-mono-tabular">
              {lighting.sunIntensity.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={3}
            step={0.05}
            value={lighting.sunIntensity}
            onChange={(e) =>
              updateLightingSettings({ sunIntensity: Number(e.target.value) })
            }
            className="w-full"
          />

          <div className="flex justify-between text-cad-muted">
            <span>Ambient Light</span>
            <span className="font-mono-tabular">
              {lighting.ambientIntensity.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1.5}
            step={0.05}
            value={lighting.ambientIntensity}
            onChange={(e) =>
              updateLightingSettings({
                ambientIntensity: Number(e.target.value),
              })
            }
            className="w-full"
          />

          <div className="flex justify-between text-cad-muted">
            <span>PBR Environment Reflections</span>
            <span className="font-mono-tabular">
              {(lighting.environmentIntensity ?? 0.75).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={lighting.environmentIntensity ?? 0.75}
            onChange={(e) =>
              updateLightingSettings({
                environmentIntensity: Number(e.target.value),
              })
            }
            className="w-full"
          />
        </div>
      </Section>

      <Section title="Render Quality & Shadows">
        <div className="space-y-2">
          <select
            aria-label="3D Render Quality"
            value={lighting.renderQuality}
            onChange={(e) =>
              updateLightingSettings({
                renderQuality: e.target.value as RenderQuality,
              })
            }
            className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
          >
            <option value="draft">Draft (Fast Editing)</option>
            <option value="standard">Standard (Balanced Shadows)</option>
            <option value="realistic">Realistic (Tone Mapped + Soft Shadows)</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-cad-text cursor-pointer">
            <input
              type="checkbox"
              checked={lighting.shadowsEnabled}
              onChange={(e) =>
                updateLightingSettings({ shadowsEnabled: e.target.checked })
              }
            />
            <span>Cast Real-Time Shadows</span>
          </label>
        </div>
      </Section>

      <Section title={`Floor Lights (${lights.length})`}>
        <button
          type="button"
          onClick={() => setActiveTool("light")}
          className="w-full mb-2 py-1.5 px-2 rounded bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-500/40 text-yellow-200 font-medium text-[11px]"
        >
          + Place New Light on Plan
        </button>
        <div className="space-y-1.5">
          {lights.map((lt) => (
            <div
              key={lt.id}
              className="flex items-center justify-between gap-2 p-1.5 rounded bg-cad-bg border border-cad-border"
            >
              <button
                type="button"
                onClick={() => setSelectedIds([lt.id])}
                className="flex-1 text-left truncate text-[11px] text-cad-text hover:text-sky-300"
              >
                {lt.name}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateObject(lt.id, (prev) =>
                    prev.type === "light" ? { ...prev, isOn: !prev.isOn } : prev
                  )
                }
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                  lt.isOn
                    ? "bg-yellow-400/20 text-yellow-300"
                    : "bg-cad-panelAlt text-cad-muted"
                }`}
              >
                {lt.isOn ? "ON" : "OFF"}
              </button>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function LayersTab() {
  const layers = useCadStore((s) => s.layers);
  const objects = useCadStore((s) => s.history.present);
  const toggleLayerVisibility = useCadStore((s) => s.toggleLayerVisibility);
  const toggleLayerLock = useCadStore((s) => s.toggleLayerLock);
  const renameLayer = useCadStore((s) => s.renameLayer);

  return (
    <div className="p-3 space-y-2 text-xs">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-cad-muted">
        Architectural Layers
      </div>
      <div className="space-y-1.5">
        {layers.map((layer) => {
          const count = objects.filter((o) => o.layerId === layer.id).length;
          return (
            <div
              key={layer.id}
              className="flex items-center gap-2 p-2 rounded bg-cad-panelAlt/70 border border-cad-border"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: layer.color }}
              />
              <input
                type="text"
                value={layer.name}
                aria-label={`Layer ${layer.name}`}
                onChange={(e) => renameLayer(layer.id, e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-xs text-cad-text focus:bg-cad-bg focus:outline-none rounded px-1 py-0.5"
              />
              <span className="text-[10px] font-mono-tabular text-cad-muted">
                {count}
              </span>
              <button
                type="button"
                onClick={() => toggleLayerVisibility(layer.id)}
                title={layer.visible ? "Hide Layer" : "Show Layer"}
                className={`p-1 rounded ${
                  layer.visible
                    ? "text-sky-400 hover:bg-cad-bg"
                    : "text-cad-muted opacity-50 hover:bg-cad-bg"
                }`}
              >
                {layer.visible ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => toggleLayerLock(layer.id)}
                title={layer.locked ? "Unlock Layer" : "Lock Layer"}
                className={`p-1 rounded ${
                  layer.locked
                    ? "text-amber-400 hover:bg-cad-bg"
                    : "text-cad-muted hover:bg-cad-bg"
                }`}
              >
                {layer.locked ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Unlock className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FloorsTab() {
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const showAllFloorsIn3D = useCadStore((s) => s.showAllFloorsIn3D);
  const objects = useCadStore((s) => s.history.present);
  const unit = useCadStore((s) => s.settings.unit);

  const switchFloor = useCadStore((s) => s.switchFloor);
  const addFloor = useCadStore((s) => s.addFloor);
  const duplicateFloor = useCadStore((s) => s.duplicateFloor);
  const renameFloor = useCadStore((s) => s.renameFloor);
  const updateFloorHeight = useCadStore((s) => s.updateFloorHeight);
  const toggleFloorVisibility = useCadStore((s) => s.toggleFloorVisibility);
  const deleteFloor = useCadStore((s) => s.deleteFloor);
  const setShowAllFloorsIn3D = useCadStore((s) => s.setShowAllFloorsIn3D);

  const sorted = [...floors].sort((a, b) => b.order - a.order);

  const handleAdd = (kind: FloorLevelKind) => {
    addFloor(kind);
  };

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-cad-muted">
          Add Building Level
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => handleAdd("upper")}
            className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-[11px] font-medium"
          >
            <Plus className="w-3 h-3" /> Floor
          </button>
          <button
            type="button"
            onClick={() => handleAdd("terrace")}
            className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded bg-cad-panelAlt hover:bg-[#222c3c] border border-cad-border text-cad-text text-[11px]"
          >
            <Plus className="w-3 h-3" /> Terrace
          </button>
          <button
            type="button"
            onClick={() => handleAdd("basement")}
            className="flex items-center justify-center gap-1 py-1.5 px-1.5 rounded bg-cad-panelAlt hover:bg-[#222c3c] border border-cad-border text-cad-text text-[11px]"
          >
            <Plus className="w-3 h-3" /> Bsmt
          </button>
        </div>
      </div>

      <label className="flex items-center justify-between p-2 rounded bg-cad-panelAlt/60 border border-cad-border cursor-pointer">
        <span className="text-[11px] text-cad-text">
          Show All Visible Floors in 3D
        </span>
        <input
          type="checkbox"
          checked={showAllFloorsIn3D}
          onChange={(e) => setShowAllFloorsIn3D(e.target.checked)}
        />
      </label>

      <div className="space-y-2">
        {sorted.map((floor) => {
          const isActive = floor.id === activeFloorId;
          const count = objects.filter((o) => o.floorId === floor.id).length;
          return (
            <div
              key={floor.id}
              className={`p-2.5 rounded border space-y-2 transition-colors ${
                isActive
                  ? "bg-sky-500/10 border-sky-500/50"
                  : "bg-cad-panelAlt/60 border-cad-border"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <input
                  type="text"
                  value={floor.name}
                  onChange={(e) => renameFloor(floor.id, e.target.value)}
                  className="flex-1 min-w-0 bg-transparent font-semibold text-xs text-cad-text focus:bg-cad-bg focus:outline-none rounded px-1 py-0.5"
                />
                <button
                  type="button"
                  onClick={() => toggleFloorVisibility(floor.id)}
                  title={floor.visible ? "Hide in 3D" : "Show in 3D"}
                  className={`p-1 rounded ${
                    floor.visible ? "text-sky-400" : "text-cad-muted opacity-50"
                  }`}
                >
                  {floor.visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-cad-muted">
                <span>
                  Elev: {formatDimension(floor.elevationMm, unit)} · {count} obj
                </span>
                <div className="flex items-center gap-1">
                  <span>H:</span>
                  <FloorHeightField
                    heightMm={floor.heightMm}
                    unit={unit}
                    onCommit={(h) => updateFloorHeight(floor.id, h)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => switchFloor(floor.id)}
                  className={`flex-1 py-1 rounded text-[11px] font-medium border ${
                    isActive
                      ? "bg-sky-500 text-slate-950 border-sky-400"
                      : "bg-cad-bg hover:bg-[#1f2937] text-cad-text border-cad-border"
                  }`}
                >
                  {isActive ? "Active Floor" : "Switch To"}
                </button>
                <button
                  type="button"
                  onClick={() => duplicateFloor(floor.id)}
                  title="Duplicate Floor & Geometry"
                  className="p-1.5 rounded bg-cad-bg hover:bg-[#1f2937] border border-cad-border text-cad-muted hover:text-cad-text"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteFloor(floor.id)}
                  disabled={floors.length <= 1}
                  title="Delete Floor"
                  className="p-1.5 rounded bg-cad-bg hover:bg-red-500/15 border border-cad-border text-cad-muted hover:text-red-400 disabled:opacity-30"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FloorHeightField({
  heightMm,
  unit,
  onCommit,
}: {
  heightMm: number;
  unit: Unit;
  onCommit: (mm: number) => void;
}) {
  const formatted = formatDimensionValue(heightMm, unit);
  const [text, setText] = useState(formatted);
  useEffect(() => setText(formatted), [formatted]);

  const commit = () => {
    const parsed = parseDimensionInput(text, unit);
    if (!parsed || parsed < 1500) {
      setText(formatted);
      return;
    }
    onCommit(parsed);
  };

  return (
    <input
      type="text"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="w-14 bg-cad-bg border border-cad-border rounded px-1 py-0.5 text-[10px] font-mono-tabular text-cad-text text-right"
    />
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded bg-cad-panelAlt/70 border border-cad-border p-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-cad-muted mb-2">
        {title}
      </div>
      {children}
    </div>
  );
}

function IconBtn({
  onClick,
  icon,
  title,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="p-1.5 rounded bg-cad-bg hover:bg-[#1f2937] border border-cad-border text-cad-muted hover:text-cad-text flex items-center justify-center"
    >
      {icon}
    </button>
  );
}

function ActionBtn({
  onClick,
  icon,
  label,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-cad-panelAlt hover:bg-[#222c3c] border border-cad-border text-cad-text"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function ShortcutRow({ keys, desc }: { keys: string; desc: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span>{desc}</span>
      <kbd className="px-1.5 py-0.5 rounded bg-cad-bg border border-cad-border font-mono-tabular text-[10px] text-cad-text shrink-0">
        {keys}
      </kbd>
    </div>
  );
}

function DimensionInputField({
  label,
  valueMm,
  unit,
  minMm,
  allowNegative,
  onCommit,
}: {
  label: string;
  valueMm: number;
  unit: Unit;
  minMm?: number;
  allowNegative?: boolean;
  onCommit: (valMm: number) => void;
}) {
  const formatted = formatDimensionValue(valueMm, unit);
  const [text, setText] = useState(formatted);

  useEffect(() => {
    setText(formatted);
  }, [formatted]);

  const handleCommit = () => {
    const parsed = parseDimensionInput(text, unit);
    if (parsed === null) {
      setText(formatted);
      return;
    }
    if (!allowNegative && minMm !== undefined && parsed < minMm) {
      setText(formatted);
      return;
    }
    onCommit(parsed);
  };

  return (
    <div>
      <label className="block text-[10px] text-cad-muted mb-1">{label}</label>
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={handleCommit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            setText(formatted);
            e.currentTarget.blur();
          }
        }}
        className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text focus:outline-none focus:border-sky-500"
      />
    </div>
  );
}

function AngleInputField({
  angleDeg,
  onCommit,
}: {
  angleDeg: number;
  onCommit: (deg: number) => void;
}) {
  const formatted = angleDeg.toFixed(1);
  const [text, setText] = useState(formatted);

  useEffect(() => {
    setText(formatted);
  }, [formatted]);

  const commit = () => {
    const v = parseFloat(text);
    if (Number.isNaN(v) || !Number.isFinite(v)) {
      setText(formatted);
      return;
    }
    onCommit(v);
  };

  return (
    <input
      type="text"
      value={text}
      aria-label="Rotation Degrees"
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(formatted);
          e.currentTarget.blur();
        }
      }}
      className="w-16 bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs font-mono-tabular text-cad-text focus:outline-none focus:border-sky-500"
    />
  );
}
