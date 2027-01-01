"use client";

import React, { useEffect, useState } from "react";
import { Settings, X } from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import {
  UNIT_LABELS,
  formatDimensionValue,
  parseDimensionInput,
} from "@/engine/units";
import type { Unit } from "@/types/cad";

export function ProjectSettingsModal() {
  const activeModal = useCadStore((s) => s.activeModal);
  const setActiveModal = useCadStore((s) => s.setActiveModal);
  const projectName = useCadStore((s) => s.projectName);
  const settings = useCadStore((s) => s.settings);
  const renameProject = useCadStore((s) => s.renameProject);
  const setUnit = useCadStore((s) => s.setUnit);
  const updateSettings = useCadStore((s) => s.updateSettings);
  const updateSnapSettings = useCadStore((s) => s.updateSnapSettings);
  const showToast = useCadStore((s) => s.showToast);

  const [nameInput, setNameInput] = useState(projectName);
  const [gridSpacingInput, setGridSpacingInput] = useState("");
  const [wallThickInput, setWallThickInput] = useState("");
  const [wallHeightInput, setWallHeightInput] = useState("");
  const [majorEvery, setMajorEvery] = useState(settings.majorGridEvery);

  useEffect(() => {
    if (activeModal === "settings") {
      setNameInput(projectName);
      setGridSpacingInput(
        formatDimensionValue(settings.gridSpacingMm, settings.unit)
      );
      setWallThickInput(
        formatDimensionValue(settings.defaultWallThicknessMm, settings.unit)
      );
      setWallHeightInput(
        formatDimensionValue(settings.defaultWallHeightMm, settings.unit)
      );
      setMajorEvery(settings.majorGridEvery);
    }
  }, [activeModal, projectName, settings]);

  if (activeModal !== "settings") return null;

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim()) renameProject(nameInput.trim());

    const parsedGrid = parseDimensionInput(gridSpacingInput, settings.unit);
    const parsedThick = parseDimensionInput(wallThickInput, settings.unit);
    const parsedHeight = parseDimensionInput(wallHeightInput, settings.unit);

    updateSettings({
      gridSpacingMm:
        parsedGrid && parsedGrid >= 1 ? parsedGrid : settings.gridSpacingMm,
      majorGridEvery: Math.max(2, Math.min(20, majorEvery || 4)),
      defaultWallThicknessMm:
        parsedThick && parsedThick >= 20
          ? parsedThick
          : settings.defaultWallThicknessMm,
      defaultWallHeightMm:
        parsedHeight && parsedHeight >= 200
          ? parsedHeight
          : settings.defaultWallHeightMm,
    });
    setActiveModal(null);
    showToast("Updated project settings", "success");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleApply}
        className="bg-cad-panel border border-cad-borderBright rounded-lg shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-cad-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-cad-text">
              Project & Drafting Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="p-1 rounded hover:bg-cad-panelAlt text-cad-muted hover:text-cad-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div>
            <label className="block text-[11px] text-cad-muted mb-1">
              Project Name
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full bg-cad-bg border border-cad-border rounded px-2.5 py-1.5 text-cad-text focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-cad-muted mb-1">
                Drawing Unit
              </label>
              <select
                value={settings.unit}
                onChange={(e) => {
                  const nextU = e.target.value as Unit;
                  setUnit(nextU);
                }}
                className="w-full bg-cad-bg border border-cad-border rounded px-2 py-1.5 text-cad-text"
              >
                {(Object.keys(UNIT_LABELS) as Unit[]).map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABELS[u]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-cad-muted mb-1">
                Grid Spacing ({settings.unit})
              </label>
              <input
                type="text"
                value={gridSpacingInput}
                onChange={(e) => setGridSpacingInput(e.target.value)}
                className="w-full bg-cad-bg border border-cad-border rounded px-2.5 py-1.5 font-mono-tabular text-cad-text"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-cad-muted mb-1">
                Major Grid Every
              </label>
              <input
                type="number"
                min={2}
                max={20}
                value={majorEvery}
                onChange={(e) => setMajorEvery(parseInt(e.target.value, 10))}
                className="w-full bg-cad-bg border border-cad-border rounded px-2.5 py-1.5 font-mono-tabular text-cad-text"
              />
            </div>
            <div>
              <label className="block text-[11px] text-cad-muted mb-1">
                Wall Thick ({settings.unit})
              </label>
              <input
                type="text"
                value={wallThickInput}
                onChange={(e) => setWallThickInput(e.target.value)}
                className="w-full bg-cad-bg border border-cad-border rounded px-2.5 py-1.5 font-mono-tabular text-cad-text"
              />
            </div>
            <div>
              <label className="block text-[11px] text-cad-muted mb-1">
                Wall Height ({settings.unit})
              </label>
              <input
                type="text"
                value={wallHeightInput}
                onChange={(e) => setWallHeightInput(e.target.value)}
                className="w-full bg-cad-bg border border-cad-border rounded px-2.5 py-1.5 font-mono-tabular text-cad-text"
              />
            </div>
          </div>

          <div className="border-t border-cad-border pt-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-cad-muted">
              Workspace & Snapping
            </div>
            <div className="grid grid-cols-2 gap-2">
              <ToggleCheckbox
                label="Show Grid"
                checked={settings.showGrid}
                onChange={(v) => updateSettings({ showGrid: v })}
              />
              <ToggleCheckbox
                label="Show Rulers"
                checked={settings.showRulers}
                onChange={(v) => updateSettings({ showRulers: v })}
              />
              <ToggleCheckbox
                label="Snap Enabled"
                checked={settings.snap.enabled}
                onChange={(v) => updateSnapSettings({ enabled: v })}
              />
              <ToggleCheckbox
                label="Grid Snap"
                checked={settings.snap.grid}
                onChange={(v) => updateSnapSettings({ grid: v })}
              />
              <ToggleCheckbox
                label="Endpoint Snap"
                checked={settings.snap.endpoint}
                onChange={(v) => updateSnapSettings({ endpoint: v })}
              />
              <ToggleCheckbox
                label="Midpoint Snap"
                checked={settings.snap.midpoint}
                onChange={(v) => updateSnapSettings({ midpoint: v })}
              />
              <ToggleCheckbox
                label="Intersection Snap"
                checked={settings.snap.intersection}
                onChange={(v) => updateSnapSettings({ intersection: v })}
              />
              <ToggleCheckbox
                label="Object / Center"
                checked={settings.snap.object}
                onChange={(v) => updateSnapSettings({ object: v })}
              />
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-cad-border bg-cad-panelAlt/40 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="px-3 py-1.5 rounded border border-cad-border text-xs text-cad-muted hover:text-cad-text"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
          >
            Apply Settings
          </button>
        </div>
      </form>
    </div>
  );
}

function ToggleCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-cad-text cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-cad-border bg-cad-bg"
      />
      <span>{label}</span>
    </label>
  );
}
