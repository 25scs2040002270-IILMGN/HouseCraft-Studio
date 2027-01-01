"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  AppWindow,
  Armchair,
  ArrowUpRight,
  BrickWall,
  Circle,
  Columns3,
  CopyPlus,
  DoorOpen,
  Eraser,
  Footprints,
  Hand,
  Hexagon,
  Home,
  Layers,
  Lightbulb,
  Link2,
  Minus,
  MousePointer2,
  PanelTop,
  PencilLine,
  Ruler,
  ScanLine,
  Scissors,
  Search,
  Split,
  Square,
  SquareDashed,
  Upload,
  Wrench,
  Zap,
} from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import {
  FURNITURE_CATALOG,
  FURNITURE_CATEGORY_LABELS,
} from "@/engine/furnitureCatalog";
import { MEP_CATALOG, detectMepClashes } from "@/engine/mep";
import { formatDimension } from "@/engine/units";
import { generateId } from "@/engine/defaults";
import type { FurnitureCategory, MepDiscipline, ToolType } from "@/types/cad";

interface ToolItem {
  id: ToolType;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  group: "modify" | "draw" | "annotate" | "architecture" | "wall-ops";
}

const TOOLS: ToolItem[] = [
  {
    id: "select",
    label: "Select",
    shortcut: "V",
    icon: <MousePointer2 className="w-3.5 h-3.5" />,
    group: "modify",
  },
  {
    id: "pan",
    label: "Pan",
    shortcut: "H",
    icon: <Hand className="w-3.5 h-3.5" />,
    group: "modify",
  },
  {
    id: "eraser",
    label: "Eraser",
    shortcut: "E",
    icon: <Eraser className="w-3.5 h-3.5" />,
    group: "modify",
  },
  {
    id: "wall",
    label: "Wall",
    shortcut: "W",
    icon: <BrickWall className="w-3.5 h-3.5" />,
    group: "draw",
  },
  {
    id: "line",
    label: "Line",
    shortcut: "L",
    icon: <Minus className="w-3.5 h-3.5 -rotate-45" />,
    group: "draw",
  },
  {
    id: "rectangle",
    label: "Rectangle",
    shortcut: "R",
    icon: <Square className="w-3.5 h-3.5" />,
    group: "draw",
  },
  {
    id: "circle",
    label: "Circle",
    shortcut: "C",
    icon: <Circle className="w-3.5 h-3.5" />,
    group: "draw",
  },
  {
    id: "polyline",
    label: "Polyline",
    shortcut: "P",
    icon: <PencilLine className="w-3.5 h-3.5" />,
    group: "draw",
  },
  {
    id: "door",
    label: "Door",
    icon: <DoorOpen className="w-3.5 h-3.5 text-amber-400" />,
    group: "architecture",
  },
  {
    id: "window",
    label: "Window",
    icon: <AppWindow className="w-3.5 h-3.5 text-sky-400" />,
    group: "architecture",
  },
  {
    id: "column",
    label: "Column",
    icon: <Columns3 className="w-3.5 h-3.5" />,
    group: "architecture",
  },
  {
    id: "beam",
    label: "Beam",
    icon: <PanelTop className="w-3.5 h-3.5" />,
    group: "architecture",
  },
  {
    id: "staircase",
    label: "Staircase",
    icon: <Footprints className="w-3.5 h-3.5 text-violet-400" />,
    group: "architecture",
  },
  {
    id: "slab",
    label: "Floor Slab",
    icon: <Layers className="w-3.5 h-3.5" />,
    group: "architecture",
  },
  {
    id: "balcony",
    label: "Balcony",
    icon: <SquareDashed className="w-3.5 h-3.5" />,
    group: "architecture",
  },
  {
    id: "ceiling",
    label: "Ceiling",
    icon: <Square className="w-3.5 h-3.5 opacity-70" />,
    group: "architecture",
  },
  {
    id: "roof",
    label: "Roof",
    icon: <Home className="w-3.5 h-3.5 text-orange-400" />,
    group: "architecture",
  },
  {
    id: "light",
    label: "Light",
    icon: <Lightbulb className="w-3.5 h-3.5 text-yellow-300" />,
    group: "architecture",
  },
  {
    id: "wall-split",
    label: "Split Wall",
    icon: <Split className="w-3.5 h-3.5" />,
    group: "wall-ops",
  },
  {
    id: "wall-trim",
    label: "Trim Wall",
    icon: <Scissors className="w-3.5 h-3.5" />,
    group: "wall-ops",
  },
  {
    id: "wall-extend",
    label: "Extend Wall",
    icon: <ArrowUpRight className="w-3.5 h-3.5" />,
    group: "wall-ops",
  },
  {
    id: "wall-offset",
    label: "Offset Wall",
    icon: <CopyPlus className="w-3.5 h-3.5" />,
    group: "wall-ops",
  },
  {
    id: "room",
    label: "Room",
    shortcut: "O",
    icon: <Hexagon className="w-3.5 h-3.5 text-emerald-400" />,
    group: "annotate",
  },
  {
    id: "dimension",
    label: "Dimension",
    shortcut: "D",
    icon: <ScanLine className="w-3.5 h-3.5" />,
    group: "annotate",
  },
  {
    id: "measure",
    label: "Measure",
    shortcut: "M",
    icon: <Ruler className="w-3.5 h-3.5" />,
    group: "annotate",
  },
];

