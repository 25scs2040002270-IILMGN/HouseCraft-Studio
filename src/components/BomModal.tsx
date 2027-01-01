"use client";

import React, { useMemo, useState } from "react";
import { Calculator, Download, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useCadStore } from "@/store/useCadStore";
import {
  BomCategory,
  computeProjectBom,
  exportBomToCsv,
  getBomRateCatalog,
} from "@/engine/bom";

const CURRENCIES = ["$", "€", "£", "₹"];

const CATEGORY_ORDER: BomCategory[] = [
  "Walls",
  "Flooring & Ceilings",
  "Doors & Windows",
  "Structure",
  "Roofing",
  "MEP",
  "Furniture & Lighting",
];

export function BomModal() {
  const activeModal = useCadStore((s) => s.activeModal);
  const setActiveModal = useCadStore((s) => s.setActiveModal);
  const projectId = useCadStore((s) => s.projectId);
  const projectName = useCadStore((s) => s.projectName);
  const createdAt = useCadStore((s) => s.createdAt);
  const updatedAt = useCadStore((s) => s.updatedAt);
  const settings = useCadStore((s) => s.settings);
  const layers = useCadStore((s) => s.layers);
  const floors = useCadStore((s) => s.floors);
  const activeFloorId = useCadStore((s) => s.activeFloorId);
  const objects = useCadStore((s) => s.history.present);
  const viewport = useCadStore((s) => s.viewport);
  const updateSettings = useCadStore((s) => s.updateSettings);
  const updateObject = useCadStore((s) => s.updateObject);
  const showToast = useCadStore((s) => s.showToast);

  const [tab, setTab] = useState<"takeoff" | "rates">("takeoff");
  const currency = settings.bomCurrency ?? "$";
  const customRates = settings.bomRates ?? {};
  const hasCustomRates = Object.keys(customRates).length > 0;

  const bom = useMemo(() => {
    return computeProjectBom(
      {
        id: projectId,
        name: projectName,
        schemaVersion: 3,
        createdAt,
        updatedAt,
        settings,
        layers,
        floors,
        activeFloorId,
        objects,
        viewport,
      },
      currency
    );
  }, [
    projectId,
    projectName,
    createdAt,
    updatedAt,
    settings,
    layers,
    floors,
    activeFloorId,
    objects,
    viewport,
    currency,
  ]);

  const rateCatalog = useMemo(() => getBomRateCatalog(), []);

  if (activeModal !== "bom") return null;

  const setMaterialRate = (rateKey: string, val: number) => {
    updateSettings({
      bomRates: {
        ...customRates,
        [rateKey]: Math.max(0, Number.isFinite(val) ? val : 0),
      },
    });
  };

  const resetRateKey = (rateKey: string) => {
    const next = { ...customRates };
    delete next[rateKey];
    updateSettings({ bomRates: next });
  };

  const resetAllRates = () => {
    updateSettings({ bomRates: {} });
    showToast("Reset material & item rates to defaults.", "info");
  };

  const handleExportCsv = () => {
    const csv = exportBomToCsv(bom, projectName);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = projectName.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
    a.download = `${safeName}_bom.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported Bill of Materials CSV.", "success");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bill of Materials & Cost Estimation"
    >
      <div className="w-full max-w-4xl max-h-[88vh] bg-cad-panel border border-cad-borderBright rounded-lg shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-cad-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-cad-text">
                Bill of Materials &amp; Custom Rate Card
              </h2>
              <p className="text-[11px] text-cad-muted">
                Edit any material or item rate inline to recalculate subtotals and project estimate in real time.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="BOM Currency"
              value={currency}
              onChange={(e) => updateSettings({ bomCurrency: e.target.value })}
              className="bg-cad-bg border border-cad-border rounded px-2 py-1 text-xs text-cad-text"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} Currency
                </option>
              ))}
            </select>

            {hasCustomRates && (
              <button
                type="button"
                onClick={resetAllRates}
                title="Reset all custom material rates to default"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-cad-panelAlt hover:bg-[#232e3e] border border-cad-border text-xs text-cad-muted hover:text-cad-text transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Rates
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close BOM modal"
              className="p-1.5 rounded text-cad-muted hover:text-cad-text hover:bg-cad-panelAlt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Summary Strip */}
        <div className="px-5 py-3 bg-cad-bg/60 border-b border-cad-border grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {CATEGORY_ORDER.map((cat) => (
            <div
              key={cat}
              className="p-2 rounded bg-cad-panelAlt border border-cad-border"
            >
              <div className="text-[10px] text-cad-muted truncate" title={cat}>
                {cat}
              </div>
              <div className="text-xs font-mono-tabular font-semibold text-cad-text mt-0.5">
                {bom.currency}
                {bom.categoryTotals[cat].toLocaleString()}
              </div>
            </div>
          ))}
          <div className="p-2 rounded bg-emerald-500/15 border border-emerald-500/40">
            <div className="text-[10px] text-emerald-300 font-semibold">
              Estimated Total
            </div>
            <div className="text-sm font-mono-tabular font-bold text-emerald-300 mt-0.5">
              {bom.currency}
              {bom.totalCost.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Sub-view Switcher */}
        <div className="px-5 pt-2.5 border-b border-cad-border flex items-center gap-2 bg-cad-panelAlt/40">
          <button
            type="button"
            onClick={() => setTab("takeoff")}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              tab === "takeoff"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-cad-muted hover:text-cad-text"
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Project Takeoff ({bom.items.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("rates")}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
              tab === "rates"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-cad-muted hover:text-cad-text"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Material &amp; Item Rate Card ({rateCatalog.length})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "takeoff" ? (
            bom.items.length === 0 ? (
              <div className="text-center py-12 text-xs text-cad-muted border border-dashed border-cad-border rounded">
                Draw walls, rooms, roofs, MEP lines, or furniture to generate a live cost estimate.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-cad-border text-[11px] uppercase tracking-wider text-cad-muted">
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Specification</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3">Unit</th>
                    <th className="py-2 px-3 text-right">Unit Rate ({bom.currency})</th>
                    <th className="py-2 pl-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cad-border/50">
                  {bom.items.map((row) => {
                    const isOverridden =
                      row.objectId !== undefined ||
                      customRates[row.rateKey] !== undefined;
                    return (
                      <tr key={row.id} className="hover:bg-cad-panelAlt/50">
                        <td className="py-2 pr-3 text-cad-muted">{row.category}</td>
                        <td className="py-2 pr-3 font-medium text-cad-text">
                          {row.item}
                        </td>
                        <td className="py-2 pr-3 text-cad-muted font-mono-tabular text-[11px]">
                          {row.spec}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular">
                          {row.quantity.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-cad-muted">{row.unitLabel}</td>
                        <td className="py-1.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`Rate for ${row.item}`}
                              value={row.unitCost}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                if (row.objectId) {
                                  updateObject(row.objectId, (prev) => ({
                                    ...prev,
                                    unitRate: val,
                                  }));
                                } else {
                                  setMaterialRate(row.rateKey, val);
                                }
                              }}
                              className={`w-24 bg-cad-bg border rounded px-2 py-1 text-right font-mono-tabular text-xs text-cad-text focus:outline-none ${
                                isOverridden
                                  ? "border-amber-400/70"
                                  : "border-cad-border focus:border-sky-400"
                              }`}
                            />
                            {isOverridden && (
                              <button
                                type="button"
                                title={`Reset to ${bom.currency}${row.defaultUnitCost}`}
                                onClick={() => {
                                  if (row.objectId) {
                                    updateObject(row.objectId, (prev) => ({
                                      ...prev,
                                      unitRate: undefined,
                                    }));
                                  } else {
                                    resetRateKey(row.rateKey);
                                  }
                                }}
                                className="p-1 text-cad-muted hover:text-amber-300"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2 pl-3 text-right font-mono-tabular font-semibold text-emerald-300">
                          {bom.currency}
                          {row.totalCost.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : (
            <div className="space-y-4">
              {CATEGORY_ORDER.map((cat) => {
                const defs = rateCatalog.filter((d) => d.category === cat);
                if (defs.length === 0) return null;
                return (
                  <div
                    key={cat}
                    className="rounded border border-cad-border bg-cad-panelAlt/40 p-3 space-y-2"
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                      {cat}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {defs.map((d) => {
                        const activeVal = customRates[d.rateKey] ?? d.defaultRate;
                        const isModified = customRates[d.rateKey] !== undefined;
                        return (
                          <div
                            key={d.rateKey}
                            className="p-2 rounded bg-cad-bg border border-cad-border flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-cad-text truncate">
                                {d.label}
                              </div>
                              <div className="text-[10px] text-cad-muted font-mono-tabular">
                                per {d.unitLabel} (default {bom.currency}
                                {d.defaultRate})
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`${d.label} rate`}
                                value={activeVal}
                                onChange={(e) =>
                                  setMaterialRate(
                                    d.rateKey,
                                    Number(e.target.value) || 0
                                  )
                                }
                                className={`w-20 bg-cad-panel border rounded px-2 py-1 text-right font-mono-tabular text-xs text-cad-text focus:outline-none ${
                                  isModified
                                    ? "border-amber-400/70"
                                    : "border-cad-border focus:border-sky-400"
                                }`}
                              />
                              {isModified && (
                                <button
                                  type="button"
                                  title="Reset rate"
                                  onClick={() => resetRateKey(d.rateKey)}
                                  className="p-1 text-cad-muted hover:text-amber-300"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
