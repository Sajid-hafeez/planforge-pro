import React, { useMemo, useState } from "react";
import {
  CustomColumnDefinition,
  MarkupAnnotation,
  MarkupFilterOperator,
  MarkupStatus,
  PageScaleConfig,
  PdfLayer,
  PdfSpace,
  ScaleViewport,
  ToolMode,
} from "../types/planforge";
import {
  computeAnnotationMeasurements,
  evaluateCustomColumnFormula,
  formatLengthValue,
  resolveContainingSpaceName,
} from "../utils/measurementEngine";
import { CadIcon } from "./CadIcon";

interface MarkupsListPanelProps {
  annotations: MarkupAnnotation[];
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onJumpToPage: (pageIndex: number) => void;
  onUpdateAnnotation: (id: string, patch: Partial<MarkupAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  pageScales: Record<number, PageScaleConfig>;
  viewports: ScaleViewport[];
  layers: PdfLayer[];
  spaces: PdfSpace[];
  customColumns: CustomColumnDefinition[];
  onAddCustomColumn: (col: CustomColumnDefinition) => void;
  onExportCsv: () => void;
  onExportMarkupsJson: () => void;
  onImportMarkupsJson: (file: File) => void;
  currentUser: string;
  theme?: "dark" | "light";
  hideMarkups?: boolean;
  onToggleHideMarkups?: () => void;
}

type GroupByField = "none" | "subject" | "page" | "layer" | "space" | "status" | "author";

const MARKUP_ICON_MAP: Record<ToolMode, string> = {
  select: "pointer",
  selectText: "select_text",
  pan: "pan",
  zoom: "zoom",
  textBox: "text_box",
  typewriter: "typewriter",
  callout: "callout",
  note: "note",
  cloud: "cloud",
  cloudCallout: "cloud_callout",
  rectangle: "rectangle",
  ellipse: "ellipse",
  polygon: "polygon",
  polyline: "polyline",
  line: "line",
  arrow: "arrow",
  pen: "pen",
  highlight: "highlighter",
  underline: "advanced_text_underline",
  strikeout: "advanced_text_strikethrough",
  squiggly: "advanced_text_squiggly",
  redaction: "redaction_mark",
  stamp: "stamp",
  snapshot: "snapshot",
  calibrate: "measure_calibrate",
  measureLength: "measure_length",
  measurePolylength: "measure_polylength",
  measurePerimeter: "measure_perimeter",
  measureArea: "measure_area",
  measureVolume: "measure_volume",
  measureCount: "measure_count",
  measureAngle: "measure_angle",
  measureRadius: "measure_center_radius",
  measureDiameter: "measure_diameter",
  measureFloodFill: "flood_fill",
  measureCutout: "measure_cutout_polygon",
  defineSpace: "spaces",
  addViewport: "measure_calibrate",
};

export const MarkupsListPanel: React.FC<MarkupsListPanelProps> = React.memo(({
  annotations,
  selectedIds,
  onSelectIds,
  onJumpToPage,
  onUpdateAnnotation,
  onDeleteAnnotation,
  pageScales,
  viewports,
  layers,
  spaces,
  customColumns,
  onAddCustomColumn,
  onExportCsv,
  onExportMarkupsJson,
  onImportMarkupsJson,
  currentUser,
  theme = "dark",
  hideMarkups = false,
  onToggleHideMarkups,
}) => {
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [groupBy, setGroupBy] = useState<GroupByField>("subject");
  const [filterEnabled, setFilterEnabled] = useState(false);
  const [filterOperator, setFilterOperator] = useState<MarkupFilterOperator>("Contains");
  const [filterField, setFilterField] = useState<"subject" | "comments" | "author" | "area">(
    "subject"
  );
  const [filterValue, setFilterValue] = useState("");
  const [showCustomColModal, setShowCustomColModal] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColType, setNewColType] = useState<CustomColumnDefinition["type"]>("Formula");
  const [newColFormula, setNewColFormula] = useState("Area * UnitCost");
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Compute enriched rows with measurements, spaces, and custom column values
  const enrichedRows = useMemo(() => {
    return annotations.map((ann) => {
      const scale = pageScales[ann.pageIndex] || {
        presetName: '1/4" = 1\'-0"',
        pixelsPerUnit: 18,
        unit: "ft-in",
        areaUnit: "sq ft",
        volumeUnit: "cu yd",
        precision: 2,
        calibrated: true,
      };
      const metrics = computeAnnotationMeasurements(ann, scale, viewports);
      const spaceName = resolveContainingSpaceName(ann, spaces) || "";
      const layerName =
        layers.find((l) => l.id === ann.layerId)?.name || ann.layerId;

      const evaluatedCustom: Record<string, string | number | boolean> = {
        ...ann.customValues,
      };
      for (const col of customColumns) {
        if (col.type === "Formula" && col.formulaExpression) {
          evaluatedCustom[col.id] = evaluateCustomColumnFormula(
            col.formulaExpression,
            ann,
            metrics,
            customColumns
          );
        } else if (evaluatedCustom[col.id] === undefined && col.defaultValue !== undefined) {
          evaluatedCustom[col.id] = col.defaultValue;
        }
      }

      return {
        ann,
        scale,
        metrics,
        spaceName,
        layerName,
        evaluatedCustom,
      };
    });
  }, [annotations, pageScales, viewports, spaces, layers, customColumns]);

  // Apply Search & MarkupFilterTestEnum filters
  const filteredRows = useMemo(() => {
    return enrichedRows.filter(({ ann, metrics, spaceName, layerName }) => {
      if (statusFilter !== "ALL" && ann.status !== statusFilter) return false;
      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        const hay = `${ann.subject} ${ann.label} ${ann.comments} ${ann.author} ${spaceName} ${layerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterEnabled && filterValue.trim()) {
        const targetRaw =
          filterField === "area"
            ? String(metrics.area)
            : String(ann[filterField] || "");
        const a = targetRaw.toLowerCase();
        const b = filterValue.trim().toLowerCase();
        const numA = parseFloat(targetRaw);
        const numB = parseFloat(filterValue);

        switch (filterOperator) {
          case "Equals":
            if (a !== b) return false;
            break;
          case "NotEquals":
            if (a === b) return false;
            break;
          case "Contains":
            if (!a.includes(b)) return false;
            break;
          case "NotContains":
            if (a.includes(b)) return false;
            break;
          case "BeginsWith":
            if (!a.startsWith(b)) return false;
            break;
          case "EndsWith":
            if (!a.endsWith(b)) return false;
            break;
          case "GreaterThan":
            if (!(numA > numB)) return false;
            break;
          case "LessThan":
            if (!(numA < numB)) return false;
            break;
          case "GreaterThanOrEqual":
            if (!(numA >= numB)) return false;
            break;
          case "LessThanOrEqual":
            if (!(numA <= numB)) return false;
            break;
        }
      }
      return true;
    });
  }, [enrichedRows, statusFilter, searchText, filterEnabled, filterField, filterOperator, filterValue]);

  // Group rows & calculate subtotals (Group rows & calculate subtotals)
  const groupedData = useMemo(() => {
    const groups: Record<string, typeof filteredRows> = {};
    for (const row of filteredRows) {
      let key = "All Markups";
      if (groupBy === "subject") key = row.ann.subject;
      else if (groupBy === "page") key = `${row.ann.pageIndex + 1}`;
      else if (groupBy === "layer") key = row.layerName;
      else if (groupBy === "space") key = row.spaceName || "(Unassigned)";
      else if (groupBy === "status") key = row.ann.status;
      else if (groupBy === "author") key = row.ann.author;
      if (!groups[key]) groups[key] = [];
      groups[key].push(row);
    }
    return Object.entries(groups);
  }, [filteredRows, groupBy]);

  return (
    <div
      className="flex flex-col h-full text-[12px]"
      style={{
        backgroundColor: "var(--pf-bg)",
        color: "var(--pf-text)",
      }}
    >
      {/* Markups List Toolbar (Markups Table Controls) */}
      <div
        className="h-[28px] px-1.5 flex items-center gap-1 shrink-0 overflow-x-auto"
        style={{
          backgroundColor: "var(--pf-bg)",
          borderBottom: "1px solid var(--pf-recessed)",
        }}
      >
        {/* Markups List Menu Dropdown */}
        <button
          onClick={onExportMarkupsJson}
          className="pf-btn !h-[22px] !px-1.5 !border-transparent hover:!border-[#0083DB]"
          title="Markups List Options (Export / Import)"
        >
          <CadIcon name="markups_list" size={18} theme={theme} />
          <span>Markups List</span>
          <CadIcon name="caret_down" size={12} theme={theme} />
        </button>

        {/* Columns Menu Button */}
        <button
          onClick={() => setShowCustomColModal(!showCustomColModal)}
          className={`pf-btn !h-[22px] !px-1.5 !border-transparent hover:!border-[#0083DB] ${
            showCustomColModal ? "active" : ""
          }`}
          title="Manage Columns (Custom Columns & Formulas)"
        >
          <CadIcon name="markups_list_columns" size={18} theme={theme} />
          <span>Columns</span>
          <CadIcon name="caret_down" size={12} theme={theme} />
        </button>

        <div className="pf-sep-v" />

        {/* Filter List Toggle */}
        <button
          onClick={() => setFilterEnabled(!filterEnabled)}
          className={`pf-btn !h-[22px] !px-1.5 !border-transparent hover:!border-[#0083DB] ${
            filterEnabled ? "active" : ""
          }`}
          title="Filter List (F)"
        >
          <CadIcon name="filter" size={18} theme={theme} />
          <span>Filter List</span>
        </button>

        {/* Hide Markups Toggle */}
        <button
          onClick={onToggleHideMarkups}
          className={`pf-btn !h-[22px] !px-1.5 !border-transparent hover:!border-[#0083DB] ${
            hideMarkups ? "active" : ""
          }`}
          title="Hide Markups (Ctrl+Shift+M)"
        >
          <CadIcon name="markups_list_hide_markups" size={18} theme={theme} />
          <span>Hide Markups</span>
        </button>

        <div className="pf-sep-v" />

        {/* Search Input with search icon */}
        <div className="relative flex items-center">
          <CadIcon
            name="search"
            size={16}
            theme={theme}
            className="absolute left-1 pointer-events-none"
          />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search"
            className="pf-input !h-[20px] pl-6 pr-2 w-40"
          />
        </div>

        <div className="pf-sep-v" />

        {/* Status Dropdown */}
        <div className="flex items-center gap-0.5">
          <CadIcon name="markups_list_status" size={18} theme={theme} title="Status" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="pf-select !h-[20px] w-28"
            title="Filter or Set Status"
          >
            <option value="ALL">Status: All</option>
            <option value="None">None</option>
            <option value="Accepted">Accepted</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Completed">Completed</option>
            <option value="Review">Review</option>
          </select>
        </div>

        {/* Group By selector */}
        <div className="flex items-center gap-1 ml-1">
          <CadIcon name="markups_list_markups_group" size={18} theme={theme} title="Group By" />
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as GroupByField)}
            className="pf-select !h-[20px] w-28"
            title="Group By Column"
          >
            <option value="subject">Group: Subject</option>
            <option value="page">Group: Page</option>
            <option value="space">Group: Space</option>
            <option value="layer">Group: Layer</option>
            <option value="status">Group: Status</option>
            <option value="author">Group: Author</option>
            <option value="none">No Grouping</option>
          </select>
        </div>

        {/* Reply Button */}
        <button
          onClick={() => {
            if (selectedIds[0]) {
              setReplyingToId(replyingToId === selectedIds[0] ? null : selectedIds[0]);
            }
          }}
          disabled={!selectedIds[0]}
          className="pf-btn !h-[22px] !px-1.5 !border-transparent hover:!border-[#0083DB] disabled:opacity-40"
          title="Reply to Selected Markup (R)"
        >
          <CadIcon name="markups_list_reply" size={18} theme={theme} />
          <span>Reply</span>
        </button>

        {/* Right Side: Summary Export & Import/Export */}
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={onExportCsv}
            className="pf-btn !h-[22px] !px-2 !border-transparent hover:!border-[#0083DB]"
            title="Export Markup Summary (CSV / PDF Summary)"
          >
            <CadIcon name="markups_list_summary" size={18} theme={theme} />
            <span>Summary</span>
            <CadIcon name="caret_down" size={12} theme={theme} />
          </button>

          <button
            onClick={onExportMarkupsJson}
            className="pf-tool-btn !w-[22px] !h-[22px]"
            title="Export Markups (.planforge.json)"
          >
            <CadIcon name="export" size={18} theme={theme} />
          </button>

          <label
            className="pf-tool-btn !w-[22px] !h-[22px] cursor-pointer"
            title="Import Markups (.planforge.json)"
          >
            <CadIcon name="import" size={18} theme={theme} />
            <input
              type="file"
              accept=".json,.pfjson"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportMarkupsJson(f);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </div>

      {/* Optional Filter Row when Filter List is active */}
      {filterEnabled && (
        <div
          className="h-[26px] px-2 flex items-center gap-2 shrink-0"
          style={{
            backgroundColor: "var(--pf-fg)",
            borderBottom: "1px solid var(--pf-recessed)",
          }}
        >
          <CadIcon name="filter" size={16} theme={theme} />
          <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
            Column Filter:
          </span>
          <select
            value={filterField}
            onChange={(e) => setFilterField(e.target.value as typeof filterField)}
            className="pf-select !h-[20px]"
          >
            <option value="subject">Subject</option>
            <option value="comments">Comments</option>
            <option value="author">Author</option>
            <option value="area">Area</option>
          </select>
          <select
            value={filterOperator}
            onChange={(e) => setFilterOperator(e.target.value as MarkupFilterOperator)}
            className="pf-select !h-[20px]"
          >
            <option value="Contains">Contains</option>
            <option value="Equals">Equals</option>
            <option value="NotEquals">NotEquals</option>
            <option value="BeginsWith">BeginsWith</option>
            <option value="GreaterThan">GreaterThan</option>
            <option value="LessThan">LessThan</option>
          </select>
          <input
            type="text"
            value={filterValue}
            onChange={(e) => setFilterValue(e.target.value)}
            placeholder="Filter value..."
            className="pf-input !h-[20px] w-36"
          />
          {filterValue && (
            <button
              onClick={() => setFilterValue("")}
              className="pf-btn !h-[20px] !px-1.5 text-[11px]"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Manage Columns Drawer (User-Defined Custom Columns) */}
      {showCustomColModal && (
        <div
          className="px-2 py-1.5 flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: "var(--pf-fg)",
            borderBottom: "1px solid var(--pf-recessed)",
          }}
        >
          <div className="flex items-center gap-1.5">
            <CadIcon name="markups_list_columns" size={18} theme={theme} />
            <span className="font-medium">Manage Columns — Add Custom Column:</span>
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Name (e.g. LaborCost)"
              className="pf-input w-36"
            />
            <select
              value={newColType}
              onChange={(e) =>
                setNewColType(e.target.value as CustomColumnDefinition["type"])
              }
              className="pf-select"
            >
              <option value="Formula">Formula</option>
              <option value="Currency">Currency ($)</option>
              <option value="Number">Number</option>
              <option value="Text">Text</option>
            </select>
            {newColType === "Formula" && (
              <input
                type="text"
                value={newColFormula}
                onChange={(e) => setNewColFormula(e.target.value)}
                placeholder="Area * UnitCost"
                className="pf-input w-48 font-mono"
              />
            )}
            <button
              onClick={() => {
                if (!newColName.trim()) return;
                onAddCustomColumn({
                  id: `col-${Date.now()}`,
                  name: newColName.trim(),
                  type: newColType,
                  includeInTotals: true,
                  precision: 2,
                  currencySymbol: "$",
                  formulaExpression:
                    newColType === "Formula" ? newColFormula : undefined,
                  defaultValue: newColType === "Text" ? "" : 0,
                });
                setNewColName("");
                setShowCustomColModal(false);
              }}
              className="pf-btn active !h-[22px]"
            >
              Add
            </button>
          </div>
          <span className="text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
            Variables: Area, Length, Volume, WallArea, Count, Depth, UnitCost, WasteFactor
          </span>
        </div>
      )}

      {/* Markups List Data Grid */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead
            className="sticky top-0 z-10 select-none"
            style={{
              backgroundColor: "var(--pf-fg)",
              color: "var(--pf-text)",
              borderBottom: "1px solid var(--pf-recessed)",
            }}
          >
            <tr>
              <th className="py-1 px-2 font-normal border-r border-[#000000] min-w-[200px]">
                <div className="flex items-center justify-between">
                  <span>Subject</span>
                  <CadIcon name="sort_up" size={14} theme={theme} />
                </div>
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[52px]">
                Page
              </th>
              <th className="py-1 px-1.5 font-normal border-r border-[#000000] w-[36px] text-center" title="Lock">
                <CadIcon name="lock" size={14} theme={theme} />
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[95px]">
                Status
              </th>
              <th className="py-1 px-1.5 font-normal border-r border-[#000000] w-[36px] text-center" title="Checkmark">
                <CadIcon name="markups_list_checkmark" size={14} theme={theme} />
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[85px]">
                Author
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[125px]">
                Date
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[48px] text-center">
                Color
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] min-w-[160px]">
                Comments
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[95px]">
                Layer
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[85px]">
                Space
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[85px] text-right">
                Length
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[85px] text-right">
                Area
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[85px] text-right">
                Volume
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[85px] text-right">
                Wall Area
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[55px] text-right">
                Count
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[65px] text-right">
                Depth
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] w-[55px]">
                Units
              </th>
              <th className="py-1 px-2 font-normal border-r border-[#000000] min-w-[100px]">
                Label
              </th>
              {customColumns.map((col) => (
                <th
                  key={col.id}
                  className="py-1 px-2 font-normal border-r border-[#000000] text-right min-w-[85px]"
                >
                  {col.name}
                </th>
              ))}
              <th className="py-1 px-1.5 font-normal text-center w-[54px]">
                {" "}
              </th>
            </tr>
          </thead>

          <tbody>
            {groupedData.map(([groupTitle, rows]) => {
              const grpArea = rows.reduce((s, r) => s + r.metrics.area, 0);
              const grpLen = rows.reduce((s, r) => s + r.metrics.length, 0);
              const grpVol = rows.reduce((s, r) => s + r.metrics.volume, 0);
              const grpWall = rows.reduce((s, r) => s + r.metrics.wallArea, 0);
              const grpCount = rows.reduce((s, r) => s + r.metrics.count, 0);
              const isCollapsed = !!collapsedGroups[groupTitle];
              const firstTool = rows[0]?.ann.type || "select";
              const groupIcon = MARKUP_ICON_MAP[firstTool] || "markups_list";

              return (
                <React.Fragment key={groupTitle}>
                  {/* Group Header Row */}
                  {groupBy !== "none" && (
                    <tr
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [groupTitle]: !prev[groupTitle],
                        }))
                      }
                      className="cursor-pointer font-medium"
                      style={{
                        backgroundColor: "#252525",
                        borderBottom: "1px solid #000000",
                        color: "var(--pf-text)",
                      }}
                    >
                      <td className="py-1 px-1.5 border-r border-[#000000]">
                        <div className="flex items-center gap-1">
                          <CadIcon
                            name={isCollapsed ? "caret_down" : "caret_up"}
                            size={14}
                            theme={theme}
                          />
                          <CadIcon name={groupIcon} size={16} theme={theme} />
                          <span>
                            {groupTitle} ({rows.length})
                          </span>
                        </div>
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-1.5 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-1.5 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000] text-[#CCCCCC]">
                        {grpArea > 0
                          ? `${grpArea.toFixed(2)} sq ft`
                          : grpLen > 0
                          ? `${grpLen.toFixed(2)} ft`
                          : grpCount > 0
                          ? `${grpCount}`
                          : ""}
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000] text-right">
                        {grpLen > 0 ? `${grpLen.toFixed(2)} ft` : ""}
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000] text-right">
                        {grpArea > 0 ? `${grpArea.toFixed(2)} sf` : ""}
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000] text-right">
                        {grpVol > 0 ? `${grpVol.toFixed(2)} cy` : ""}
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000] text-right">
                        {grpWall > 0 ? `${grpWall.toFixed(2)} sf` : ""}
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000] text-right">
                        {grpCount > 0 ? grpCount : ""}
                      </td>
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      <td className="py-1 px-2 border-r border-[#000000]" />
                      {customColumns.map((col) => {
                        if (!col.includeInTotals) {
                          return (
                            <td
                              key={col.id}
                              className="py-1 px-2 border-r border-[#000000] text-right"
                            />
                          );
                        }
                        const sum = rows.reduce(
                          (acc, r) => acc + Number(r.evaluatedCustom[col.id] || 0),
                          0
                        );
                        return (
                          <td
                            key={col.id}
                            className="py-1 px-2 border-r border-[#000000] text-right"
                          >
                            {col.currencySymbol || "$"}
                            {sum.toFixed(col.precision)}
                          </td>
                        );
                      })}
                      <td className="py-1 px-1.5" />
                    </tr>
                  )}

                  {/* Individual Markup Rows */}
                  {!isCollapsed &&
                    rows.map(
                      (
                        { ann, scale, metrics, spaceName, layerName, evaluatedCustom },
                        rowIdx
                      ) => {
                        const isSelected = selectedIds.includes(ann.id);
                        const rowIcon = MARKUP_ICON_MAP[ann.type] || "markups_list";
                        return (
                          <React.Fragment key={ann.id}>
                            <tr
                              onClick={() => {
                                onSelectIds([ann.id]);
                                onJumpToPage(ann.pageIndex);
                              }}
                              className="cursor-pointer"
                              style={{
                                backgroundColor: isSelected
                                  ? "var(--pf-menu-selected)"
                                  : rowIdx % 2 === 0
                                  ? "var(--pf-bg)"
                                  : "var(--pf-row-alt)",
                                borderBottom: "1px solid #000000",
                              }}
                            >
                              {/* Subject with indent & CAD tool icon */}
                              <td className="py-0.5 px-2 pl-5 border-r border-[#000000]">
                                <div className="flex items-center gap-1.5">
                                  <CadIcon name={rowIcon} size={16} theme={theme} />
                                  <span className="truncate">{ann.subject}</span>
                                </div>
                              </td>

                              {/* Page */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {ann.pageIndex + 1}
                              </td>

                              {/* Lock */}
                              <td
                                className="py-0.5 px-1.5 border-r border-[#000000] text-center"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateAnnotation(ann.id, { locked: !ann.locked });
                                }}
                              >
                                {ann.locked ? (
                                  <CadIcon name="lock" size={14} theme={theme} />
                                ) : null}
                              </td>

                              {/* Status */}
                              <td
                                className="py-0.5 px-1 border-r border-[#000000]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <select
                                  value={ann.status}
                                  onChange={(e) =>
                                    onUpdateAnnotation(ann.id, {
                                      status: e.target.value as MarkupStatus,
                                    })
                                  }
                                  className="w-full bg-transparent text-[11px] outline-none"
                                  style={{ color: "var(--pf-text)" }}
                                >
                                  <option value="None" className="bg-[#3E3E3E]">
                                    {""}
                                  </option>
                                  <option value="Accepted" className="bg-[#3E3E3E]">
                                    Accepted
                                  </option>
                                  <option value="Rejected" className="bg-[#3E3E3E]">
                                    Rejected
                                  </option>
                                  <option value="Completed" className="bg-[#3E3E3E]">
                                    Completed
                                  </option>
                                  <option value="Review" className="bg-[#3E3E3E]">
                                    Review
                                  </option>
                                  <option value="Cancelled" className="bg-[#3E3E3E]">
                                    Cancelled
                                  </option>
                                </select>
                              </td>

                              {/* Checkmark */}
                              <td
                                className="py-0.5 px-1.5 border-r border-[#000000] text-center"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateAnnotation(ann.id, { checked: !ann.checked });
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={ann.checked}
                                  onChange={() => {}}
                                  className="accent-[#0083DB] w-3.5 h-3.5"
                                />
                              </td>

                              {/* Author */}
                              <td className="py-0.5 px-2 border-r border-[#000000] truncate">
                                {ann.author}
                              </td>

                              {/* Date */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-[#CCCCCC] truncate">
                                {ann.modifiedAt}
                              </td>

                              {/* Color swatch */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-center">
                                <span
                                  className="inline-block w-3.5 h-3.5 border border-[#8A8A8A]"
                                  style={{ backgroundColor: ann.strokeColor }}
                                />
                              </td>

                              {/* Comments */}
                              <td className="py-0.5 px-2 border-r border-[#000000] truncate">
                                {ann.comments ||
                                  (metrics.area > 0
                                    ? `${metrics.area.toFixed(1)} sq ft`
                                    : metrics.length > 0
                                    ? formatLengthValue(metrics.length, scale.unit, 1)
                                    : "")}
                              </td>

                              {/* Layer */}
                              <td className="py-0.5 px-2 border-r border-[#000000] truncate">
                                {layerName}
                              </td>

                              {/* Space */}
                              <td className="py-0.5 px-2 border-r border-[#000000] truncate">
                                {spaceName}
                              </td>

                              {/* Length */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {metrics.length > 0
                                  ? formatLengthValue(metrics.length, scale.unit, 1)
                                  : ""}
                              </td>

                              {/* Area */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {metrics.area > 0 ? `${metrics.area.toFixed(2)} sf` : ""}
                              </td>

                              {/* Volume */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {metrics.volume > 0
                                  ? `${metrics.volume.toFixed(2)} cy`
                                  : ""}
                              </td>

                              {/* Wall Area */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {metrics.wallArea > 0
                                  ? `${metrics.wallArea.toFixed(1)} sf`
                                  : ""}
                              </td>

                              {/* Count */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {metrics.count > 0 ? metrics.count : ""}
                              </td>

                              {/* Depth */}
                              <td className="py-0.5 px-2 border-r border-[#000000] text-right">
                                {ann.depth ? `${ann.depth}'-0"` : `0'-0"`}
                              </td>

                              {/* Units */}
                              <td className="py-0.5 px-2 border-r border-[#000000]">
                                {metrics.area > 0 ? scale.areaUnit : scale.unit}
                              </td>

                              {/* Label */}
                              <td
                                className="py-0.5 px-2 border-r border-[#000000]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="text"
                                  value={ann.label}
                                  onChange={(e) =>
                                    onUpdateAnnotation(ann.id, { label: e.target.value })
                                  }
                                  className="w-full bg-transparent outline-none text-[12px]"
                                />
                              </td>

                              {/* Custom Columns */}
                              {customColumns.map((col) => {
                                const val = evaluatedCustom[col.id];
                                if (col.type === "Formula") {
                                  return (
                                    <td
                                      key={col.id}
                                      className="py-0.5 px-2 border-r border-[#000000] text-right"
                                    >
                                      {col.currencySymbol || "$"}
                                      {Number(val || 0).toFixed(col.precision)}
                                    </td>
                                  );
                                }
                                if (col.type === "Choice" && col.choiceOptions) {
                                  return (
                                    <td
                                      key={col.id}
                                      className="py-0.5 px-1 border-r border-[#000000] text-right"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <select
                                        value={String(val || "")}
                                        onChange={(e) => {
                                          const opt = col.choiceOptions?.find(
                                            (o) => o.label === e.target.value
                                          );
                                          onUpdateAnnotation(ann.id, {
                                            customValues: {
                                              ...ann.customValues,
                                              [col.id]: e.target.value,
                                              ...(opt
                                                ? { "col-unit-cost": opt.numericValue }
                                                : {}),
                                            },
                                          });
                                        }}
                                        className="w-full bg-transparent text-[11px] outline-none"
                                      >
                                        {col.choiceOptions.map((o) => (
                                          <option
                                            key={o.label}
                                            value={o.label}
                                            className="bg-[#3E3E3E]"
                                          >
                                            {o.label}
                                          </option>
                                        ))}
                                      </select>
                                    </td>
                                  );
                                }
                                return (
                                  <td
                                    key={col.id}
                                    className="py-0.5 px-1 border-r border-[#000000] text-right"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type={
                                        col.type === "Number" || col.type === "Currency"
                                          ? "number"
                                          : "text"
                                      }
                                      step="0.25"
                                      value={String(val ?? "")}
                                      onChange={(e) =>
                                        onUpdateAnnotation(ann.id, {
                                          customValues: {
                                            ...ann.customValues,
                                            [col.id]:
                                              col.type === "Number" ||
                                              col.type === "Currency"
                                                ? Number(e.target.value)
                                                : e.target.value,
                                          },
                                        })
                                      }
                                      className="w-16 bg-transparent text-right text-[11px] outline-none"
                                    />
                                  </td>
                                );
                              })}

                              {/* Row Actions (Reply & Delete) */}
                              <td
                                className="py-0.5 px-1 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-center gap-0.5">
                                  <button
                                    onClick={() =>
                                      setReplyingToId(
                                        replyingToId === ann.id ? null : ann.id
                                      )
                                    }
                                    title="Reply"
                                    className="pf-tool-btn !w-[20px] !h-[20px]"
                                  >
                                    <CadIcon
                                      name="markups_list_reply"
                                      size={14}
                                      theme={theme}
                                    />
                                  </button>
                                  <button
                                    onClick={() => onDeleteAnnotation(ann.id)}
                                    title="Delete"
                                    className="pf-tool-btn !w-[20px] !h-[20px]"
                                  >
                                    <CadIcon name="trash" size={14} theme={theme} />
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* Nested Replies Row */}
                            {(ann.replies.length > 0 || replyingToId === ann.id) && (
                              <tr
                                style={{
                                  backgroundColor: "#252525",
                                  borderBottom: "1px solid #000000",
                                }}
                              >
                                <td
                                  colSpan={20 + customColumns.length}
                                  className="py-1 px-8"
                                >
                                  <div className="space-y-1">
                                    {ann.replies.map((rep) => (
                                      <div
                                        key={rep.id}
                                        className="flex items-center gap-2 text-[11px]"
                                      >
                                        <CadIcon
                                          name="markups_list_reply"
                                          size={14}
                                          theme={theme}
                                        />
                                        <span className="font-medium">{rep.author}:</span>
                                        <span>{rep.text}</span>
                                        <span className="text-[#999999]">({rep.date})</span>
                                      </div>
                                    ))}
                                    {replyingToId === ann.id && (
                                      <div className="flex items-center gap-1.5 pt-1">
                                        <input
                                          type="text"
                                          value={replyText}
                                          onChange={(e) => setReplyText(e.target.value)}
                                          placeholder="Enter reply..."
                                          className="pf-input w-72"
                                        />
                                        <button
                                          onClick={() => {
                                            if (!replyText.trim()) return;
                                            onUpdateAnnotation(ann.id, {
                                              replies: [
                                                ...ann.replies,
                                                {
                                                  id: `rep-${Date.now()}`,
                                                  author: currentUser,
                                                  date: new Date()
                                                    .toISOString()
                                                    .slice(0, 16)
                                                    .replace("T", " "),
                                                  text: replyText.trim(),
                                                },
                                              ],
                                            });
                                            setReplyText("");
                                            setReplyingToId(null);
                                          }}
                                          className="pf-btn active !h-[22px]"
                                        >
                                          Reply
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      }
                    )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
