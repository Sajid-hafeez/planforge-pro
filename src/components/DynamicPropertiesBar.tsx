import React from "react";
import {
  CountSymbolStyle,
  HatchPatternType,
  LineStyleType,
  MarkupAnnotation,
  MarkupStatus,
  PdfLayer,
  ToolMode,
} from "../types/planforge";
import { AlignmentAction } from "../utils/measurementEngine";
import { CadIcon } from "./CadIcon";

interface DynamicPropertiesBarProps {
  activeTool: ToolMode;
  selectedMarkups: MarkupAnnotation[];
  onUpdateSelected: (patch: Partial<MarkupAnnotation>) => void;
  defaultStrokeColor: string;
  setDefaultStrokeColor: (c: string) => void;
  defaultFillColor: string;
  setDefaultFillColor: (c: string) => void;
  defaultFillOpacity: number;
  setDefaultFillOpacity: (o: number) => void;
  defaultLineWidth: number;
  setDefaultLineWidth: (w: number) => void;
  defaultLayerId: string;
  setDefaultLayerId: (id: string) => void;
  defaultDepth: number;
  setDefaultDepth: (d: number) => void;
  defaultSlope: number;
  setDefaultSlope: (s: number) => void;
  layers: PdfLayer[];
  onAddSelectedToToolLibrary: () => void;
  onAlignSelected: (action: AlignmentAction) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  theme?: "dark" | "light";
  onOpenPropertiesPanel?: () => void;
}

const TOOL_ICON_MAP: Record<ToolMode, { icon: string; label: string }> = {
  select: { icon: "measurements", label: "Measurements" },
  selectText: { icon: "select_text", label: "Select Text" },
  pan: { icon: "measurements", label: "Measurements" },
  zoom: { icon: "zoom", label: "Zoom" },
  textBox: { icon: "text_box", label: "Text Box" },
  typewriter: { icon: "typewriter", label: "Typewriter" },
  callout: { icon: "callout", label: "Callout" },
  note: { icon: "note", label: "Note" },
  cloud: { icon: "cloud", label: "Cloud" },
  cloudCallout: { icon: "cloud_callout", label: "Cloud Callout" },
  rectangle: { icon: "rectangle", label: "Rectangle" },
  ellipse: { icon: "ellipse", label: "Ellipse" },
  polygon: { icon: "polygon", label: "Polygon" },
  polyline: { icon: "polyline", label: "Polyline" },
  line: { icon: "line", label: "Line" },
  arrow: { icon: "arrow", label: "Arrow" },
  pen: { icon: "pen", label: "Pen" },
  highlight: { icon: "highlighter", label: "Highlight" },
  underline: { icon: "advanced_text_underline", label: "Underline" },
  strikeout: { icon: "advanced_text_strikethrough", label: "StrikeOut" },
  squiggly: { icon: "advanced_text_squiggly", label: "Squiggly" },
  redaction: { icon: "redaction_mark", label: "Mark for Redaction" },
  stamp: { icon: "stamp", label: "Stamp" },
  snapshot: { icon: "snapshot", label: "Snapshot" },
  calibrate: { icon: "measure_calibrate", label: "Calibrate" },
  measureLength: { icon: "measure_length", label: "Length Measurement" },
  measurePolylength: { icon: "measure_polylength", label: "Polylength Measurement" },
  measurePerimeter: { icon: "measure_perimeter", label: "Perimeter Measurement" },
  measureArea: { icon: "measure_area", label: "Area Measurement" },
  measureVolume: { icon: "measure_volume", label: "Volume Measurement" },
  measureCount: { icon: "measure_count", label: "Count Measurement" },
  measureAngle: { icon: "measure_angle", label: "Angle Measurement" },
  measureRadius: { icon: "measure_center_radius", label: "Radius Measurement" },
  measureDiameter: { icon: "measure_diameter", label: "Diameter Measurement" },
  measureFloodFill: { icon: "flood_fill", label: "Flood Fill" },
  measureCutout: { icon: "measure_cutout_polygon", label: "Polygon Cutout" },
  defineSpace: { icon: "spaces_add", label: "Add Space" },
  addViewport: { icon: "measure_calibrate", label: "Add Viewport" },
};

