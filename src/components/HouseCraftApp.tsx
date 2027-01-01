"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import { useCadStore } from "@/store/useCadStore";
import { TopToolbar } from "@/components/TopToolbar";
import { LeftSidebar } from "@/components/LeftSidebar";
import { CadCanvas } from "@/components/CadCanvas";
import { RightPropertiesPanel } from "@/components/RightPropertiesPanel";
import { BottomStatusBar } from "@/components/BottomStatusBar";
import { ContextMenu } from "@/components/ContextMenu";
import { ProjectManagerModal } from "@/components/ProjectManagerModal";
import { ProjectSettingsModal } from "@/components/ProjectSettingsModal";
import { ExportModal } from "@/components/ExportModal";
import { BomModal } from "@/components/BomModal";

const Viewport3D = dynamic(
  () => import("@/components/Viewport3D").then((mod) => mod.Viewport3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 bg-cad-canvas flex items-center justify-center text-xs text-cad-muted">
        Loading 3D Architectural Engine...
      </div>
    ),
  }
);

export function HouseCraftApp() {
  const viewMode = useCadStore((s) => s.viewMode);
  const toast = useCadStore((s) => s.toast);
  const clearToast = useCadStore((s) => s.clearToast);
  const bootstrapPersistence = useCadStore((s) => s.bootstrapPersistence);
  const isDirty = useCadStore((s) => s.isDirty);
  const autoSaveEnabled = useCadStore((s) => s.autoSaveEnabled);
  const objects = useCadStore((s) => s.history.present);
  const recoveryOffer = useCadStore((s) => s.recoveryOffer);
  const acceptRecoveryDraft = useCadStore((s) => s.acceptRecoveryDraft);
  const dismissRecoveryDraft = useCadStore((s) => s.dismissRecoveryDraft);
  const writeRecoverySnapshot = useCadStore((s) => s.writeRecoverySnapshot);
  const saveProject = useCadStore((s) => s.saveProject);

  useEffect(() => {
    bootstrapPersistence();
  }, [bootstrapPersistence]);

  // Debounced crash-recovery draft & automatic project saving
  useEffect(() => {
    if (!isDirty) return;
    const recTimer = setTimeout(() => {
      writeRecoverySnapshot();
    }, 1000);
    const saveTimer = autoSaveEnabled
      ? setTimeout(() => {
          saveProject();
        }, 3000)
      : undefined;
    return () => {
      clearTimeout(recTimer);
      if (saveTimer) clearTimeout(saveTimer);
    };
  }, [isDirty, objects, autoSaveEnabled, writeRecoverySnapshot, saveProject]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 3200);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      const s = useCadStore.getState();

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        s.saveProject();
        return;
      }

      if (isEditingField) return;

      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === "z" && !e.shiftKey) {
          e.preventDefault();
          s.undo();
          return;
        }
        if (k === "y" || (k === "z" && e.shiftKey)) {
          e.preventDefault();
          s.redo();
          return;
        }
        if (k === "c") {
          e.preventDefault();
          s.copySelected();
          return;
        }
        if (k === "v") {
          e.preventDefault();
          s.pasteClipboard();
          return;
        }
        if (k === "d") {
          e.preventDefault();
          s.duplicateSelected();
          return;
        }
        if (k === "a") {
          e.preventDefault();
          s.selectAll();
          return;
        }
      }

      if (e.key === "Escape") {
        if (s.walkthroughMode) {
          s.setWalkthroughMode(false);
          return;
        }
        if (s.activeModal) {
          s.setActiveModal(null);
          return;
        }
        if (s.contextMenu) {
          s.setContextMenu(null);
          return;
        }
        if (s.draft.points.length > 0 || s.draft.measurementResult) {
          s.clearDraft();
          return;
        }
        s.clearSelection();
        return;
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        s.draft.points.length === 0
      ) {
        if (s.selectedIds.length > 0) {
          e.preventDefault();
          s.deleteSelected();
        }
        return;
      }

      if (s.draft.points.length > 0) {
        if (e.key === "Enter") {
          e.preventDefault();
          s.commitNumericDraft();
          return;
        }
        if (e.key === "Backspace") {
          e.preventDefault();
          s.backspaceNumericInput();
          return;
        }
        if (
          e.key.length === 1 &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          /^[0-9.'"ftincmex,\-\s]$/i.test(e.key)
        ) {
          e.preventDefault();
          s.appendNumericInput(e.key);
          return;
        }
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        switch (e.key.toLowerCase()) {
          case "v":
            s.setActiveTool("select");
            break;
          case "h":
            s.setActiveTool("pan");
            break;
          case "e":
            s.setActiveTool("eraser");
            break;
          case "l":
            s.setActiveTool("line");
            break;
          case "w":
            s.setActiveTool("wall");
            break;
          case "r":
            s.setActiveTool("rectangle");
            break;
          case "c":
            s.setActiveTool("circle");
            break;
          case "p":
            s.setActiveTool("polyline");
            break;
          case "d":
            s.setActiveTool("dimension");
            break;
          case "m":
            s.setActiveTool("measure");
            break;
          case "o":
            s.setActiveTool("room");
            break;
          case "f8":
            s.updateSettings({ orthoEnabled: !s.settings.orthoEnabled });
            break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-cad-bg text-cad-text overflow-hidden">
      <TopToolbar />

      {recoveryOffer && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-1.5 flex items-center justify-between text-xs z-30">
          <span className="text-amber-200">
            Found an unsaved recovery draft from{" "}
            {new Date(recoveryOffer.savedAt).toLocaleString()} (
            {recoveryOffer.project.name}).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={acceptRecoveryDraft}
              className="px-2.5 py-0.5 rounded bg-amber-500 text-slate-950 font-semibold"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={() => dismissRecoveryDraft()}
              className="px-2 py-0.5 rounded border border-amber-500/40 text-amber-200"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar />
        {viewMode === "2d" && <CadCanvas />}
        {viewMode === "3d" && <Viewport3D />}
        {viewMode === "split" && (
          <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
            <CadCanvas />
            <div className="w-1 bg-cad-border shrink-0" />
            <Viewport3D compact />
          </div>
        )}
        <RightPropertiesPanel />
      </main>

      <BottomStatusBar />

      <ContextMenu />
      <ProjectManagerModal />
      <ProjectSettingsModal />
      <ExportModal />
      <BomModal />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-11 right-80 z-50 px-3 py-2 rounded-md border shadow-xl text-xs font-medium transition-all ${
            toast.kind === "error"
              ? "bg-red-950/95 border-red-500/50 text-red-200"
              : toast.kind === "success"
              ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-200"
              : "bg-cad-panel/95 border-cad-borderBright text-cad-text"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