export function LeftSidebar() {
  const leftSidebarTab = useCadStore((s) => s.leftSidebarTab);
  const setLeftSidebarTab = useCadStore((s) => s.setLeftSidebarTab);
  const activeTool = useCadStore((s) => s.activeTool);
  const selectedIds = useCadStore((s) => s.selectedIds);
  const objects = useCadStore((s) => s.history.present);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const unit = useCadStore((s) => s.settings.unit);
  const activeCatalogItemId = useCadStore((s) => s.activeCatalogItemId);
  const activeCustomModelId = useCadStore((s) => s.activeCustomModelId);
  const activeMepKind = useCadStore((s) => s.activeMepKind);
  const customModels = useCadStore((s) => s.customModels);

  const setActiveTool = useCadStore((s) => s.setActiveTool);
  const setSelectedIds = useCadStore((s) => s.setSelectedIds);
  const joinSelectedWalls = useCadStore((s) => s.joinSelectedWalls);
  const setActiveCatalogItem = useCadStore((s) => s.setActiveCatalogItem);
  const setActiveCustomModel = useCadStore((s) => s.setActiveCustomModel);
  const setActiveMepKind = useCadStore((s) => s.setActiveMepKind);
  const addCustomModel = useCadStore((s) => s.addCustomModel);
  const showToast = useCadStore((s) => s.showToast);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    FurnitureCategory | "all"
  >("all");
  const modelInputRef = useRef<HTMLInputElement>(null);

  const selectedWallCount = objects.filter(
    (o) => o.type === "wall" && selectedIds.includes(o.id)
  ).length;

  const mepClashes = useMemo(
    () => detectMepClashes(objects, activeFloorId),
    [objects, activeFloorId]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FURNITURE_CATALOG.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [search, categoryFilter]);

  const handleImportModelFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "glb" && ext !== "gltf" && ext !== "obj") {
      showToast("Supported 3D model formats: .glb, .gltf, .obj", "error");
      e.target.value = "";
      return;
    }

    try {
      const dataUrlOrText =
        ext === "obj"
          ? await file.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(file);
            });

      addCustomModel({
        id: generateId("mdl"),
        name: file.name.replace(/\.(glb|gltf|obj)$/i, ""),
        format: ext,
        dataUrlOrText,
        defaultWidthMm: 1000,
        defaultDepthMm: 1000,
        defaultHeightMm: 1000,
      });
    } catch {
      showToast("Failed to read 3D model file.", "error");
    } finally {
      e.target.value = "";
    }
  };

  const renderGroup = (
    title: string,
    group: ToolItem["group"],
    twoCol = false
  ) => {
    const items = TOOLS.filter((t) => t.group === group);
    return (
      <div className="mb-2.5">
        <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-cad-muted">
          {title}
        </div>
        <div
          className={
            twoCol ? "grid grid-cols-2 gap-1 px-1.5" : "space-y-0.5 px-1.5"
          }
        >
          {items.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                data-tool={tool.id}
                onClick={() => setActiveTool(tool.id)}
                title={
                  tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label
                }
                className={`flex items-center justify-between px-2 py-1.5 rounded text-[11px] transition-colors border ${
                  active
                    ? "bg-sky-500/15 border-sky-500/50 text-sky-300 font-medium"
                    : "bg-transparent border-transparent text-cad-muted hover:text-cad-text hover:bg-cad-panelAlt"
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  {tool.icon}
                  <span className="truncate">{tool.label}</span>
                </span>
                {tool.shortcut && !twoCol && (
                  <kbd
                    className={`text-[9px] font-mono-tabular px-1 py-0.5 rounded ${
                      active
                        ? "bg-sky-500/20 text-sky-300"
                        : "bg-cad-bg text-cad-muted border border-cad-border"
                    }`}
                  >
                    {tool.shortcut}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <aside className="w-56 shrink-0 bg-cad-panel border-r border-cad-border flex flex-col select-none z-10 overflow-hidden">
      {/* Tools / Furniture / MEP Tabs */}
      <div className="grid grid-cols-3 border-b border-cad-border bg-cad-panelAlt/60 shrink-0">
        <button
          type="button"
          onClick={() => setLeftSidebarTab("tools")}
          className={`py-2 px-1.5 flex items-center justify-center gap-1 text-[11px] font-medium border-b-2 transition-colors ${
            leftSidebarTab === "tools"
              ? "border-sky-400 text-sky-300 bg-cad-panel"
              : "border-transparent text-cad-muted hover:text-cad-text"
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Tools</span>
        </button>
        <button
          type="button"
          onClick={() => setLeftSidebarTab("library")}
          className={`py-2 px-1.5 flex items-center justify-center gap-1 text-[11px] font-medium border-b-2 transition-colors ${
            leftSidebarTab === "library"
              ? "border-amber-400 text-amber-300 bg-cad-panel"
              : "border-transparent text-cad-muted hover:text-cad-text"
          }`}
        >
          <Armchair className="w-3.5 h-3.5" />
          <span>Library</span>
        </button>
        <button
          type="button"
          onClick={() => setLeftSidebarTab("mep")}
          className={`py-2 px-1.5 flex items-center justify-center gap-1 text-[11px] font-medium border-b-2 transition-colors ${
            leftSidebarTab === "mep"
              ? "border-emerald-400 text-emerald-300 bg-cad-panel"
              : "border-transparent text-cad-muted hover:text-cad-text"
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>MEP</span>
          {mepClashes.length > 0 && (
            <span className="px-1 rounded-full bg-red-500 text-[9px] text-white font-bold">
              {mepClashes.length}
            </span>
          )}
        </button>
      </div>

      {leftSidebarTab === "tools" ? (
        <div className="py-2 flex-1 overflow-y-auto">
          {renderGroup("Navigation & Edit", "modify")}
          {renderGroup("2D CAD & Walls", "draw")}
          {renderGroup("Architecture", "architecture", true)}

          <div className="mb-2.5">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-cad-muted">
              Wall Operations
            </div>
            <div className="grid grid-cols-2 gap-1 px-1.5">
              {TOOLS.filter((t) => t.group === "wall-ops").map((tool) => {
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    data-tool={tool.id}
                    onClick={() => setActiveTool(tool.id)}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded text-[11px] transition-colors border ${
                      active
                        ? "bg-sky-500/15 border-sky-500/50 text-sky-300 font-medium"
                        : "bg-transparent border-transparent text-cad-muted hover:text-cad-text hover:bg-cad-panelAlt"
                    }`}
                  >
                    {tool.icon}
                    <span className="truncate">
                      {tool.label.replace(" Wall", "")}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="px-1.5 pt-1">
              <button
                type="button"
                onClick={() => joinSelectedWalls()}
                disabled={selectedWallCount !== 2}
                title="Select 2 walls then click Join to connect corners"
                className={`w-full flex items-center justify-center gap-1.5 px-2 py-1 rounded text-[11px] border transition-colors ${
                  selectedWallCount === 2
                    ? "bg-sky-500/15 border-sky-500/50 text-sky-300 hover:bg-sky-500/25"
                    : "bg-cad-bg/40 border-cad-border/50 text-cad-muted opacity-50 cursor-not-allowed"
                }`}
              >
                <Link2 className="w-3 h-3" />
                <span>Join 2 Walls</span>
              </button>
            </div>
          </div>

          {renderGroup("Rooms & Annotate", "annotate")}
        </div>
      ) : leftSidebarTab === "mep" ? (
        <div className="flex-1 overflow-y-auto p-2 space-y-3">
          {/* Clash Detection Panel */}
          <div
            className={`p-2 rounded border text-[11px] space-y-1.5 ${
              mepClashes.length > 0
                ? "bg-red-500/10 border-red-500/40"
                : "bg-emerald-500/10 border-emerald-500/30"
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5">
                <AlertTriangle
                  className={`w-3.5 h-3.5 ${
                    mepClashes.length > 0 ? "text-red-400" : "text-emerald-400"
                  }`}
                />
                <span>3D Clash Check</span>
              </span>
              <span className="font-mono-tabular">
                {mepClashes.length === 0 ? "0 Clear" : `${mepClashes.length} Clashes`}
              </span>
            </div>
            {mepClashes.length === 0 ? (
              <div className="text-[10px] text-cad-muted">
                No X/Y/Z overlaps with beams, columns, openings, or MEP runs.
              </div>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {mepClashes.map((cl) => (
                  <button
                    key={cl.id}
                    type="button"
                    onClick={() => setSelectedIds([cl.objectAId, cl.objectBId])}
                    className="w-full text-left p-1.5 rounded bg-cad-bg/80 hover:bg-cad-bg border border-red-500/30 text-[10px] transition-colors"
                  >
                    <div className="font-medium text-red-300 truncate">
                      {cl.objectAName} × {cl.objectBName}
                    </div>
                    <div className="text-cad-muted truncate">{cl.description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {(["electrical", "plumbing", "hvac"] as MepDiscipline[]).map((disc) => (
            <div key={disc} className="space-y-1">
              <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-cad-muted">
                {disc}
              </div>
              {MEP_CATALOG.filter((m) => m.discipline === disc).map((item) => {
                const active =
                  activeTool === "mep" && activeMepKind === item.kind;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => setActiveMepKind(item.kind)}
                    className={`w-full p-2 rounded border text-left transition-colors flex items-center gap-2 ${
                      active
                        ? "bg-emerald-500/15 border-emerald-400/60"
                        : "bg-cad-panelAlt/60 border-cad-border hover:border-cad-borderBright"
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-cad-text truncate">
                        {item.name}
                      </div>
                      <div className="text-[9px] font-mono-tabular text-cad-muted">
                        {item.isLinear ? "Linear Run (Multi-pt)" : "Point Fixture"} · Z{" "}
                        {formatDimension(item.defaultElevationMm, unit)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search & Category Filter */}
          <div className="p-2 border-b border-cad-border space-y-1.5 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-cad-muted absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search sofa, bed, sink..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-cad-bg border border-cad-border rounded pl-7 pr-2 py-1 text-xs text-cad-text focus:outline-none focus:border-amber-400"
              />
            </div>

            <select
              aria-label="Furniture Category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as FurnitureCategory | "all")
              }
              className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1 text-[11px] text-cad-text"
            >
              {(
                Object.keys(FURNITURE_CATEGORY_LABELS) as Array<
                  FurnitureCategory | "all"
                >
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {FURNITURE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => modelInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 py-1 px-2 rounded bg-cad-panelAlt hover:bg-[#1f2937] border border-cad-border text-[11px] text-sky-300"
            >
              <Upload className="w-3 h-3" /> Import GLB / GLTF / OBJ
            </button>
            <input
              ref={modelInputRef}
              type="file"
              accept=".glb,.gltf,.obj"
              onChange={handleImportModelFile}
              className="hidden"
            />
          </div>

          {/* Scrollable Furniture List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {customModels.length > 0 && (
              <div className="pb-2 border-b border-cad-border/70 space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                  Imported 3D Models
                </div>
                {customModels.map((m) => {
                  const active =
                    activeTool === "furniture" && activeCustomModelId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          "application/housecraft-custom-model",
                          m.id
                        );
                      }}
                      onClick={() => setActiveCustomModel(m.id)}
                      className={`w-full p-2 rounded border text-left transition-colors ${
                        active
                          ? "bg-sky-500/15 border-sky-500/50"
                          : "bg-cad-panelAlt/70 border-cad-border hover:border-cad-borderBright"
                      }`}
                    >
                      <div className="text-[11px] font-medium text-cad-text truncate">
                        {m.name}
                      </div>
                      <div className="text-[9px] font-mono-tabular text-sky-400 uppercase">
                        {m.format} · Click or Drag to Place
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="text-[10px] text-cad-muted px-0.5">
              Click to activate or drag onto 2D/3D canvas
            </div>

            {filteredCatalog.map((item) => {
              const active =
                activeTool === "furniture" &&
                !activeCustomModelId &&
                activeCatalogItemId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  draggable
                  data-catalog-item={item.id}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/housecraft-furniture",
                      item.id
                    );
                  }}
                  onClick={() => setActiveCatalogItem(item.id)}
                  className={`w-full p-2 rounded border text-left transition-colors flex items-center gap-2 ${
                    active
                      ? "bg-amber-500/15 border-amber-400/60"
                      : "bg-cad-panelAlt/60 border-cad-border hover:border-cad-borderBright"
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded border border-white/20 shrink-0"
                    style={{ backgroundColor: item.defaultColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-cad-text truncate">
                      {item.name}
                    </div>
                    <div className="text-[9px] font-mono-tabular text-cad-muted truncate">
                      {formatDimension(item.widthMm, unit)} ×{" "}
                      {formatDimension(item.depthMm, unit)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
