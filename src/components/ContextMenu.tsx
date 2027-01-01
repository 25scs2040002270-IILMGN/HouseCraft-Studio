"use client";

import React from "react";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ClipboardPaste,
  Copy,
  Files,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Link2,
  Maximize2,
  RotateCcw,
  RotateCw,
  Trash2,
  Ungroup,
  X,
} from "lucide-react";
import { useCadStore } from "@/store/useCadStore";

export function ContextMenu() {
  const contextMenu = useCadStore((s) => s.contextMenu);
  const selectedIds = useCadStore((s) => s.selectedIds);
  const objects = useCadStore((s) => s.history.present);
  const clipboard = useCadStore((s) => s.clipboard);
  const draftPoints = useCadStore((s) => s.draft.points);

  const setContextMenu = useCadStore((s) => s.setContextMenu);
  const copySelected = useCadStore((s) => s.copySelected);
  const pasteClipboard = useCadStore((s) => s.pasteClipboard);
  const duplicateSelected = useCadStore((s) => s.duplicateSelected);
  const rotateSelected = useCadStore((s) => s.rotateSelected);
  const mirrorSelected = useCadStore((s) => s.mirrorSelected);
  const groupSelected = useCadStore((s) => s.groupSelected);
  const ungroupSelected = useCadStore((s) => s.ungroupSelected);
  const joinSelectedWalls = useCadStore((s) => s.joinSelectedWalls);
  const bringSelectedToFront = useCadStore((s) => s.bringSelectedToFront);
  const sendSelectedToBack = useCadStore((s) => s.sendSelectedToBack);
  const deleteSelected = useCadStore((s) => s.deleteSelected);
  const zoomToFit = useCadStore((s) => s.zoomToFit);
  const clearDraft = useCadStore((s) => s.clearDraft);
  const clearSelection = useCadStore((s) => s.clearSelection);

  if (!contextMenu) return null;

  const hasSelection = selectedIds.length > 0;
  const selectedObjs = objects.filter((o) => selectedIds.includes(o.id));
  const wallCount = selectedObjs.filter((o) => o.type === "wall").length;
  const hasGroup = selectedObjs.some((o) => Boolean(o.groupId));

  const menuWidth = 220;
  const menuHeight = hasSelection ? 390 : 120;
  const left =
    typeof window !== "undefined"
      ? Math.min(contextMenu.screenX, window.innerWidth - menuWidth - 12)
      : contextMenu.screenX;
  const top =
    typeof window !== "undefined"
      ? Math.min(contextMenu.screenY, window.innerHeight - menuHeight - 12)
      : contextMenu.screenY;

  return (
    <div
      className="fixed z-50 bg-cad-panel border border-cad-borderBright rounded-md shadow-2xl py-1 w-[220px] text-xs select-none"
      style={{ left, top }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {hasSelection && (
        <>
          <MenuItem
            icon={<Files className="w-3.5 h-3.5" />}
            label="Duplicate"
            shortcut="Ctrl+D"
            onClick={duplicateSelected}
          />
          <MenuItem
            icon={<Copy className="w-3.5 h-3.5" />}
            label="Copy"
            shortcut="Ctrl+C"
            onClick={() => {
              copySelected();
              setContextMenu(null);
            }}
          />
          <MenuItem
            icon={<RotateCw className="w-3.5 h-3.5" />}
            label="Rotate 90° CW"
            onClick={() => rotateSelected(90)}
          />
          <MenuItem
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            label="Rotate 90° CCW"
            onClick={() => rotateSelected(-90)}
          />
          <MenuItem
            icon={<FlipHorizontal2 className="w-3.5 h-3.5" />}
            label="Mirror Horizontal"
            onClick={() => mirrorSelected("horizontal")}
          />
          <MenuItem
            icon={<FlipVertical2 className="w-3.5 h-3.5" />}
            label="Mirror Vertical"
            onClick={() => mirrorSelected("vertical")}
          />
          {wallCount === 2 && (
            <MenuItem
              icon={<Link2 className="w-3.5 h-3.5 text-sky-400" />}
              label="Join 2 Walls"
              onClick={() => joinSelectedWalls()}
            />
          )}
          {selectedIds.length >= 2 && (
            <MenuItem
              icon={<Group className="w-3.5 h-3.5" />}
              label="Group Selection"
              onClick={groupSelected}
            />
          )}
          {hasGroup && (
            <MenuItem
              icon={<Ungroup className="w-3.5 h-3.5" />}
              label="Ungroup"
              onClick={ungroupSelected}
            />
          )}
          <MenuItem
            icon={<ArrowUpToLine className="w-3.5 h-3.5" />}
            label="Bring to Front"
            onClick={bringSelectedToFront}
          />
          <MenuItem
            icon={<ArrowDownToLine className="w-3.5 h-3.5" />}
            label="Send to Back"
            onClick={sendSelectedToBack}
          />
          <div className="my-1 border-t border-cad-border" />
          <MenuItem
            icon={<Trash2 className="w-3.5 h-3.5 text-red-400" />}
            label="Delete"
            shortcut="Del"
            danger
            onClick={deleteSelected}
          />
          <div className="my-1 border-t border-cad-border" />
        </>
      )}

      <MenuItem
        icon={<ClipboardPaste className="w-3.5 h-3.5" />}
        label="Paste"
        shortcut="Ctrl+V"
        disabled={clipboard.length === 0}
        onClick={pasteClipboard}
      />
      <MenuItem
        icon={<Maximize2 className="w-3.5 h-3.5" />}
        label="Zoom to Fit"
        onClick={() => {
          zoomToFit();
          setContextMenu(null);
        }}
      />
      {(draftPoints.length > 0 || hasSelection) && (
        <MenuItem
          icon={<X className="w-3.5 h-3.5" />}
          label={draftPoints.length > 0 ? "Cancel Drawing" : "Clear Selection"}
          shortcut="Esc"
          onClick={() => {
            if (draftPoints.length > 0) clearDraft();
            else clearSelection();
            setContextMenu(null);
          }}
        />
      )}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  shortcut,
  onClick,
  disabled,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full px-3 py-1.5 flex items-center justify-between text-left transition-colors ${
        disabled
          ? "opacity-35 cursor-not-allowed text-cad-muted"
          : danger
          ? "text-red-400 hover:bg-red-500/15"
          : "text-cad-text hover:bg-cad-panelAlt"
      }`}
    >
      <span className="flex items-center gap-2">
        {icon}
        <span>{label}</span>
      </span>
      {shortcut && (
        <span className="text-[10px] font-mono-tabular text-cad-muted">
          {shortcut}
        </span>
      )}
    </button>
  );
}