export const DynamicPropertiesBar: React.FC<DynamicPropertiesBarProps> = React.memo(({
  activeTool,
  selectedMarkups,
  onUpdateSelected,
  defaultStrokeColor,
  setDefaultStrokeColor,
  defaultFillColor,
  setDefaultFillColor,
  defaultFillOpacity,
  setDefaultFillOpacity,
  defaultLineWidth,
  setDefaultLineWidth,
  defaultLayerId,
  setDefaultLayerId,
  defaultDepth,
  setDefaultDepth,
  defaultSlope,
  setDefaultSlope,
  layers,
  onAddSelectedToToolLibrary,
  onAlignSelected,
  onDuplicateSelected,
  onDeleteSelected,
  theme = "dark",
  onOpenPropertiesPanel,
}) => {
  const primary = selectedMarkups[0];
  const strokeColor = primary ? primary.strokeColor : defaultStrokeColor;
  const fillColor = primary ? primary.fillColor : defaultFillColor;
  const fillOpacity = primary ? primary.fillOpacity : defaultFillOpacity;
  const lineWidth = primary ? primary.lineWidth : defaultLineWidth;
  const layerId = primary ? primary.layerId : defaultLayerId;
  const depth = primary ? primary.depth ?? 0 : defaultDepth;
  const slope = primary ? primary.slopeDegrees ?? 0 : defaultSlope;

  const toolMeta = primary
    ? TOOL_ICON_MAP[primary.type] || { icon: "properties", label: primary.subject }
    : TOOL_ICON_MAP[activeTool] || { icon: "measurements", label: "Measurements" };

  return (
    <div
      className="h-[34px] px-2 flex items-center gap-1 text-[12px] overflow-x-auto shrink-0"
      style={{
        backgroundColor: "var(--pf-bg)",
        borderBottom: "1px solid var(--pf-recessed)",
        color: "var(--pf-text)",
      }}
    >
      {/* Active Context Icon & Label (Contextual Header) */}
      <div className="flex items-center gap-1.5 pr-2 shrink-0">
        <CadIcon
          name={selectedMarkups.length > 1 ? "multi_selected" : toolMeta.icon}
          size={20}
          theme={theme}
        />
        <span className="font-medium text-[12px] whitespace-nowrap">
          {selectedMarkups.length > 1
            ? `Multi-Select (${selectedMarkups.length})`
            : primary
            ? primary.subject
            : toolMeta.label}
        </span>
      </div>

      <div className="pf-sep-v" />

      {/* Subject & Label quick inputs when 1 markup selected */}
      {primary && (
        <>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
              Label
            </span>
            <input
              type="text"
              value={primary.label}
              disabled={primary.locked}
              onChange={(e) => onUpdateSelected({ label: e.target.value })}
              placeholder="Label"
              className="pf-input w-24"
            />
            <span className="text-[11px] ml-1" style={{ color: "var(--pf-text-secondary)" }}>
              Comments
            </span>
            <input
              type="text"
              value={primary.comments}
              disabled={primary.locked}
              onChange={(e) => onUpdateSelected({ comments: e.target.value })}
              placeholder="Comment"
              className="pf-input w-32"
            />
          </div>
          <div className="pf-sep-v" />
        </>
      )}

      {/* Line Color with line_color icon + color indicator bar */}
      <div className="flex items-center gap-1 shrink-0">
        <label
          className="pf-tool-btn relative cursor-pointer"
          title="Line Color"
        >
          <CadIcon name="line_color" size={20} theme={theme} />
          <span
            className="absolute bottom-[2px] left-[3px] right-[3px] h-[3px]"
            style={{ backgroundColor: strokeColor }}
          />
          <input
            type="color"
            value={strokeColor}
            onChange={(e) => {
              if (primary)
                onUpdateSelected({ strokeColor: e.target.value, textColor: e.target.value });
              else setDefaultStrokeColor(e.target.value);
            }}
            className="sr-only"
          />
        </label>

        {/* Fill Color with fill_color icon + color indicator bar */}
        <label
          className="pf-tool-btn relative cursor-pointer"
          title="Fill Color"
        >
          <CadIcon name="fill_color" size={20} theme={theme} />
          <span
            className="absolute bottom-[2px] left-[3px] right-[3px] h-[3px]"
            style={{ backgroundColor: fillColor }}
          />
          <input
            type="color"
            value={fillColor}
            onChange={(e) => {
              if (primary) onUpdateSelected({ fillColor: e.target.value });
              else setDefaultFillColor(e.target.value);
            }}
            className="sr-only"
          />
        </label>

        {/* Fill Opacity with opacity_dark_2x icon */}
        <div className="flex items-center gap-1 ml-0.5" title="Fill Opacity">
          <CadIcon name="opacity" size={20} theme={theme} />
          <input
            type="number"
            min={0}
            max={100}
            step={5}
            value={Math.round(fillOpacity * 100)}
            onChange={(e) => {
              const v = Math.max(0, Math.min(100, Number(e.target.value))) / 100;
              if (primary) onUpdateSelected({ fillOpacity: v });
              else setDefaultFillOpacity(v);
            }}
            className="pf-input w-12 text-right"
          />
          <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
            %
          </span>
        </div>
      </div>

      <div className="pf-sep-v" />

      {/* Line Width, Line Style, Hatch Pattern */}
      <div className="flex items-center gap-1 shrink-0">
        <CadIcon name="line_width" size={20} theme={theme} title="Line Width" />
        <select
          value={lineWidth}
          onChange={(e) => {
            const w = Number(e.target.value);
            if (primary) onUpdateSelected({ lineWidth: w });
            else setDefaultLineWidth(w);
          }}
          className="pf-select w-16"
          title="Line Width (pt)"
        >
          {[0.5, 1, 1.5, 2, 2.5, 3, 4, 6, 8].map((w) => (
            <option key={w} value={w}>
              {w.toFixed(2)}
            </option>
          ))}
        </select>

        <CadIcon name="line_style" size={20} theme={theme} title="Line Style" />
        <select
          value={primary?.lineStyle || "Solid"}
          onChange={(e) => {
            if (primary) onUpdateSelected({ lineStyle: e.target.value as LineStyleType });
          }}
          className="pf-select w-20"
          title="Line Style"
        >
          <option value="Solid">Solid</option>
          <option value="Dashed">Dashed</option>
          <option value="DashDot">Dash-Dot</option>
          <option value="Dotted">Dotted</option>
          <option value="Cloud">Cloud</option>
        </select>

        <CadIcon name="hatch" size={20} theme={theme} title="Hatch Pattern" />
        <select
          value={primary?.hatchPattern || "None"}
          onChange={(e) => {
            if (primary) onUpdateSelected({ hatchPattern: e.target.value as HatchPatternType });
          }}
          className="pf-select w-20"
          title="Hatch Pattern"
        >
          <option value="None">None</option>
          <option value="Diagonal">Diagonal</option>
          <option value="Crosshatch">Crosshatch</option>
          <option value="Concrete">Concrete</option>
          <option value="Brick">Brick</option>
        </select>
      </div>

      <div className="pf-sep-v" />

      {/* Count Symbol Style when Count tool/markup active */}
      {(activeTool === "measureCount" || primary?.type === "measureCount") && (
        <>
          <div className="flex items-center gap-1 shrink-0">
            <CadIcon name="measure_count" size={20} theme={theme} title="Count Symbol" />
            <select
              value={primary?.countStyle || "Circle"}
              onChange={(e) =>
                onUpdateSelected({ countStyle: e.target.value as CountSymbolStyle })
              }
              className="pf-select w-20"
            >
              <option value="Circle">Circle</option>
              <option value="Square">Square</option>
              <option value="Diamond">Diamond</option>
              <option value="Triangle">Triangle</option>
              <option value="Checkmark">Checkmark</option>
            </select>
          </div>
          <div className="pf-sep-v" />
        </>
      )}

      {/* Measurement Depth, Slope, Caption, Segments */}
      <div className="flex items-center gap-1 shrink-0">
        <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
          Depth:
        </span>
        <input
          type="number"
          step={0.5}
          min={0}
          value={depth}
          onChange={(e) => {
            const d = Math.max(0, Number(e.target.value));
            if (primary) onUpdateSelected({ depth: d });
            else setDefaultDepth(d);
          }}
          className="pf-input w-12 text-right"
          title="Measurement Depth (ft)"
        />
        <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
          ft
        </span>

        <span className="text-[11px] ml-1" style={{ color: "var(--pf-text-secondary)" }}>
          Slope:
        </span>
        <input
          type="number"
          step={1}
          min={0}
          max={80}
          value={slope}
          onChange={(e) => {
            const s = Math.max(0, Math.min(80, Number(e.target.value)));
            if (primary) onUpdateSelected({ slopeDegrees: s });
            else setDefaultSlope(s);
          }}
          className="pf-input w-11 text-right"
          title="Slope Degrees"
        />
        <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
          °
        </span>

        {primary && (
          <>
            <button
              onClick={() => onUpdateSelected({ showCaption: !(primary.showCaption ?? true) })}
              className={`pf-tool-btn ${(primary.showCaption ?? true) ? "active" : ""}`}
              title="Show Caption"
            >
              <CadIcon name="measure_caption" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onUpdateSelected({ showSegments: !(primary.showSegments ?? true) })}
              className={`pf-tool-btn ${(primary.showSegments ?? true) ? "active" : ""}`}
              title="Show Segment Values"
            >
              <CadIcon name="measure_show_segments" size={20} theme={theme} />
            </button>
          </>
        )}
      </div>

      <div className="pf-sep-v" />

      {/* Layer & Status */}
      <div className="flex items-center gap-1 shrink-0">
        <CadIcon name="layers" size={20} theme={theme} title="Layer" />
        <select
          value={layerId}
          onChange={(e) => {
            if (primary) onUpdateSelected({ layerId: e.target.value });
            else setDefaultLayerId(e.target.value);
          }}
          className="pf-select w-28"
          title="Layer Assignment"
        >
          {layers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>

        {primary && (
          <select
            value={primary.status}
            onChange={(e) =>
              onUpdateSelected({ status: e.target.value as MarkupStatus })
            }
            className="pf-select w-24"
            title="Markup Status"
          >
            <option value="None">Status: None</option>
            <option value="Accepted">Accepted</option>
            <option value="Rejected">Rejected</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Review">Review</option>
          </select>
        )}
      </div>

      {/* Alignment & Action Buttons when markup(s) selected */}
      {selectedMarkups.length > 0 && (
        <>
          <div className="pf-sep-v" />
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => onAlignSelected("Left")}
              title="Align Left"
              className="pf-tool-btn"
            >
              <CadIcon name="align_left" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("Center")}
              title="Align Center"
              className="pf-tool-btn"
            >
              <CadIcon name="align_center" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("Right")}
              title="Align Right"
              className="pf-tool-btn"
            >
              <CadIcon name="align_right" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("Top")}
              title="Align Top"
              className="pf-tool-btn"
            >
              <CadIcon name="align_top" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("Middle")}
              title="Align Middle"
              className="pf-tool-btn"
            >
              <CadIcon name="align_middle" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("Bottom")}
              title="Align Bottom"
              className="pf-tool-btn"
            >
              <CadIcon name="align_bottom" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("FlipHorizontal")}
              title="Flip Horizontal"
              className="pf-tool-btn"
            >
              <CadIcon name="flip_horizontally" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onAlignSelected("FlipVertical")}
              title="Flip Vertical"
              className="pf-tool-btn"
            >
              <CadIcon name="flip_vertically" size={20} theme={theme} />
            </button>
          </div>
        </>
      )}

      {/* Right-aligned Tool Library / Lock / Properties buttons */}
      <div className="ml-auto flex items-center gap-0.5 shrink-0 pl-2">
        {primary && (
          <>
            <button
              onClick={onAddSelectedToToolLibrary}
              title="Add to Tool Library"
              className="pf-tool-btn"
            >
              <CadIcon name="add_to_my_tools" size={20} theme={theme} />
            </button>
            <button
              onClick={() => onUpdateSelected({ locked: !primary.locked })}
              title={primary.locked ? "Unlock Markup (Ctrl+Shift+L)" : "Lock Markup (Ctrl+Shift+L)"}
              className={`pf-tool-btn ${primary.locked ? "active" : ""}`}
            >
              <CadIcon name={primary.locked ? "lock_blue" : "unlock"} size={20} theme={theme} />
            </button>
            <button
              onClick={onDuplicateSelected}
              title="Duplicate Markup"
              className="pf-tool-btn"
            >
              <CadIcon name="copy" size={20} theme={theme} />
            </button>
            <button
              onClick={onDeleteSelected}
              title="Delete Markup (Del)"
              className="pf-tool-btn"
            >
              <CadIcon name="trash" size={20} theme={theme} />
            </button>
          </>
        )}
        {onOpenPropertiesPanel && (
          <button
            onClick={onOpenPropertiesPanel}
            title="Properties"
            className="pf-tool-btn"
          >
            <CadIcon name="properties" size={20} theme={theme} />
          </button>
        )}
      </div>
    </div>
  );
});
