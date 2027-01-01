"use client";

import React, { useRef, useState } from "react";
import {
  Box,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Upload,
  X,
} from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import {
  exportProjectToJson,
  parseAndValidateProjectJson,
} from "@/persistence/indexedDb";
import { exportFloorToDxf } from "@/export/dxfExporter";
import { exportFloorSheetPdf } from "@/export/pdfSheetExporter";
import { exportProjectToGltf } from "@/export/gltfExporter";

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportModal() {
  const activeModal = useCadStore((s) => s.activeModal);
  const setActiveModal = useCadStore((s) => s.setActiveModal);
  const getSerializableProject = useCadStore((s) => s.getSerializableProject);
  const importProject = useCadStore((s) => s.importProject);
  const showToast = useCadStore((s) => s.showToast);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  if (activeModal !== "export") return null;

  const project = getSerializableProject();
  const safeBase = project.name.replace(/[^a-z0-9-_]+/gi, "_");

  const handleDownloadJson = () => {
    const json = exportProjectToJson(project);
    triggerBlobDownload(
      new Blob([json], { type: "application/json" }),
      `${safeBase}.housecraft.json`
    );
    showToast("Exported project JSON", "success");
  };

  const handleDownloadSvg = () => {
    const svgEl = document.getElementById("cad-workspace-svg");
    if (!svgEl) {
      showToast("Switch to 2D Plan or Split view to export SVG.", "error");
      return;
    }
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    triggerBlobDownload(
      new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }),
      `${safeBase}.svg`
    );
    showToast("Exported 2D drawing as SVG", "success");
  };

  const handleDownloadDxf = () => {
    const dxf = exportFloorToDxf(project);
    triggerBlobDownload(
      new Blob([dxf], { type: "application/dxf" }),
      `${safeBase}.dxf`
    );
    showToast("Exported AutoCAD-compatible DXF", "success");
  };

  const handleDownloadPdf = () => {
    const doc = exportFloorSheetPdf(project);
    doc.save(`${safeBase}_sheet.pdf`);
    showToast("Exported PDF architectural sheet", "success");
  };

  const handleDownloadImage = (format: "png" | "jpeg") => {
    const mime = format === "png" ? "image/png" : "image/jpeg";
    const ext = format === "png" ? "png" : "jpg";
    const glCanvas = document.querySelector(
      "#housecraft-3d-canvas canvas"
    ) as HTMLCanvasElement | null;

    if (glCanvas) {
      glCanvas.toBlob(
        (blob) => {
          if (!blob) {
            showToast("Could not capture 3D render.", "error");
            return;
          }
          triggerBlobDownload(blob, `${safeBase}_3d.${ext}`);
          showToast(`Exported 3D ${ext.toUpperCase()} render`, "success");
        },
        mime,
        0.95
      );
      return;
    }

    // Fallback: rasterize 2D SVG canvas to PNG/JPG
    const svgEl = document.getElementById("cad-workspace-svg");
    if (!svgEl) {
      showToast("No active 2D or 3D canvas available to capture.", "error");
      return;
    }
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = svgEl.clientWidth || 1200;
      c.height = svgEl.clientHeight || 800;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#0a0e14";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(
          (blob) => {
            if (blob) {
              triggerBlobDownload(blob, `${safeBase}_2d.${ext}`);
              showToast(`Exported 2D ${ext.toUpperCase()} image`, "success");
            }
          },
          mime,
          0.95
        );
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleDownload3DModel = async (binary: boolean) => {
    setBusy(true);
    try {
      const result = await exportProjectToGltf(project, binary);
      if (result instanceof ArrayBuffer) {
        triggerBlobDownload(
          new Blob([result], { type: "model/gltf-binary" }),
          `${safeBase}.glb`
        );
        showToast("Exported 3D GLB model", "success");
      } else {
        triggerBlobDownload(
          new Blob([result], { type: "model/gltf+json" }),
          `${safeBase}.gltf`
        );
        showToast("Exported 3D GLTF model", "success");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to export 3D model",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      <div className="bg-cad-panel border border-cad-borderBright rounded-lg shadow-2xl w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-cad-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-cad-text">
              Export & Import Documentation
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

        <div className="p-4 space-y-2.5 text-xs overflow-y-auto">
          <ExportOption
            icon={<FileText className="w-5 h-5 text-rose-400" />}
            title="PDF Architectural Drawing Sheet (.pdf)"
            desc="A3 sheet with scaled plan, title block, dimensions, room schedule & legend."
            onClick={handleDownloadPdf}
          />
          <ExportOption
            icon={<FileSpreadsheet className="w-5 h-5 text-amber-400" />}
            title="DXF 2D CAD Drawing (.dxf)"
            desc="AutoCAD-compatible multi-layer ASCII DXF in millimetre units."
            onClick={handleDownloadDxf}
          />
          <div className="grid grid-cols-2 gap-2">
            <ExportOption
              icon={<Box className="w-4 h-4 text-sky-400" />}
              title="3D Model (.glb)"
              desc="Binary GLTF 3D building."
              disabled={busy}
              onClick={() => handleDownload3DModel(true)}
            />
            <ExportOption
              icon={<Box className="w-4 h-4 text-cyan-400" />}
              title="3D Model (.gltf)"
              desc="JSON GLTF 3D scene."
              disabled={busy}
              onClick={() => handleDownload3DModel(false)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ExportOption
              icon={<ImageIcon className="w-4 h-4 text-emerald-400" />}
              title="Render Image (.png)"
              desc="High-res 3D or 2D PNG."
              onClick={() => handleDownloadImage("png")}
            />
            <ExportOption
              icon={<ImageIcon className="w-4 h-4 text-lime-400" />}
              title="Render Image (.jpg)"
              desc="Compressed JPG snapshot."
              onClick={() => handleDownloadImage("jpeg")}
            />
          </div>
          <ExportOption
            icon={<FileCode2 className="w-5 h-5 text-emerald-400" />}
            title="2D Vector SVG (.svg)"
            desc="Scalable vector snapshot of the active 2D floor plan."
            onClick={handleDownloadSvg}
          />
          <ExportOption
            icon={<FileJson className="w-5 h-5 text-sky-400" />}
            title="Editable Project JSON (.housecraft.json)"
            desc="Complete lossless project data, floors, materials, lighting & furniture."
            onClick={handleDownloadJson}
          />

          <div className="pt-1 border-t border-cad-border">
            <ExportOption
              icon={<Upload className="w-5 h-5 text-amber-400" />}
              title="Import Project JSON"
              desc="Load a previously exported HouseCraft Studio file."
              onClick={() => fileInputRef.current?.click()}
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
}

function ExportOption({
  icon,
  title,
  desc,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="w-full p-2.5 rounded bg-cad-panelAlt hover:bg-[#1f2937] border border-cad-border flex items-center gap-3 text-left transition-colors disabled:opacity-40"
    >
      <div className="p-1.5 rounded bg-cad-bg border border-cad-border shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="font-semibold text-cad-text truncate">{title}</div>
        <div className="text-[11px] text-cad-muted truncate">{desc}</div>
      </div>
    </button>
  );
}
