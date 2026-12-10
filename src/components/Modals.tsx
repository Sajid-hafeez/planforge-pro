import React, { useState } from "react";
import {
  GitCompare,
  Play,
  Ruler,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import {
  ARCHITECTURE_SPEC,
  ArchitectureModuleSpec,
} from "../data/architectureSpec";
import {
  DEFAULT_SAMPLE_SCRIPT,
  executeAutomationScript,
  ScriptCommandLog,
  ScriptExecutionContext,
  SUPPORTED_SCRIPT_COMMANDS,
} from "../utils/scriptEngine";
import { LengthUnit } from "../types/planforge";
import { parseScaleInput } from "../utils/measurementEngine";

// 1. Architecture & Open-Standards Info Modal
export const ArchitectureInfoModal: React.FC<{
  onClose: () => void;
}> = ({ onClose }) => {
  const [selectedMod, setSelectedMod] = useState<ArchitectureModuleSpec>(
    ARCHITECTURE_SPEC[0]
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-[#181a20] border border-[#323746] rounded-lg shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-4 py-3 bg-[#20232b] border-b border-[#323746] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#00a3e0]" />
            <div>
              <h2 className="text-sm font-bold text-white">
                PlanForge Pro v1.0.0 — Open-Source Architecture & Module Overview
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                MIT Licensed • ISO 32000-2 PDF 2.0 • Cross-Platform CAD Markup & Quantity Takeoff Suite
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#2d323e] text-[#cbd5e1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left list of modules */}
          <div className="w-72 border-r border-[#2e323d] bg-[#15171c] overflow-y-auto p-2 space-y-1.5">
            {ARCHITECTURE_SPEC.map((mod) => {
              const active = mod.id === selectedMod.id;
              return (
                <button
                  key={mod.id}
                  onClick={() => setSelectedMod(mod)}
                  className={`w-full text-left p-2.5 rounded border transition-all ${
                    active
                      ? "bg-[#00a3e0]/15 border-[#00a3e0] text-white"
                      : "bg-[#1b1e25] border-[#2b2f3a] text-[#cbd5e1] hover:border-[#3e4454]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-xs text-[#38bdf8] truncate">
                      {mod.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                      {mod.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#94a3b8] mt-0.5 truncate">
                    {mod.subsystem}
                  </div>
                  <div className="text-[10px] font-mono text-[#64748b] mt-1 truncate">
                    {mod.modulePath}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right detail view */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="bg-[#1f222a] border border-[#2f3442] rounded-md p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="px-2 py-0.5 rounded bg-[#00a3e0]/20 text-[#38bdf8] font-mono text-[11px]">
                    {selectedMod.standard}
                  </span>
                  <h3 className="text-base font-bold text-white mt-1.5">
                    {selectedMod.name} — {selectedMod.subsystem}
                  </h3>
                  <p className="text-[#94a3b8] font-mono text-[11px] mt-0.5">
                    {selectedMod.modulePath}
                  </p>
                </div>
                <div className="text-right font-mono text-[11px] text-[#94a3b8] shrink-0">
                  <div>Version: {selectedMod.version}</div>
                  <div>License: MIT</div>
                </div>
              </div>
              <p className="mt-3 pt-3 border-t border-[#2e3340] text-[#cbd5e1] leading-relaxed">
                {selectedMod.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#1f222a] border border-[#2f3442] rounded-md p-3.5">
                <h4 className="font-bold text-[#38bdf8] uppercase tracking-wider text-[11px] mb-2">
                  Primary Exports & Components
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedMod.keyExports.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded bg-[#14161b] border border-[#2b303c] font-mono text-[11px] text-[#e2e8f0]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-[#1f222a] border border-[#2f3442] rounded-md p-3.5">
                <h4 className="font-bold text-emerald-400 uppercase tracking-wider text-[11px] mb-2">
                  Key Capabilities
                </h4>
                <ul className="list-disc list-inside space-y-1.5 text-[#cbd5e1]">
                  {selectedMod.capabilities.map((cap, i) => (
                    <li key={i}>{cap}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// 2. PlanForge Automation Script Editor Modal
export const ScriptEditorModal: React.FC<{
  onClose: () => void;
  scriptContext: ScriptExecutionContext;
}> = ({ onClose, scriptContext }) => {
  const [scriptCode, setScriptCode] = useState(DEFAULT_SAMPLE_SCRIPT);
  const [logs, setLogs] = useState<ScriptCommandLog[]>([]);

  async function handleRun() {
    const res = await executeAutomationScript(scriptCode, scriptContext);
    setLogs(res);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-[#181a20] border border-[#323746] rounded-lg shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col overflow-hidden text-xs">
        <div className="px-4 py-3 bg-[#20232b] border-b border-[#323746] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-[#00a3e0]" />
            <div>
              <h2 className="text-sm font-bold text-white">
                PlanForge Automation Script Editor
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Automate stamping, flattening, markup status updates, page rotation, color processing, and CSV export
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#2d323e] text-[#cbd5e1]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Editor + Console */}
          <div className="flex-1 flex flex-col p-4 gap-3 overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#cbd5e1]">
                Script Buffer (.pfscript / PlanForge Automation Engine):
              </span>
              <button
                onClick={handleRun}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00a3e0] hover:bg-[#0284c7] text-white font-bold shadow"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Execute Script</span>
              </button>
            </div>

            <textarea
              value={scriptCode}
              onChange={(e) => setScriptCode(e.target.value)}
              spellCheck={false}
              className="flex-1 bg-[#111318] border border-[#2e3340] rounded p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:border-[#00a3e0] resize-none"
            />

            <div className="h-44 bg-[#111318] border border-[#2e3340] rounded p-3 overflow-y-auto font-mono">
              <div className="text-[10px] text-[#64748b] uppercase mb-1.5">
                Execution Output:
              </div>
              {logs.length === 0 ? (
                <div className="text-[#64748b]">
                  Click "Execute Script" to run automation commands against the active PDF document.
                </div>
              ) : (
                <div className="space-y-1">
                  {logs.map((l, idx) => (
                    <div
                      key={idx}
                      className={
                        l.status === "ok" ? "text-emerald-400" : "text-red-400"
                      }
                    >
                      [Line {l.line}] {l.command} → {l.output}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Command Reference */}
          <div className="w-80 border-l border-[#2e323d] bg-[#15171c] p-3 overflow-y-auto space-y-2">
            <div className="font-bold text-[#38bdf8] uppercase tracking-wider text-[11px] mb-1">
              Command Catalog (Click to Insert)
            </div>
            {SUPPORTED_SCRIPT_COMMANDS.map((c) => (
              <button
                key={c.name}
                onClick={() =>
                  setScriptCode((prev) => `${prev.trimEnd()}\n${c.name}\n`)
                }
                className="w-full text-left p-2 rounded bg-[#1c1f26] hover:bg-[#252934] border border-[#2c313f] transition-colors"
              >
                <div className="font-mono font-bold text-white">{c.name}</div>
                <div className="text-[10px] font-mono text-[#38bdf8] mt-0.5">
                  {c.commandClass}
                </div>
                <div className="text-[11px] text-[#94a3b8] mt-1">
                  {c.description}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// 3. Document Compare & Overlay Pages Modal
export const CompareOverlayModal: React.FC<{
  pageCount: number;
  overlayEnabled: boolean;
  overlayPageIndex: number;
  overlayOpacity: number;
  onConfigureOverlay: (enabled: boolean, pageIdx: number, opacity: number) => void;
  onGenerateDiffClouds: () => void;
  onClose: () => void;
}> = ({
  pageCount,
  overlayEnabled,
  overlayPageIndex,
  overlayOpacity,
  onConfigureOverlay,
  onGenerateDiffClouds,
  onClose,
}) => {
  const [selectedPage, setSelectedPage] = useState(overlayPageIndex);
  const [opacity, setOpacity] = useState(overlayOpacity);
  const [alignmentMode, setAlignmentMode] = useState<
    "Auto" | "Page" | "ManualPoints" | "ManualRegion"
  >("Auto");

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-[#181a20] border border-[#323746] rounded-lg shadow-2xl w-full max-w-xl overflow-hidden text-xs">
        <div className="px-4 py-3 bg-[#20232b] border-b border-[#323746] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GitCompare className="w-5 h-5 text-[#00a3e0]" />
            <div>
              <h2 className="text-sm font-bold text-white">
                Document Compare & Overlay Pages
              </h2>
              <p className="text-[11px] text-[#94a3b8]">
                Automated sheet registration, revision diffing, and color-coded overlay
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-[#2d323e] rounded">
            <X className="w-4 h-4 text-[#cbd5e1]" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#94a3b8] mb-1">
                Overlay Comparison Sheet (Document B):
              </label>
              <select
                value={selectedPage}
                onChange={(e) => setSelectedPage(Number(e.target.value))}
                className="w-full bg-[#12141a] border border-[#323746] rounded px-2.5 py-1.5 text-white"
              >
                {Array.from({ length: pageCount }).map((_, idx) => (
                  <option key={idx} value={idx}>
                    Sheet {idx + 1} (Revision Overlay)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#94a3b8] mb-1">
                Sheet Alignment Mode:
              </label>
              <select
                value={alignmentMode}
                onChange={(e) =>
                  setAlignmentMode(e.target.value as typeof alignmentMode)
                }
                className="w-full bg-[#12141a] border border-[#323746] rounded px-2.5 py-1.5 text-white"
              >
                <option value="Auto">Auto (Vector Feature Matching)</option>
                <option value="Page">Page Bounds Alignment</option>
                <option value="ManualPoints">Manual 3-Point Alignment</option>
                <option value="ManualRegion">Manual Region Alignment</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[#94a3b8] mb-1">
              Redline Revision Overlay Opacity ({Math.round(opacity * 100)}%):
            </label>
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
              className="w-full accent-[#00a3e0]"
            />
          </div>

          <div className="bg-[#13151b] border border-[#2b303d] rounded p-3 font-mono text-[11px] text-[#94a3b8]">
            <div className="text-[#38bdf8] font-bold mb-1">
              Affine Alignment Matrix:
            </div>
            <div>[ 1.0000, 0.0000, 0.0000 ] • Vector edges matched: 142</div>
            <div>[ 0.0000, 1.0000, 0.0000 ] • Text anchors matched: 38</div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => {
                onGenerateDiffClouds();
                onClose();
              }}
              className="px-3 py-1.5 rounded bg-red-500/20 border border-red-500/50 text-red-300 hover:bg-red-500/30 font-semibold"
            >
              Auto-Mark Differences with Revision Clouds
            </button>

            <div className="flex items-center gap-2">
              {overlayEnabled && (
                <button
                  onClick={() => {
                    onConfigureOverlay(false, selectedPage, opacity);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded bg-[#2a2e39] text-[#cbd5e1]"
                >
                  Disable Overlay
                </button>
              )}
              <button
                onClick={() => {
                  onConfigureOverlay(true, selectedPage, opacity);
                  onClose();
                }}
                className="px-4 py-1.5 rounded bg-[#00a3e0] hover:bg-[#0284c7] text-white font-bold"
              >
                Apply Color Overlay
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// 4. Scale Calibration Modal
export const CalibrateModal: React.FC<{
  pixelDistance: number;
  onApplyCalibration: (realDistance: number, unit: LengthUnit) => void;
  onClose: () => void;
}> = ({ pixelDistance, onApplyCalibration, onClose }) => {
  const [knownDistanceStr, setKnownDistanceStr] = useState<string>("10");
  const [unit, setUnit] = useState<LengthUnit>("ft-in");

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-6">
      <div
        className="w-full max-w-sm shadow-2xl overflow-hidden text-[12px]"
        style={{
          backgroundColor: "#2E2E2E",
          border: "1px solid #000000",
          color: "#FFFFFF",
        }}
      >
        <div
          className="px-3 py-2 flex items-center justify-between"
          style={{
            backgroundColor: "#3E3E3E",
            borderBottom: "1px solid #000000",
          }}
        >
          <div className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-[#0083DB]" />
            <h2 className="font-medium text-white">Calibrate</h2>
          </div>
          <button onClick={onClose} className="p-0.5 hover:bg-[#4E4E4E]">
            <X className="w-4 h-4 text-[#CCCCCC]" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="text-[11px] text-[#CCCCCC]">
            Enter the known distance between the two points clicked on the page ({(pixelDistance / 72).toFixed(2)} in on paper):
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[12px] text-[#CCCCCC]">
              {(pixelDistance / 72).toFixed(2)} in =
            </span>
            <input
              type="text"
              autoFocus
              value={knownDistanceStr}
              onChange={(e) => setKnownDistanceStr(e.target.value)}
              placeholder="e.g. 10 or 12'-6&quot;"
              className="pf-input flex-1 font-mono"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as LengthUnit)}
              className="pf-select w-[82px]"
            >
              <option value="ft-in">ft-in</option>
              <option value="ft">ft</option>
              <option value="in">in</option>
              <option value="yd">yd</option>
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#1D1D1D]">
            <button onClick={onClose} className="pf-btn !px-3">
              Cancel
            </button>
            <button
              onClick={() => {
                const parsed = Math.max(0.01, parseScaleInput(knownDistanceStr) || 1);
                onApplyCalibration(parsed, unit);
                onClose();
              }}
              className="pf-btn pf-btn-primary !px-4"
            >
              Apply Scale
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
