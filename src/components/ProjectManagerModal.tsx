"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  History,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import {
  deleteProjectFromDb,
  duplicateProjectInDb,
  exportProjectToJson,
  getProjectFromDb,
  parseAndValidateProjectJson,
  renameProjectInDb,
} from "@/persistence/indexedDb";
import type { Unit } from "@/types/cad";

export function ProjectManagerModal() {
  const activeModal = useCadStore((s) => s.activeModal);
  const setActiveModal = useCadStore((s) => s.setActiveModal);
  const savedProjects = useCadStore((s) => s.savedProjects);
  const currentProjectId = useCadStore((s) => s.projectId);
  const newProject = useCadStore((s) => s.newProject);
  const loadProject = useCadStore((s) => s.loadProject);
  const refreshProjectList = useCadStore((s) => s.refreshProjectList);
  const importProject = useCadStore((s) => s.importProject);
  const renameCurrentProject = useCadStore((s) => s.renameProject);
  const showToast = useCadStore((s) => s.showToast);
  const snapshots = useCadStore((s) => s.snapshots);
  const autoSaveEnabled = useCadStore((s) => s.autoSaveEnabled);
  const setAutoSaveEnabled = useCadStore((s) => s.setAutoSaveEnabled);
  const createSnapshot = useCadStore((s) => s.createSnapshot);
  const restoreSnapshot = useCadStore((s) => s.restoreSnapshot);
  const removeSnapshot = useCadStore((s) => s.removeSnapshot);

  const [newName, setNewName] = useState("");
  const [snapLabel, setSnapLabel] = useState("");
  const [newUnit, setNewUnit] = useState<Unit>("ft");
  const [useStarter, setUseStarter] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (activeModal !== "projects") return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await newProject(newName.trim() || "Untitled Residence", newUnit, useStarter);
    setNewName("");
    setActiveModal(null);
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    await renameProjectInDb(id, trimmed);
    if (id === currentProjectId) {
      renameCurrentProject(trimmed);
    }
    await refreshProjectList();
    setEditingId(null);
    showToast(`Renamed project to "${trimmed}"`, "success");
  };

  const handleDuplicate = async (id: string) => {
    const copy = await duplicateProjectInDb(id);
    await refreshProjectList();
    if (copy) {
      showToast(`Duplicated "${copy.name}"`, "success");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    await deleteProjectFromDb(id);
    await refreshProjectList();
    showToast(`Deleted "${name}"`, "info");
  };

  const handleExportOne = async (id: string) => {
    const proj = await getProjectFromDb(id);
    if (!proj) return;
    const json = exportProjectToJson(proj);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${proj.name.replace(/[^a-z0-9-_]+/gi, "_")}.housecraft.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const proj = parseAndValidateProjectJson(text);
      await importProject(proj);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to import JSON",
        "error"
      );
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-cad-panel border border-cad-borderBright rounded-lg shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-cad-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-cad-text">
              Local Project Manager (IndexedDB)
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

        {/* Create New Project Bar */}
        <form
          onSubmit={handleCreate}
          className="p-4 border-b border-cad-border bg-cad-panelAlt/50 space-y-3"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-cad-muted">
            Create New Project
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Project name (e.g. Oakwood Villa)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 min-w-[180px] bg-cad-bg border border-cad-border rounded px-2.5 py-1.5 text-xs text-cad-text focus:outline-none focus:border-sky-500"
            />
            <select
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value as Unit)}
              className="bg-cad-bg border border-cad-border rounded px-2 py-1.5 text-xs text-cad-text"
            >
              <option value="ft">Feet (ft)</option>
              <option value="in">Inches (in)</option>
              <option value="mm">Millimetres (mm)</option>
              <option value="cm">Centimetres (cm)</option>
              <option value="m">Metres (m)</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-cad-muted cursor-pointer px-1">
              <input
                type="checkbox"
                checked={useStarter}
                onChange={(e) => setUseStarter(e.target.checked)}
              />
              <span>Sample plan</span>
            </label>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> Create
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cad-bg hover:bg-cad-panelAlt border border-cad-border text-cad-text text-xs transition-colors"
            >
              <Upload className="w-3.5 h-3.5" /> Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </form>

        {/* Project List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {savedProjects.length === 0 ? (
            <div className="text-center py-8 text-xs text-cad-muted">
              No saved local projects yet. Create one above or click Save on the
              toolbar.
            </div>
          ) : (
            savedProjects.map((p) => {
              const isCurrent = p.id === currentProjectId;
              const isEditing = editingId === p.id;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded border transition-colors ${
                    isCurrent
                      ? "bg-sky-500/10 border-sky-500/40"
                      : "bg-cad-panelAlt/60 border-cad-border hover:border-cad-borderBright"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingName}
                          autoFocus
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleRenameSubmit(p.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="bg-cad-bg border border-sky-500 rounded px-2 py-0.5 text-xs text-cad-text w-56"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameSubmit(p.id)}
                          className="p-1 rounded bg-sky-500 text-slate-950"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-cad-text truncate">
                          {p.name}
                        </span>
                        {isCurrent && (
                          <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 text-[10px]">
                            Active
                          </span>
                        )}
                      </div>
                    )}
                    <div className="text-[11px] text-cad-muted font-mono-tabular mt-0.5">
                      {p.objectCount} objects · {p.floorCount ?? 1} floor(s) · Unit:{" "}
                      {p.unit} · Updated{" "}
                      {new Date(p.updatedAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => loadProject(p.id)}
                        className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-medium"
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(p.id);
                        setEditingName(p.name);
                      }}
                      title="Rename"
                      className="p-1.5 rounded hover:bg-cad-bg text-cad-muted hover:text-cad-text"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(p.id)}
                      title="Duplicate"
                      className="p-1.5 rounded hover:bg-cad-bg text-cad-muted hover:text-cad-text"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportOne(p.id)}
                      title="Export JSON"
                      className="p-1.5 rounded hover:bg-cad-bg text-cad-muted hover:text-cad-text"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id, p.name)}
                      title="Delete Project"
                      className="p-1.5 rounded hover:bg-red-500/15 text-cad-muted hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {/* Version History & Snapshots */}
          <div className="pt-3 mt-3 border-t border-cad-border space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cad-muted">
                <History className="w-3.5 h-3.5 text-sky-400" />
                Version History (Active Project)
              </span>
              <label className="flex items-center gap-1.5 text-[11px] text-cad-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSaveEnabled}
                  onChange={(e) => setAutoSaveEnabled(e.target.checked)}
                />
                <span>Auto-Save</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Snapshot label (optional)"
                value={snapLabel}
                onChange={(e) => setSnapLabel(e.target.value)}
                className="flex-1 bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
              />
              <button
                type="button"
                onClick={async () => {
                  await createSnapshot(snapLabel);
                  setSnapLabel("");
                }}
                className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-medium"
              >
                Save Snapshot
              </button>
            </div>
            {snapshots.length > 0 && (
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-cad-bg border border-cad-border text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-cad-text truncate">
                        {snap.label}
                      </div>
                      <div className="text-[10px] text-cad-muted font-mono-tabular">
                        {new Date(snap.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => restoreSnapshot(snap)}
                        className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      >
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSnapshot(snap.id)}
                        className="p-1 rounded text-cad-muted hover:text-red-400"
                        title="Delete snapshot"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
