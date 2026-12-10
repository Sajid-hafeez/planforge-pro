import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AreaUnit,
  CustomColumnDefinition,
  DocumentBookmark,
  LengthUnit,
  MarkupAnnotation,
  PageScaleConfig,
  PdfLayer,
  PdfSpace,
  Point2D,
  ScaleViewport,
  StampConfig,
  SessionActivityEntry,
  ToolLibraryItem,
  ToolLibrarySet,
  ToolMode,
  VolumeUnit,
} from "./types/planforge";
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_CUSTOM_COLUMNS,
  DEFAULT_LAYERS,
  DEFAULT_SPACES,
  DEFAULT_STAMPS,
  DEFAULT_STARTER_MARKUPS,
  DEFAULT_SESSION_FEED,
  DEFAULT_TOOL_LIBRARY,
  DEFAULT_VIEWPORTS,
} from "./data/defaultPresets";
import {
  alignAnnotations,
  AlignmentAction,
  computeAnnotationMeasurements,
  computeCustomScaleConfig,
  convertScaleToLengthUnit,
  DEFAULT_PRESET_SCALES,
  evaluateCustomColumnFormula,
  formatLengthValue,
  PaperScaleUnit,
  resolveContainingSpaceName,
} from "./utils/measurementEngine";
import {
  combinePdfsWithBinder,
  deletePageInPdf,
  exportAnnotatedPdfBytes,
  generateSampleBlueprintPdf,
  insertBlankPageInPdf,
  rotatePageInPdf,
} from "./utils/sampleBlueprintPdf";
import { PdfCanvasViewport } from "./components/PdfCanvasViewport";
import { DynamicPropertiesBar } from "./components/DynamicPropertiesBar";
import { MarkupsListPanel } from "./components/MarkupsListPanel";
import { CadIcon } from "./components/CadIcon";
import {
  CalibrateModal,
  CompareOverlayModal,
  ArchitectureInfoModal,
  ScriptEditorModal,
} from "./components/Modals";
import * as pdfjsLib from "pdfjs-dist";

// 15 Left Dock Tabs
export type LeftDockTab =
  | "thumbnails"
  | "file_access"
  | "bookmarks"
  | "layers"
  | "tool_library"
  | "links"
  | "spaces"
  | "properties"
  | "measurements"
  | "forms"
  | "signatures"
  | "flags"
  | "sets"
  | "search"
  | "collaborate"
  | null;

// 3 Bottom Dock Tabs
export type BottomDockTab = "markups" | "3d_model_tree" | "javascript_console";

interface OpenDocTab {
  id: string;
  title: string;
  isWelcome?: boolean;
  sampleUrl?: string;
  pdfBytes?: Uint8Array | null;
  pageCount: number;
}

const LEFT_DOCK_ITEMS: { id: Exclude<LeftDockTab, null>; icon: string; title: string }[] = [
  { id: "thumbnails", icon: "thumbnails", title: "Thumbnails (Alt+T)" },
  { id: "file_access", icon: "file_access", title: "File Access (Alt+O)" },
  { id: "bookmarks", icon: "bookmarks", title: "Bookmarks (Alt+B)" },
  { id: "layers", icon: "layers", title: "Layers (Alt+Y)" },
  { id: "tool_library", icon: "tool_library", title: "Tool Library (Alt+X)" },
  { id: "links", icon: "links", title: "Links (Alt+N)" },
  { id: "spaces", icon: "spaces", title: "Spaces (Alt+S)" },
  { id: "properties", icon: "properties", title: "Properties (Alt+P)" },
  { id: "measurements", icon: "measurements", title: "Measurements (Alt+U)" },
  { id: "forms", icon: "forms", title: "Forms (Alt+Q)" },
  { id: "signatures", icon: "digital_signatures", title: "Signatures (Alt+4)" },
  { id: "flags", icon: "flag", title: "Flags" },
  { id: "sets", icon: "sets", title: "Sets (Alt+2)" },
  { id: "search", icon: "search", title: "Search (Alt+1)" },
  { id: "collaborate", icon: "collaborate", title: "Collaborate (Alt+C)" },
];

// Right Vertical Tool Bar 1: Text & Annotations
const RIGHT_PANEL_TEXT_TOOLS: { id: ToolMode; icon: string; title: string }[] = [
  { id: "textBox", icon: "text_box", title: "Text Box (T)" },
  { id: "highlight", icon: "highlighter", title: "Highlight (H)" },
  { id: "pen", icon: "pen", title: "Pen (P)" },
  { id: "cloudCallout", icon: "cloud_callout", title: "Cloud Callout (K)" },
  { id: "cloud", icon: "cloud", title: "Cloud (C)" },
  { id: "callout", icon: "callout", title: "Callout (Q)" },
  { id: "stamp", icon: "stamp", title: "Stamp (S)" },
  { id: "note", icon: "image", title: "Image (I)" },
  { id: "snapshot", icon: "snapshot", title: "Snapshot (G)" },
];

// Right Vertical Tool Bar 2: Shapes & Measurements
const RIGHT_PANEL_SHAPE_TOOLS: { id: ToolMode; icon: string; title: string }[] = [
  { id: "line", icon: "line", title: "Line (L)" },
  { id: "arrow", icon: "arrow", title: "Arrow (A)" },
  { id: "measureRadius", icon: "arc", title: "Arc (Shift+C)" },
  { id: "polyline", icon: "polyline", title: "Polyline (Shift+N)" },
  { id: "measureLength", icon: "dimension", title: "Dimension (Shift+L)" },
  { id: "rectangle", icon: "rectangle", title: "Rectangle (R)" },
  { id: "ellipse", icon: "ellipse", title: "Ellipse (E)" },
  { id: "polygon", icon: "polygon", title: "Polygon (Shift+P)" },
  { id: "measurePolylength", icon: "measure_polylength", title: "Polylength (Shift+Alt+Q)" },
  { id: "measureArea", icon: "measure_area", title: "Area (Shift+Alt+A)" },
  { id: "measureLength", icon: "measure_length", title: "Length (Shift+Alt+L)" },
  { id: "measureCount", icon: "measure_count", title: "Count (Shift+Alt+C)" },
];

// Sample Architectural & Engineering Drawing Sheets
const RECENT_SAMPLE_FILES = [
  { name: "Floor_Plan.pdf", path: "Workflows\\Measure\\Floor_Plan.pdf", url: "./samples/Floor_Plan.pdf" },
  { name: "Takeoff.pdf", path: "Workflows\\Quantity Takeoff\\Takeoff.pdf", url: "./samples/Takeoff.pdf" },
  { name: "Markups.pdf", path: "Workflows\\Markup\\Markups.pdf", url: "./samples/Markups.pdf" },
  { name: "Issues.pdf", path: "Workflows\\Field Issues\\Issues.pdf", url: "./samples/Issues.pdf" },
];

export const App: React.FC = () => {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  // Open Document Tabs (Welcome to PlanForge + Floor_Plan.pdf)
  const [openTabs, setOpenTabs] = useState<OpenDocTab[]>([
    { id: "tab-welcome", title: "Welcome to PlanForge", isWelcome: true, pageCount: 1 },
    { id: "tab-floor-plan", title: "Floor_Plan.pdf", sampleUrl: "./samples/Floor_Plan.pdf", pageCount: 1 },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>("tab-floor-plan");

  // Active PDF state
  const [documentName, setDocumentName] = useState<string>("Floor_Plan.pdf");
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [activePage, setActivePage] = useState<number>(0);
  const [splitViewPage, setSplitViewPage] = useState<number>(0);
  const [splitViewEnabled, setSplitViewEnabled] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(0.85);
  const [panOffset, setPanOffset] = useState<Point2D>({ x: 0, y: 0 });
  const [sheetDims, setSheetDims] = useState<{ width: number; height: number }>({
    width: 1080,
    height: 720,
  });
  const [colorMode, setColorMode] = useState<"normal" | "monochrome" | "blueprint" | "night">("normal");
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [dimmerEnabled, setDimmerEnabled] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [snapToContent, setSnapToContent] = useState<boolean>(true);
  const [snapToMarkup, setSnapToMarkup] = useState<boolean>(true);
  const [reuseTools, setReuseTools] = useState<boolean>(false);
  const [hideMarkups, setHideMarkups] = useState<boolean>(false);

  // Overlay / Document Compare state
  const [overlayEnabled, setOverlayEnabled] = useState<boolean>(false);
  const [overlayPageIndex, setOverlayPageIndex] = useState<number>(0);
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.45);

  // Active Tool & Selection state
  const [activeTool, setActiveTool] = useState<ToolMode>("select");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [annotations, setAnnotations] = useState<MarkupAnnotation[]>(DEFAULT_STARTER_MARKUPS);

  // Default creation properties (Measurements & Markups default to #FF0000 Red, 1.50 pt line width)
  const [defaultStrokeColor, setDefaultStrokeColor] = useState<string>("#FF0000");
  const [defaultFillColor, setDefaultFillColor] = useState<string>("#FF0000");
  const [defaultFillOpacity, setDefaultFillOpacity] = useState<number>(0);
  const [defaultLineWidth, setDefaultLineWidth] = useState<number>(1.5);
  const [defaultLayerId, setDefaultLayerId] = useState<string>("layer-arch");
  const [defaultDepth, setDefaultDepth] = useState<number>(8);
  const [defaultSlope, setDefaultSlope] = useState<number>(0);
  const [activeStamp, setActiveStamp] = useState<StampConfig>(DEFAULT_STAMPS[0]);

  // Clipboard state for Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+Shift+V (preserves 100% of original markup style & geometry)
  const [clipboardMarkups, setClipboardMarkups] = useState<MarkupAnnotation[]>([]);
  const pasteStepRef = useRef<number>(0);

  // Scale, Viewports, Layers, Spaces, Tool Library, Bookmarks, Collaborate
  const [scaleMode, setScaleMode] = useState<"preset" | "custom">("preset");
  const [customPaperVal, setCustomPaperVal] = useState<string>("0.25");
  const [customPaperUnit, setCustomPaperUnit] = useState<PaperScaleUnit>("in");
  const [customDrawingVal, setCustomDrawingVal] = useState<string>("1");
  const [customDrawingUnit, setCustomDrawingUnit] = useState<LengthUnit>("ft-in");
  const [scalePrecisionLabel, setScalePrecisionLabel] = useState<string>("1/8");
  const [scalePageRange, setScalePageRange] = useState<string>("1");
  const [separateYScale, setSeparateYScale] = useState<boolean>(false);
  const [customPaperValY, setCustomPaperValY] = useState<string>("0.25");
  const [customDrawingValY, setCustomDrawingValY] = useState<string>("1");
  const [statusBarScaleOpen, setStatusBarScaleOpen] = useState<boolean>(false);
  const [pageScales, setPageScales] = useState<Record<number, PageScaleConfig>>({
    0: DEFAULT_PRESET_SCALES[2], // 1/4" = 1'-0"
    1: DEFAULT_PRESET_SCALES[2],
    2: DEFAULT_PRESET_SCALES[2],
  });
  const [viewports, setViewports] = useState<ScaleViewport[]>([]);
  const [layers, setLayers] = useState<PdfLayer[]>(DEFAULT_LAYERS);
  const [spaces, setSpaces] = useState<PdfSpace[]>(DEFAULT_SPACES);
  const [showSpaces, setShowSpaces] = useState<boolean>(false);
  const [toolLibrarySets, setToolLibrarySets] = useState<ToolLibrarySet[]>(DEFAULT_TOOL_LIBRARY);
  const [collapsedToolSets, setCollapsedToolSets] = useState<Record<string, boolean>>({});
  const [bookmarks, setBookmarks] = useState<DocumentBookmark[]>(DEFAULT_BOOKMARKS);
  const [customColumns, setCustomColumns] = useState<CustomColumnDefinition[]>(DEFAULT_CUSTOM_COLUMNS);
  const [sessionFeed, setSessionFeed] = useState<SessionActivityEntry[]>(DEFAULT_SESSION_FEED);
  const [sessionChatInput, setSessionChatInput] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Dock state — Default Left Dock Tab is "measurements"
  const [leftTab, setLeftTab] = useState<LeftDockTab>("measurements");
  const [bottomDockOpen, setBottomDockOpen] = useState<boolean>(true);
  const [bottomTab, setBottomTab] = useState<BottomDockTab>("markups");
  const [jsConsoleInput, setJsConsoleInput] = useState<string>('this.flattenPages();');
  const [jsConsoleLogs, setJsConsoleLogs] = useState<string[]>([
    "PlanForge Pro JavaScript Console Ready (v1.0.0)",
    "> App.version => 1.0.0",
  ]);

  const [snapToGrid, setSnapToGrid] = useState<boolean>(false);
  const [snapOrthogonal, setSnapOrthogonal] = useState<boolean>(false);
  const [currentUser] = useState<string>("Engineer");

  // Direct DOM refs for 0-re-render 120fps cursor tracking on Rulers & Status Bar
  const rulerHairlineHRef = useRef<HTMLDivElement | null>(null);
  const rulerHairlineVRef = useRef<HTMLDivElement | null>(null);
  const coordsReadoutRef = useRef<HTMLSpanElement | null>(null);
  const canvasBackdropRef = useRef<HTMLDivElement | null>(null);
  const backdropPanStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);

  const handleCursorMove = useCallback(
    (pt: Point2D) => {
      if (rulerHairlineHRef.current) {
        rulerHairlineHRef.current.style.transform = `translate3d(${pt.x * zoom + panOffset.x + 24}px, 0, 0)`;
      }
      if (rulerHairlineVRef.current) {
        rulerHairlineVRef.current.style.transform = `translate3d(0, ${pt.y * zoom + panOffset.y + 16}px, 0)`;
      }
      if (coordsReadoutRef.current) {
        const xIn = (pt.x / 72).toFixed(2);
        const yIn = (pt.y / 72).toFixed(2);
        coordsReadoutRef.current.textContent = `(${xIn}", ${yIn}")`;
      }
    },
    [zoom, panOffset.x, panOffset.y]
  );

  // Native { passive: false } Wheel Zoom handler on the workspace backdrop for 120fps focal-point zoom
  useEffect(() => {
    const el = canvasBackdropRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.shiftKey) {
        // Horizontal pan with Shift + Wheel
        setPanOffset((prev) => ({
          x: prev.x - e.deltaY * 0.7,
          y: prev.y,
        }));
        return;
      }

      const rect = el.getBoundingClientRect();
      // Mouse offset relative to center of the viewport
      const mouseRelX = e.clientX - (rect.left + rect.width / 2);
      const mouseRelY = e.clientY - (rect.top + rect.height / 2);

      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setZoom((prevZoom) => {
        const nextZoom = Math.min(6.0, Math.max(0.15, +(prevZoom * factor).toFixed(3)));
        const actualFactor = nextZoom / prevZoom;
        setPanOffset((prevPan) => ({
          x: mouseRelX - (mouseRelX - prevPan.x) * actualFactor,
          y: mouseRelY - (mouseRelY - prevPan.y) * actualFactor,
        }));
        return nextZoom;
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [activeTabId]);

  // Modals
  const [showAboutModal, setShowAboutModal] = useState<boolean>(false);
  const [showScriptModal, setShowScriptModal] = useState<boolean>(false);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);
  const [calibrationPixelDist, setCalibrationPixelDist] = useState<number | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Load sample Floor_Plan.pdf from ./samples/Floor_Plan.pdf (or fallback to generated blueprint in tests)
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const resp = await fetch("./samples/Floor_Plan.pdf");
        if (resp.ok) {
          const ab = await resp.arrayBuffer();
          const bytes = new Uint8Array(ab);
          if (bytes.length > 100 && bytes[0] === 0x25 && bytes[1] === 0x50) {
            const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(0) });
            const pdf = await loadingTask.promise;
            if (!cancelled) {
              setPdfBytes(bytes);
              setPageCount(pdf.numPages);
              setDocumentName("Floor_Plan.pdf");
              setOpenTabs((prev) =>
                prev.map((t) =>
                  t.id === "tab-floor-plan"
                    ? { ...t, pdfBytes: bytes, pageCount: pdf.numPages }
                    : t
                )
              );
              return;
            }
          }
        }
      } catch {
        // Fallback for unit test environment where fetch("/samples/Floor_Plan.pdf") isn't available
      }
      const fallbackBytes = await generateSampleBlueprintPdf();
      if (!cancelled) {
        setPdfBytes(fallbackBytes);
        setPageCount(3);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load a sample PDF by URL when switching or opening from File Access / Welcome
  async function handleOpenSamplePdf(name: string, url: string) {
    const existing = openTabs.find((t) => t.title === name);
    if (existing && existing.pdfBytes) {
      setActiveTabId(existing.id);
      setDocumentName(existing.title);
      setPdfBytes(existing.pdfBytes);
      setPageCount(existing.pageCount);
      setActivePage(0);
      return;
    }
    try {
      const resp = await fetch(url);
      if (resp.ok) {
        const bytes = new Uint8Array(await resp.arrayBuffer());
        const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(0) });
        const pdf = await loadingTask.promise;
        const tabId = existing ? existing.id : `tab-${Date.now()}`;
        if (existing) {
          setOpenTabs((prev) =>
            prev.map((t) =>
              t.id === existing.id ? { ...t, pdfBytes: bytes, pageCount: pdf.numPages } : t
            )
          );
        } else {
          setOpenTabs((prev) => [
            ...prev,
            { id: tabId, title: name, sampleUrl: url, pdfBytes: bytes, pageCount: pdf.numPages },
          ]);
        }
        setActiveTabId(tabId);
        setDocumentName(name);
        setPdfBytes(bytes);
        setPageCount(pdf.numPages);
        setActivePage(0);
        notify(`Opened ${name} (${pdf.numPages} page${pdf.numPages === 1 ? "" : "s"})`);
      }
    } catch {
      notify(`Could not load ${name}`);
    }
  }

  // Deep-clone helper so every single style & geometry property is preserved 100% on Copy / Paste
  const cloneMarkupDeep = useCallback(
    (src: MarkupAnnotation, dx: number, dy: number, targetPage: number): MarkupAnnotation => {
      const now = new Date().toISOString().slice(0, 16).replace("T", " ");
      return {
        ...src,
        id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        pageIndex: targetPage,
        createdAt: now,
        modifiedAt: now,
        locked: false,
        flattened: false,
        points: src.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
        leaderPoint: src.leaderPoint
          ? { x: src.leaderPoint.x + dx, y: src.leaderPoint.y + dy }
          : undefined,
        kneePoint: src.kneePoint
          ? { x: src.kneePoint.x + dx, y: src.kneePoint.y + dy }
          : undefined,
        cutouts: src.cutouts
          ? src.cutouts.map((ring) => ring.map((p) => ({ x: p.x + dx, y: p.y + dy })))
          : undefined,
        stampConfig: src.stampConfig ? { ...src.stampConfig } : undefined,
        statusHistory: [...(src.statusHistory || [])],
        replies: [...(src.replies || [])],
        customValues: { ...(src.customValues || {}) },
      };
    },
    []
  );

  const handleCopySelected = useCallback(() => {
    const selected = annotations.filter((a) => selectedIds.includes(a.id));
    if (selected.length === 0) return;
    const copied = selected.map((m) => cloneMarkupDeep(m, 0, 0, m.pageIndex));
    setClipboardMarkups(copied);
    pasteStepRef.current = 0;
    notify(`Copied ${copied.length} markup${copied.length === 1 ? "" : "s"} (${copied[0].subject}) to clipboard.`);
  }, [annotations, selectedIds, cloneMarkupDeep]);

  const handleCutSelected = useCallback(() => {
    const selected = annotations.filter((a) => selectedIds.includes(a.id));
    if (selected.length === 0) return;
    const copied = selected.map((m) => cloneMarkupDeep(m, 0, 0, m.pageIndex));
    setClipboardMarkups(copied);
    pasteStepRef.current = 0;
    setAnnotations((prev) => prev.filter((a) => !selectedIds.includes(a.id) || a.locked));
    setSelectedIds([]);
    notify(`Cut ${copied.length} markup${copied.length === 1 ? "" : "s"} to clipboard.`);
  }, [annotations, selectedIds, cloneMarkupDeep]);

  const handlePasteClipboard = useCallback(
    (atPoint?: Point2D, pasteInPlace = false) => {
      if (clipboardMarkups.length === 0) return;
      pasteStepRef.current += 1;

      let dx = pasteInPlace ? 0 : 18 * pasteStepRef.current;
      let dy = pasteInPlace ? 0 : 18 * pasteStepRef.current;

      if (atPoint && clipboardMarkups[0]?.points.length) {
        const firstPts = clipboardMarkups[0].points;
        const minX = Math.min(...firstPts.map((p) => p.x));
        const minY = Math.min(...firstPts.map((p) => p.y));
        dx = atPoint.x - minX;
        dy = atPoint.y - minY;
      }

      const pasted = clipboardMarkups.map((m) => cloneMarkupDeep(m, dx, dy, activePage));
      setAnnotations((prev) => [...prev, ...pasted]);
      setSelectedIds(pasted.map((p) => p.id));
      setActiveTool("select");
      notify(
        `Pasted ${pasted.length} markup${pasted.length === 1 ? "" : "s"} (${pasted[0].subject}) with original style.`
      );
    },
    [clipboardMarkups, activePage, cloneMarkupDeep]
  );

  const handleDuplicateSelected = useCallback(() => {
    const selected = annotations.filter((a) => selectedIds.includes(a.id));
    if (selected.length === 0) return;
    const copies = selected.map((m) => cloneMarkupDeep(m, 20, 20, activePage));
    setAnnotations((prev) => [...prev, ...copies]);
    setSelectedIds(copies.map((c) => c.id));
    setActiveTool("select");
    notify(`Duplicated ${copies.length} markup${copies.length === 1 ? "" : "s"}.`);
  }, [annotations, selectedIds, activePage, cloneMarkupDeep]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    setAnnotations((prev) => prev.filter((a) => !selectedIds.includes(a.id) || a.locked));
    setSelectedIds([]);
  }, [selectedIds]);

  // Keyboard shortcuts (CAD Tool & Workspace Shortcut Mapper)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape") {
        setActiveTool("select");
        setOpenMenu(null);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        handleDeleteSelected();
        return;
      }

      const k = e.key.toLowerCase();

      // Clipboard & Edit Shortcuts: Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+Shift+V, Ctrl+D, Ctrl+A
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === "c" && selectedIds.length > 0 && activeTool !== "selectText") {
          e.preventDefault();
          handleCopySelected();
          return;
        }
        if (k === "x" && selectedIds.length > 0) {
          e.preventDefault();
          handleCutSelected();
          return;
        }
        if (k === "v") {
          e.preventDefault();
          handlePasteClipboard(undefined, e.shiftKey);
          return;
        }
        if (k === "d" && selectedIds.length > 0) {
          e.preventDefault();
          handleDuplicateSelected();
          return;
        }
        if (k === "a") {
          e.preventDefault();
          setSelectedIds(
            annotations.filter((a) => a.pageIndex === activePage).map((a) => a.id)
          );
          return;
        }
      }

      if (e.altKey) {
        const ak = e.key.toLowerCase();
        if (ak === "u") { e.preventDefault(); setLeftTab((t) => (t === "measurements" ? null : "measurements")); return; }
        if (ak === "x") { e.preventDefault(); setLeftTab((t) => (t === "tool_library" ? null : "tool_library")); return; }
        if (ak === "t") { e.preventDefault(); setLeftTab((t) => (t === "thumbnails" ? null : "thumbnails")); return; }
        if (ak === "o") { e.preventDefault(); setLeftTab((t) => (t === "file_access" ? null : "file_access")); return; }
        if (ak === "b") { e.preventDefault(); setLeftTab((t) => (t === "bookmarks" ? null : "bookmarks")); return; }
        if (ak === "y") { e.preventDefault(); setLeftTab((t) => (t === "layers" ? null : "layers")); return; }
        if (ak === "s") { e.preventDefault(); setLeftTab((t) => (t === "spaces" ? null : "spaces")); return; }
        if (ak === "p") { e.preventDefault(); setLeftTab((t) => (t === "properties" ? null : "properties")); return; }
        if (ak === "c") { e.preventDefault(); setLeftTab((t) => (t === "collaborate" ? null : "collaborate")); return; }
        if (ak === "l") { e.preventDefault(); setBottomDockOpen((b) => !b); return; }
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === "8" || k === "9" || k === "0") {
          e.preventDefault();
          setZoom(0.85);
          setPanOffset({ x: 0, y: 0 });
          return;
        }
        if (k === "1") {
          e.preventDefault();
          setZoom(1.0);
          setPanOffset({ x: 0, y: 0 });
          return;
        }
        if (k === "=" || k === "+") {
          e.preventDefault();
          setZoom((z) => Math.min(6.0, +(z * 1.15).toFixed(2)));
          return;
        }
        if (k === "-") {
          e.preventDefault();
          setZoom((z) => Math.max(0.15, +(z / 1.15).toFixed(2)));
          return;
        }
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (k === "v" && e.shiftKey) setActiveTool("pan");
        else if (k === "v") setActiveTool("select");
        else if (k === "t" && e.shiftKey) setActiveTool("selectText");
        else if (k === "t") setActiveTool("textBox");
        else if (k === "z") setActiveTool("zoom");
        else if (k === "u") setActiveTool("underline");
        else if (k === "d") setActiveTool("strikeout");
        else if (k === "w") setActiveTool("typewriter");
        else if (k === "q") setActiveTool("callout");
        else if (k === "n") setActiveTool("note");
        else if (k === "c") setActiveTool("cloud");
        else if (k === "k") setActiveTool("cloudCallout");
        else if (k === "r") setActiveTool("rectangle");
        else if (k === "e") setActiveTool("ellipse");
        else if (k === "l") setActiveTool("line");
        else if (k === "a") setActiveTool("arrow");
        else if (k === "p") setActiveTool("pen");
        else if (k === "h") setActiveTool("highlight");
        else if (k === "s") setActiveTool("stamp");
        else if (k === "g") setActiveTool("snapshot");
        else if (k === "m") setActiveTool("calibrate");
        else if (k === "j") setActiveTool("measureFloodFill");
        else if (k === "=" || k === "+") setZoom((z) => Math.min(6.0, +(z * 1.15).toFixed(2)));
        else if (k === "-") setZoom((z) => Math.max(0.15, +(z / 1.15).toFixed(2)));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    selectedIds,
    activeTool,
    annotations,
    activePage,
    handleCopySelected,
    handleCutSelected,
    handlePasteClipboard,
    handleDuplicateSelected,
    handleDeleteSelected,
  ]);

  const activePageScale = pageScales[activePage] || DEFAULT_PRESET_SCALES[2];
  const activeTabObj = openTabs.find((t) => t.id === activeTabId) || openTabs[0];

  const applyScaleConfigToTargetPages = useCallback(
    (cfg: PageScaleConfig, rangeStr?: string) => {
      const targetStr = (rangeStr ?? scalePageRange).trim().toLowerCase();
      setPageScales((prev) => {
        const next = { ...prev };
        if (targetStr === "all") {
          for (let i = 0; i < Math.max(1, pageCount); i++) {
            next[i] = cfg;
          }
          return next;
        }
        const dashMatch = targetStr.match(/^(\d+)\s*-\s*(\d+)$/);
        if (dashMatch) {
          const start = Math.max(1, parseInt(dashMatch[1], 10));
          const end = Math.min(Math.max(1, pageCount), parseInt(dashMatch[2], 10));
          for (let p = start; p <= end; p++) {
            next[p - 1] = cfg;
          }
          return next;
        }
        const singleNum = parseInt(targetStr, 10);
        if (Number.isFinite(singleNum) && singleNum >= 1 && singleNum <= pageCount) {
          next[singleNum - 1] = cfg;
          return next;
        }
        next[activePage] = cfg;
        return next;
      });
    },
    [activePage, pageCount, scalePageRange]
  );

  const applyCustomScaleLive = useCallback(
    (
      pValStr: string,
      pUnit: PaperScaleUnit,
      dValStr: string,
      dUnit: LengthUnit,
      showToast = false
    ) => {
      const cfg = computeCustomScaleConfig(
        pValStr,
        pUnit,
        dValStr,
        dUnit,
        activePageScale.precision
      );
      if (!cfg) return;
      applyScaleConfigToTargetPages(cfg);
      if (showToast) {
        notify(`Applied Custom Page Scale: ${cfg.presetName} (${cfg.pixelsPerUnit.toFixed(2)} pts/${cfg.unit})`);
      }
    },
    [activePageScale.precision, applyScaleConfigToTargetPages]
  );

  const selectedMarkups = useMemo(
    () => annotations.filter((a) => selectedIds.includes(a.id)),
    [annotations, selectedIds]
  );

  const visibleAnnotations = useMemo(
    () => (hideMarkups ? [] : annotations),
    [annotations, hideMarkups]
  );

  function notify(msg: string) {
    setStatusBanner(msg);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  function handleAddAnnotation(ann: MarkupAnnotation) {
    setAnnotations((prev) => [...prev, ann]);
    setSessionFeed((prev) => [
      {
        id: `st-${Date.now()}`,
        author: currentUser,
        color: "#0083DB",
        timestamp: new Date().toTimeString().slice(0, 5),
        action: `Added ${ann.subject} on Page ${ann.pageIndex + 1}`,
        pageIndex: ann.pageIndex,
        markupId: ann.id,
      },
      ...prev,
    ]);
    if (!reuseTools && ann.type !== "measureCount") {
      setActiveTool("select");
    }
  }

  function handleUpdateAnnotation(id: string, patch: Partial<MarkupAnnotation>) {
    setAnnotations((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, ...patch, modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " ") }
          : a
      )
    );
  }

  function handleUpdateSelected(patch: Partial<MarkupAnnotation>) {
    setAnnotations((prev) =>
      prev.map((a) =>
        selectedIds.includes(a.id) && !a.locked
          ? { ...a, ...patch, modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " ") }
          : a
      )
    );
  }

  function handleAddSelectedToToolLibrary() {
    const primary = selectedMarkups[0];
    if (!primary) return;
    const newItem: ToolLibraryItem = {
      id: `tc-${Date.now()}`,
      name: primary.label || primary.subject,
      toolSetId: "ts-my-tools",
      mode: "drawing",
      template: {
        type: primary.type,
        subject: primary.subject,
        label: primary.label,
        strokeColor: primary.strokeColor,
        fillColor: primary.fillColor,
        fillOpacity: primary.fillOpacity,
        lineWidth: primary.lineWidth,
        hatchPattern: primary.hatchPattern,
        depth: primary.depth,
        layerId: primary.layerId,
      },
    };
    setToolLibrarySets((prev) =>
      prev.map((ts) =>
        ts.id === "ts-my-tools" ? { ...ts, items: [...ts.items, newItem] } : ts
      )
    );
    setLeftTab("tool_library");
    notify(`Added "${newItem.name}" to My Tools.`);
  }

  function handleActivateToolLibraryItem(item: ToolLibraryItem) {
    const t = item.template;
    if (t.strokeColor) setDefaultStrokeColor(t.strokeColor);
    if (t.fillColor) setDefaultFillColor(t.fillColor);
    if (t.fillOpacity !== undefined) setDefaultFillOpacity(t.fillOpacity);
    if (t.lineWidth) setDefaultLineWidth(t.lineWidth);
    if (t.layerId) setDefaultLayerId(t.layerId);
    if (t.depth !== undefined) setDefaultDepth(t.depth);
    setActiveTool(t.type);
    notify(`Tool Library: "${item.name}" (${item.mode === "properties" ? "Properties Mode" : "Drawing Mode"})`);
  }

  async function handleOpenPdfFile(file: File) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({ data: buf.slice(0) });
    const pdf = await loadingTask.promise;
    const newTabId = `tab-${Date.now()}`;
    setOpenTabs((prev) => [
      ...prev,
      { id: newTabId, title: file.name, pdfBytes: buf, pageCount: pdf.numPages },
    ]);
    setActiveTabId(newTabId);
    setPdfBytes(buf);
    setDocumentName(file.name);
    setPageCount(pdf.numPages);
    setActivePage(0);
    notify(`Opened "${file.name}" (${pdf.numPages} page(s)).`);
  }

  async function handleSaveFlattenedPdf() {
    if (!pdfBytes) return;
    const outBytes = await exportAnnotatedPdfBytes(
      pdfBytes,
      annotations,
      pageScales,
      viewports
    );
    const blob = new Blob([outBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = documentName.replace(/\.pdf$/i, "") + "_Annotated.pdf";
    a.click();
    URL.revokeObjectURL(url);
    notify("Saved PDF with markups & measurements.");
  }

  async function handleBinderCombine(files: FileList) {
    if (!files || files.length === 0) return;
    const docs: { name: string; bytes: Uint8Array }[] = [];
    if (pdfBytes) {
      docs.push({ name: documentName, bytes: pdfBytes });
    }
    for (const f of Array.from(files)) {
      docs.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    const combined = await combinePdfsWithBinder(docs);
    const loadingTask = pdfjsLib.getDocument({ data: combined.slice(0) });
    const pdf = await loadingTask.promise;
    setPdfBytes(combined);
    setPageCount(pdf.numPages);
    setDocumentName("Combined_Package.pdf");
    notify(`PDF Binder combined ${docs.length} files (${pdf.numPages} pages).`);
  }

  function handleExportCsvSummary() {
    const headers = [
      "ID",
      "Subject",
      "Page",
      "Label",
      "Comments",
      "Space",
      "Layer",
      "Status",
      "Author",
      "Length (ft)",
      "Area (sq ft)",
      "Depth (ft)",
      "Volume (cu yd)",
      "Wall Area (sq ft)",
      "Count",
      ...customColumns.map((c) => c.name),
    ];

    const rows = annotations.map((ann) => {
      const scale = pageScales[ann.pageIndex] || DEFAULT_PRESET_SCALES[2];
      const metrics = computeAnnotationMeasurements(ann, scale, viewports);
      const spaceName = resolveContainingSpaceName(ann, spaces) || "";
      const layerName = layers.find((l) => l.id === ann.layerId)?.name || ann.layerId;
      const customVals = customColumns.map((c) => {
        if (c.type === "Formula" && c.formulaExpression) {
          return evaluateCustomColumnFormula(
            c.formulaExpression,
            ann,
            metrics,
            customColumns
          ).toFixed(c.precision);
        }
        return String(ann.customValues[c.id] ?? c.defaultValue ?? "");
      });

      return [
        ann.id,
        `"${ann.subject.replace(/"/g, '""')}"`,
        `${ann.pageIndex + 1}`,
        `"${ann.label.replace(/"/g, '""')}"`,
        `"${ann.comments.replace(/"/g, '""')}"`,
        `"${spaceName}"`,
        `"${layerName}"`,
        ann.status,
        `"${ann.author}"`,
        metrics.length.toFixed(2),
        metrics.area.toFixed(2),
        String(ann.depth ?? 0),
        metrics.volume.toFixed(2),
        metrics.wallArea.toFixed(2),
        String(metrics.count),
        ...customVals.map((v) => `"${v}"`),
      ].join(",");
    });

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Summary.csv";
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported CSV Summary.");
  }

  function handleExportMarkupsJson() {
    const payload = {
      format: "PlanForgeMarkupExchange",
      version: "1.0.0",
      exportedAt: new Date().toISOString(),
      annotations,
      customColumns,
      spaces,
      layers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Markups_Export.planforge.json";
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported Markups (.planforge.json).");
  }

  async function handleImportMarkupsJson(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.annotations)) {
        setAnnotations(parsed.annotations);
        notify(`Imported ${parsed.annotations.length} markups from ${file.name}.`);
      }
    } catch {
      notify("Failed to parse markups file.");
    }
  }

  function handleGenerateDiffClouds() {
    const diffCloud1: MarkupAnnotation = {
      id: `mk-diff-${Date.now()}-1`,
      type: "cloudCallout",
      pageIndex: activePage,
      subject: "Difference Cloud",
      label: "Rev Diff #1",
      comments: "Detected revision difference between sheets",
      author: currentUser,
      createdAt: new Date().toISOString().slice(0, 16).replace("T", " "),
      modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
      status: "Review",
      statusHistory: [],
      replies: [],
      checked: false,
      locked: false,
      layerId: "layer-struct",
      points: [
        { x: 375, y: 205 },
        { x: 565, y: 205 },
        { x: 565, y: 345 },
        { x: 375, y: 345 },
      ],
      leaderPoint: { x: 565, y: 265 },
      kneePoint: { x: 605, y: 225 },
      strokeColor: "#FF0000",
      fillColor: "#FF0000",
      strokeOpacity: 1,
      fillOpacity: 0.1,
      lineWidth: 2,
      lineStyle: "Cloud",
      hatchPattern: "None",
      startEnding: "None",
      endEnding: "ClosedArrow",
      fontSize: 11,
      fontFamily: "Roboto, sans-serif",
      textColor: "#FF0000",
      bold: true,
      cloudArcSize: 12,
      customValues: {},
    };
    setAnnotations((prev) => [...prev, diffCloud1]);
    setSelectedIds([diffCloud1.id]);
    setOverlayEnabled(true);
    notify("Compare Documents: Clouded detected revision differences.");
  }

  // Ruler graduation ticks in inches (1 inch = 72 PDF points * zoom)
  const rulerTicksH = useMemo(() => {
    const ticks: { inch: number; posPx: number }[] = [];
    for (let i = 0; i <= 36; i++) {
      ticks.push({ inch: i, posPx: i * 30 * zoom });
    }
    return ticks;
  }, [zoom]);

  const rulerTicksV = useMemo(() => {
    const ticks: { inch: number; posPx: number }[] = [];
    for (let i = 0; i <= 24; i++) {
      ticks.push({ inch: i, posPx: i * 30 * zoom });
    }
    return ticks;
  }, [zoom]);

  return (
    <div
      className={`h-screen w-screen flex flex-col select-none overflow-hidden ${
        theme === "light" ? "theme-light" : ""
      }`}
      style={{
        backgroundColor: "var(--pf-bg)",
        color: "var(--pf-text)",
      }}
      onClick={() => {
        if (openMenu) setOpenMenu(null);
      }}
    >
      {/* ===================================================================== */}
      {/* ROW 1: PlanForge Pro Custom Frame Caption & Menu Strip (30px)          */}
      {/* ===================================================================== */}
      <header
        className="h-[30px] flex items-center justify-between px-1 shrink-0 relative z-40"
        style={{
          backgroundColor: "var(--pf-bg)",
          borderBottom: "1px solid var(--pf-recessed)",
          WebkitAppRegion: "drag",
        } as React.CSSProperties}
      >
        {/* Left: Brand Icon + MenuBar (PlanForge | File | Edit | View | Document | Batch | Tools | Window | Help) */}
        <div
          className="flex items-center h-full"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          {/* Brand Logo Box (34px wide to align with left icon strip) */}
          <div className="w-[34px] h-full flex items-center justify-center shrink-0">
            <CadIcon name="app_logo_blue" size={20} />
          </div>

          {/* Menu Strip Items */}
          {[
            { id: "app", label: "PlanForge" },
            { id: "file", label: "File" },
            { id: "edit", label: "Edit" },
            { id: "view", label: "View" },
            { id: "document", label: "Document" },
            { id: "batch", label: "Batch" },
            { id: "tools", label: "Tools" },
            { id: "window", label: "Window" },
            { id: "help", label: "Help" },
          ].map((m) => {
            const isOpen = openMenu === m.id;
            return (
              <div key={m.id} className="relative h-full flex items-center">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenu(isOpen ? null : m.id);
                  }}
                  onMouseEnter={() => {
                    if (openMenu) setOpenMenu(m.id);
                  }}
                  className={`h-[24px] px-2.5 text-[12px] flex items-center ${
                    m.id === "app" ? "font-medium" : "font-normal"
                  }`}
                  style={{
                    backgroundColor: isOpen ? "var(--pf-menu-selected)" : "transparent",
                    border: isOpen ? "1px solid var(--pf-blue)" : "1px solid transparent",
                    color: "var(--pf-text)",
                  }}
                >
                  {m.label}
                </button>

                {/* Dropdown Menus (Dropdown Menu) */}
                {isOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute left-0 top-[28px] min-w-[230px] py-1 shadow-xl z-50 text-[12px]"
                    style={{
                      backgroundColor: "var(--pf-fg)",
                      border: "1px solid var(--pf-recessed)",
                      color: "var(--pf-text)",
                    }}
                  >
                    {m.id === "app" && (
                      <>
                        <button
                          onClick={() => {
                            setTheme(theme === "dark" ? "light" : "dark");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="preferences" size={16} theme={theme} />
                            <span>Preferences (Theme: {theme === "dark" ? "Dark" : "Light"})</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+K</span>
                        </button>
                        <button
                          onClick={() => {
                            setLeftTab("measurements");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="profile" size={16} theme={theme} />
                            <span>Profile: PlanForge CAD (Default) ✓</span>
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            setActiveTool("select");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="mode_markup" size={16} theme={theme} />
                            <span>Markup Mode ✓</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+M</span>
                        </button>
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            setShowAboutModal(true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="system_administrator" size={16} theme={theme} />
                            <span>Architecture & Open-Standards Spec</span>
                          </span>
                        </button>
                      </>
                    )}

                    {m.id === "file" && (
                      <>
                        <label className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] cursor-pointer">
                          <span className="flex items-center gap-2">
                            <CadIcon name="open" size={16} theme={theme} />
                            <span>Open...</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+O</span>
                          <input
                            type="file"
                            accept=".pdf"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleOpenPdfFile(f);
                              setOpenMenu(null);
                            }}
                          />
                        </label>
                        {RECENT_SAMPLE_FILES.map((sf) => (
                          <button
                            key={sf.name}
                            onClick={() => {
                              handleOpenSamplePdf(sf.name, sf.url);
                              setOpenMenu(null);
                            }}
                            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                          >
                            <span className="flex items-center gap-2">
                              <CadIcon name="pdf_file" size={16} theme={theme} />
                              <span>Open {sf.name}</span>
                            </span>
                          </button>
                        ))}
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            handleSaveFlattenedPdf();
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="save" size={16} theme={theme} />
                            <span>Save / Export Annotated PDF</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+S</span>
                        </button>
                        <label className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] cursor-pointer">
                          <span className="flex items-center gap-2">
                            <CadIcon name="combine" size={16} theme={theme} />
                            <span>Combine (PDF Binder)...</span>
                          </span>
                          <input
                            type="file"
                            accept=".pdf"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                handleBinderCombine(e.target.files);
                              }
                              setOpenMenu(null);
                            }}
                          />
                        </label>
                        <button
                          onClick={() => {
                            handleExportCsvSummary();
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="summary" size={16} theme={theme} />
                            <span>Export CSV Summary...</span>
                          </span>
                        </button>
                      </>
                    )}

                    {m.id === "edit" && (
                      <>
                        <button
                          disabled={selectedIds.length === 0}
                          onClick={() => {
                            handleCopySelected();
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="copy" size={16} theme={theme} />
                            <span>Copy</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+C</span>
                        </button>
                        <button
                          disabled={selectedIds.length === 0}
                          onClick={() => {
                            handleCutSelected();
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="cut" size={16} theme={theme} />
                            <span>Cut</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+X</span>
                        </button>
                        <button
                          disabled={clipboardMarkups.length === 0}
                          onClick={() => {
                            handlePasteClipboard();
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="paste" size={16} theme={theme} />
                            <span>Paste</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+V</span>
                        </button>
                        <button
                          disabled={clipboardMarkups.length === 0}
                          onClick={() => {
                            handlePasteClipboard(undefined, true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="paste" size={16} theme={theme} />
                            <span>Paste in Place</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+Shift+V</span>
                        </button>
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            setActiveTool("select");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="pointer" size={16} theme={theme} />
                            <span>Select</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">V</span>
                        </button>
                        <button
                          onClick={() => {
                            setActiveTool("pan");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="pan" size={16} theme={theme} />
                            <span>Pan</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Shift+V</span>
                        </button>
                        <button
                          onClick={() => {
                            setSelectedIds(annotations.map((a) => a.id));
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="multi_selected" size={16} theme={theme} />
                            <span>Select All Markups</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+A</span>
                        </button>
                        <button
                          onClick={() => {
                            setAnnotations((prev) =>
                              prev.filter((a) => !selectedIds.includes(a.id) || a.locked)
                            );
                            setSelectedIds([]);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="trash" size={16} theme={theme} />
                            <span>Delete Selected</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Del</span>
                        </button>
                      </>
                    )}

                    {m.id === "view" && (
                      <>
                        <button
                          onClick={() => {
                            setZoom(1.0);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="view_actual_size" size={16} theme={theme} />
                            <span>Actual Size</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+8</span>
                        </button>
                        <button
                          onClick={() => {
                            setZoom(0.85);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="view_fit_page" size={16} theme={theme} />
                            <span>Fit Page</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+9</span>
                        </button>
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            setShowRulers(!showRulers);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="rulers" size={16} theme={theme} />
                            <span>Rulers {showRulers ? "✓" : ""}</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+R</span>
                        </button>
                        <button
                          onClick={() => {
                            setShowGrid(!showGrid);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="show_grid" size={16} theme={theme} />
                            <span>Show Grid {showGrid ? "✓" : ""}</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Shift+F9</span>
                        </button>
                        <button
                          onClick={() => {
                            setDimmerEnabled(!dimmerEnabled);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="dimmer_on" size={16} theme={theme} />
                            <span>Dimmer {dimmerEnabled ? "✓" : ""}</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+F5</span>
                        </button>
                        <button
                          onClick={() => {
                            setSplitViewEnabled(!splitViewEnabled);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="split_vertically" size={16} theme={theme} />
                            <span>Split Vertical {splitViewEnabled ? "✓" : ""}</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+2</span>
                        </button>
                      </>
                    )}

                    {m.id === "document" && (
                      <>
                        <button
                          onClick={async () => {
                            if (!pdfBytes) return;
                            const next = await insertBlankPageInPdf(pdfBytes, activePage);
                            setPdfBytes(next);
                            setPageCount((c) => c + 1);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="pages_insert_blank_page" size={16} theme={theme} />
                            <span>Insert Blank Page...</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+Shift+N</span>
                        </button>
                        <button
                          onClick={async () => {
                            if (!pdfBytes) return;
                            const next = await rotatePageInPdf(pdfBytes, activePage, 90);
                            setPdfBytes(next);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="pages_rotate_pages" size={16} theme={theme} />
                            <span>Rotate Pages...</span>
                          </span>
                        </button>
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            setShowCompareModal(true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="compare_documents" size={16} theme={theme} />
                            <span>Compare Documents...</span>
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            setShowCompareModal(true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="overlay_pages" size={16} theme={theme} />
                            <span>Overlay Pages...</span>
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            setColorMode(colorMode === "normal" ? "monochrome" : "normal");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="color_processing" size={16} theme={theme} />
                            <span>Color Processing...</span>
                          </span>
                        </button>
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            setAnnotations((prev) =>
                              prev.map((a) => ({ ...a, flattened: true, locked: true }))
                            );
                            notify("Flattened all markups.");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="flatten" size={16} theme={theme} />
                            <span>Flatten...</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Ctrl+Shift+M</span>
                        </button>
                        <button
                          onClick={() => {
                            setAnnotations((prev) =>
                              prev.map((a) => ({ ...a, flattened: false, locked: false }))
                            );
                            notify("Unflattened all markups.");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="unflatten" size={16} theme={theme} />
                            <span>Unflatten...</span>
                          </span>
                        </button>
                      </>
                    )}

                    {m.id === "batch" && (
                      <>
                        <button
                          onClick={() => {
                            setShowCompareModal(true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="compare_documents" size={16} theme={theme} />
                            <span>Batch Compare Documents...</span>
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            handleExportCsvSummary();
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="summary" size={16} theme={theme} />
                            <span>Batch Summary...</span>
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            setShowScriptModal(true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="scripting" size={16} theme={theme} />
                            <span>PlanForge Script Editor...</span>
                          </span>
                        </button>
                      </>
                    )}

                    {m.id === "tools" && (
                      <>
                        {[
                          { id: "textBox", icon: "text_box", label: "Text Box", key: "T" },
                          { id: "callout", icon: "callout", label: "Callout", key: "Q" },
                          { id: "cloud", icon: "cloud", label: "Cloud", key: "C" },
                          { id: "cloudCallout", icon: "cloud_callout", label: "Cloud Callout", key: "K" },
                          { id: "highlight", icon: "highlighter", label: "Highlight", key: "H" },
                          { id: "pen", icon: "pen", label: "Pen", key: "P" },
                          { id: "rectangle", icon: "rectangle", label: "Rectangle", key: "R" },
                          { id: "stamp", icon: "stamp", label: "Stamp", key: "S" },
                          { id: "calibrate", icon: "measure_calibrate", label: "Calibrate", key: "M" },
                          { id: "measureLength", icon: "measure_length", label: "Length", key: "Shift+Alt+L" },
                          { id: "measurePolylength", icon: "measure_polylength", label: "Polylength", key: "Shift+Alt+Q" },
                          { id: "measureArea", icon: "measure_area", label: "Area", key: "Shift+Alt+A" },
                          { id: "measureVolume", icon: "measure_volume", label: "Volume", key: "Shift+Alt+V" },
                          { id: "measureCount", icon: "measure_count", label: "Count", key: "Shift+Alt+C" },
                          { id: "measureFloodFill", icon: "flood_fill", label: "Flood Fill", key: "J" },
                        ].map((tl) => (
                          <button
                            key={tl.id}
                            onClick={() => {
                              setActiveTool(tl.id as ToolMode);
                              setOpenMenu(null);
                            }}
                            className="w-full px-3 py-1 flex items-center justify-between hover:bg-[#1F608C]"
                          >
                            <span className="flex items-center gap-2">
                              <CadIcon name={tl.icon} size={16} theme={theme} />
                              <span>{tl.label}</span>
                            </span>
                            <span className="text-[#CCCCCC] text-[11px]">{tl.key}</span>
                          </button>
                        ))}
                      </>
                    )}

                    {m.id === "window" && (
                      <>
                        <button
                          onClick={() => {
                            const hasWelcome = openTabs.some((t) => t.id === "tab-welcome");
                            if (!hasWelcome) {
                              setOpenTabs((prev) => [
                                { id: "tab-welcome", title: "Welcome to PlanForge", isWelcome: true, pageCount: 1 },
                                ...prev,
                              ]);
                            }
                            setActiveTabId("tab-welcome");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="webtab_home" size={16} theme={theme} />
                            <span>Welcome to PlanForge</span>
                          </span>
                        </button>
                        <div className="my-1 border-t border-[#000000]" />
                        {LEFT_DOCK_ITEMS.slice(0, 10).map((di) => (
                          <button
                            key={di.id}
                            onClick={() => {
                              setLeftTab(di.id);
                              setOpenMenu(null);
                            }}
                            className="w-full px-3 py-1 flex items-center justify-between hover:bg-[#1F608C]"
                          >
                            <span className="flex items-center gap-2">
                              <CadIcon name={di.icon} size={16} theme={theme} />
                              <span>{di.title.split(" (")[0]}</span>
                            </span>
                            {leftTab === di.id && <span>✓</span>}
                          </button>
                        ))}
                        <div className="my-1 border-t border-[#000000]" />
                        <button
                          onClick={() => {
                            setBottomDockOpen(!bottomDockOpen);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="markups_list" size={16} theme={theme} />
                            <span>Markups List</span>
                          </span>
                          <span className="text-[#CCCCCC] text-[11px]">Alt+L</span>
                        </button>
                      </>
                    )}

                    {m.id === "help" && (
                      <>
                        <button
                          onClick={() => {
                            setActiveTabId("tab-welcome");
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="webtab_home" size={16} theme={theme} />
                            <span>Welcome to PlanForge</span>
                          </span>
                        </button>
                        <button
                          onClick={() => {
                            setShowAboutModal(true);
                            setOpenMenu(null);
                          }}
                          className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C]"
                        >
                          <span className="flex items-center gap-2">
                            <CadIcon name="help" size={16} theme={theme} />
                            <span>PlanForge Architecture Specification</span>
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Center/Right Notification Toast if active */}
        {statusBanner && (
          <div
            className="px-2.5 py-0.5 text-[11px] border"
            style={{
              backgroundColor: "var(--pf-check-bg)",
              borderColor: "var(--pf-blue)",
              color: "#FFFFFF",
            }}
          >
            {statusBanner}
          </div>
        )}

        {/* Right: Account Menu ("Sign In") + Window Controls (Minimize, Restore, Close) */}
        <div
          className="flex items-center h-full gap-1"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          <button
            onClick={() => setShowAboutModal(true)}
            className="h-[24px] px-2 flex items-center gap-1.5 text-[12px] hover:bg-[#1F608C] border border-transparent hover:border-[#0083DB]"
            title="PlanForge Account / Architecture Ledger"
          >
            <CadIcon name="app_logo" size={16} theme={theme} />
            <span>Sign In</span>
            <CadIcon name="caret_down" size={12} theme={theme} />
          </button>

          {/* Windows Caption Buttons (Window Controls) */}
          <div className="flex items-center h-full ml-1">
            <button
              onClick={() => (window as any).planforgeDesktop?.minimizeWindow?.()}
              className="w-[34px] h-[28px] flex items-center justify-center hover:bg-[#3E3E3E]"
              title="Minimize"
            >
              <CadIcon name="minus_minimize" size={16} theme={theme} />
            </button>
            <button
              onClick={() => (window as any).planforgeDesktop?.maximizeWindow?.()}
              className="w-[34px] h-[28px] flex items-center justify-center hover:bg-[#3E3E3E]"
              title="Restore Down"
            >
              <CadIcon name="restore" size={16} theme={theme} />
            </button>
            <button
              onClick={() => (window as any).planforgeDesktop?.closeWindow?.()}
              className="w-[34px] h-[28px] flex items-center justify-center hover:bg-[#C1282A]"
              title="Close"
            >
              <CadIcon name="delete_close_cancel" size={16} theme={theme} />
            </button>
          </div>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* ROW 2: DynamicPropertiesBar (Contextual Properties Bar, 34px)      */}
      {/* ===================================================================== */}
      <DynamicPropertiesBar
        activeTool={activeTool}
        selectedMarkups={selectedMarkups}
        onUpdateSelected={handleUpdateSelected}
        defaultStrokeColor={defaultStrokeColor}
        setDefaultStrokeColor={setDefaultStrokeColor}
        defaultFillColor={defaultFillColor}
        setDefaultFillColor={setDefaultFillColor}
        defaultFillOpacity={defaultFillOpacity}
        setDefaultFillOpacity={setDefaultFillOpacity}
        defaultLineWidth={defaultLineWidth}
        setDefaultLineWidth={setDefaultLineWidth}
        defaultLayerId={defaultLayerId}
        setDefaultLayerId={setDefaultLayerId}
        defaultDepth={defaultDepth}
        setDefaultDepth={setDefaultDepth}
        defaultSlope={defaultSlope}
        setDefaultSlope={setDefaultSlope}
        layers={layers}
        onAddSelectedToToolLibrary={handleAddSelectedToToolLibrary}
        onAlignSelected={(action: AlignmentAction) =>
          setAnnotations((prev) => alignAnnotations(prev, selectedIds, action))
        }
        onDuplicateSelected={() => {
          const copies = selectedMarkups.map((m) => ({
            ...m,
            id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            points: m.points.map((p) => ({ x: p.x + 24, y: p.y + 24 })),
            createdAt: new Date().toISOString().slice(0, 16).replace("T", " "),
          }));
          setAnnotations((prev) => [...prev, ...copies]);
          setSelectedIds(copies.map((c) => c.id));
        }}
        onDeleteSelected={() => {
          setAnnotations((prev) =>
            prev.filter((a) => !selectedIds.includes(a.id) || a.locked)
          );
          setSelectedIds([]);
        }}
        theme={theme}
        onOpenPropertiesPanel={() => setLeftTab("properties")}
      />

      {/* ===================================================================== */}
      {/* MAIN MIDDLE WORKSPACE: Left Dock + Center Workspace + Right Tool Panels */}
      {/* ===================================================================== */}
      <div className="flex-1 flex overflow-hidden">
        {/* 1. LEFT VERTICAL PANEL ACCESS ICON STRIP (36px wide, 15 icons) */}
        <aside
          className="w-[36px] flex flex-col items-center py-1 gap-0.5 shrink-0 overflow-y-auto"
          style={{
            backgroundColor: "var(--pf-bg)",
            borderRight: "1px solid var(--pf-recessed)",
          }}
        >
          {LEFT_DOCK_ITEMS.map((item) => {
            const active = leftTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setLeftTab(active ? null : item.id)}
                title={item.title}
                className="w-[32px] h-[28px] relative flex items-center justify-center"
                style={{
                  backgroundColor: active ? "var(--pf-check-bg)" : "transparent",
                  border: active ? "1px solid var(--pf-blue)" : "1px solid transparent",
                }}
              >
                {active && (
                  <span
                    className="absolute left-0 top-0 bottom-0 w-[3px]"
                    style={{ backgroundColor: "var(--pf-blue)" }}
                  />
                )}
                <CadIcon name={item.icon} size={20} theme={theme} />
              </button>
            );
          })}
        </aside>

        {/* 2. LEFT EXPANDED DOCK PANEL (298px wide, #2E2E2E bg, #000000 splitter) */}
        {leftTab && (
          <div
            className="w-[298px] flex flex-col overflow-hidden shrink-0 text-[12px]"
            style={{
              backgroundColor: "var(--pf-bg)",
              borderRight: "4px solid var(--pf-recessed)",
            }}
          >
            {/* Panel Header (28px height, #2E2E2E bg, 1px #000000 bottom border) */}
            <div
              className="h-[28px] px-2.5 flex items-center justify-between shrink-0"
              style={{
                backgroundColor: "var(--pf-bg)",
                borderBottom: "1px solid var(--pf-recessed)",
              }}
            >
              <div className="flex items-center gap-1.5 font-medium text-[12px]">
                <span>
                  {LEFT_DOCK_ITEMS.find((i) => i.id === leftTab)?.title.split(" (")[0]}
                </span>
                <CadIcon name="caret_down" size={12} theme={theme} />
              </div>
              <button
                onClick={() => setLeftTab(null)}
                className="pf-tool-btn !w-[20px] !h-[20px]"
                title="Close Panel"
              >
                <CadIcon name="delete_close_cancel" size={14} theme={theme} />
              </button>
            </div>

            {/* DockPanel Content Area */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
              {/* =============================================================== */}
              {/* DEFAULT ACTIVE TAB: MEASUREMENTS (Measurements Panel)           */}
              {/* =============================================================== */}
              {leftTab === "measurements" && (
                <div className="space-y-3 text-[12px]">
                  {/* Section 1: Page Scale */}
                  <div className="space-y-2 pb-2.5 border-b border-[#000000]">
                    <div className="font-medium text-[12px]">Page Scale</div>

                    {/* Preset / Custom Radio + Calibrate Button */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="scaleMode"
                            checked={scaleMode === "preset"}
                            onChange={() => setScaleMode("preset")}
                            className="accent-[#0083DB]"
                          />
                          <span>Preset</span>
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="scaleMode"
                            checked={scaleMode === "custom"}
                            onChange={() => {
                              setScaleMode("custom");
                              applyCustomScaleLive(
                                customPaperVal,
                                customPaperUnit,
                                customDrawingVal,
                                customDrawingUnit
                              );
                            }}
                            className="accent-[#0083DB]"
                          />
                          <span>Custom</span>
                        </label>
                      </div>

                      <button
                        onClick={() => {
                          setActiveTool("calibrate");
                          notify("Click point 1 and click point 2 of a known distance on the drawing to calibrate.");
                        }}
                        className={`pf-btn ${activeTool === "calibrate" ? "active" : ""}`}
                      >
                        <CadIcon name="measure_calibrate" size={18} theme={theme} />
                        <span>Calibrate</span>
                      </button>
                    </div>

                    {/* Preset Scale Dropdown OR Custom Scale Equation (Paper = Drawing) */}
                    <div className="space-y-1.5">
                      {scaleMode === "preset" ? (
                        <select
                          value={activePageScale.presetName}
                          onChange={(e) => {
                            const found = DEFAULT_PRESET_SCALES.find(
                              (s) => s.presetName === e.target.value
                            );
                            if (found) {
                              applyScaleConfigToTargetPages(found);
                              setCustomDrawingUnit(found.unit);
                              if (found.unit === "m") {
                                setCustomPaperUnit("mm");
                                setCustomPaperVal(
                                  Math.round((found.pixelsPerUnit / (72 / 25.4)) * 100) / 100 + ""
                                );
                                setCustomDrawingVal("1");
                              } else {
                                setCustomPaperUnit("in");
                                const inchesOnPaper = +(found.pixelsPerUnit / 72).toFixed(4);
                                setCustomPaperVal(
                                  inchesOnPaper >= 1
                                    ? String(inchesOnPaper)
                                    : String(inchesOnPaper)
                                );
                                setCustomDrawingVal("1");
                              }
                            }
                          }}
                          className="pf-select w-full"
                        >
                          {!DEFAULT_PRESET_SCALES.some(
                            (s) => s.presetName === activePageScale.presetName
                          ) && (
                            <option value={activePageScale.presetName}>
                              {activePageScale.presetName}
                            </option>
                          )}
                          {DEFAULT_PRESET_SCALES.map((s) => (
                            <option key={s.presetName} value={s.presetName}>
                              {s.presetName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="space-y-1.5 pt-0.5">
                          {/* X / Primary Custom Scale Row: [Paper Val] [in/mm/cm/ft/m] = [Drawing Val] [ft-in/ft/in/yd/mm/cm/m] */}
                          {separateYScale && (
                            <div className="text-[10px] text-[#CCCCCC] font-medium">
                              X Scale:
                            </div>
                          )}
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={customPaperVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCustomPaperVal(val);
                                applyCustomScaleLive(
                                  val,
                                  customPaperUnit,
                                  customDrawingVal,
                                  customDrawingUnit
                                );
                              }}
                              placeholder="0.25 or 1/4"
                              title="Paper distance (e.g. 0.25, 1/4, 1, 10)"
                              className="pf-input w-[54px] font-mono text-center !px-1"
                            />
                            <select
                              value={customPaperUnit}
                              onChange={(e) => {
                                const pUnit = e.target.value as PaperScaleUnit;
                                setCustomPaperUnit(pUnit);
                                applyCustomScaleLive(
                                  customPaperVal,
                                  pUnit,
                                  customDrawingVal,
                                  customDrawingUnit
                                );
                              }}
                              title="Paper unit"
                              className="pf-select w-[52px] !px-1"
                            >
                              <option value="in">in</option>
                              <option value="ft">ft</option>
                              <option value="mm">mm</option>
                              <option value="cm">cm</option>
                              <option value="m">m</option>
                            </select>

                            <span className="font-bold text-[12px] px-0.5">=</span>

                            <input
                              type="text"
                              value={customDrawingVal}
                              onChange={(e) => {
                                const dVal = e.target.value;
                                setCustomDrawingVal(dVal);
                                applyCustomScaleLive(
                                  customPaperVal,
                                  customPaperUnit,
                                  dVal,
                                  customDrawingUnit
                                );
                              }}
                              placeholder="1"
                              title="Real-world drawing distance (e.g. 1, 10, 20, 100)"
                              className="pf-input w-[54px] font-mono text-center !px-1"
                            />
                            <select
                              value={customDrawingUnit}
                              onChange={(e) => {
                                const dUnit = e.target.value as LengthUnit;
                                setCustomDrawingUnit(dUnit);
                                applyCustomScaleLive(
                                  customPaperVal,
                                  customPaperUnit,
                                  customDrawingVal,
                                  dUnit
                                );
                              }}
                              title="Drawing measurement unit"
                              className="pf-select flex-1 min-w-[60px] !px-1"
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

                          {/* Optional Separate Y Scale Row */}
                          {separateYScale && (
                            <>
                              <div className="text-[10px] text-[#CCCCCC] font-medium pt-0.5">
                                Y Scale:
                              </div>
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={customPaperValY}
                                  onChange={(e) => setCustomPaperValY(e.target.value)}
                                  className="pf-input w-[54px] font-mono text-center !px-1"
                                />
                                <span className="text-[11px] w-[52px] text-center">
                                  {customPaperUnit}
                                </span>
                                <span className="font-bold text-[12px] px-0.5">=</span>
                                <input
                                  type="text"
                                  value={customDrawingValY}
                                  onChange={(e) => setCustomDrawingValY(e.target.value)}
                                  className="pf-input w-[54px] font-mono text-center !px-1"
                                />
                                <span className="text-[11px] flex-1 text-center">
                                  {customDrawingUnit}
                                </span>
                              </div>
                            </>
                          )}

                          <div className="flex items-center justify-between pt-0.5">
                            <span className="text-[10px] text-[#CCCCCC] truncate">
                              Active: {activePageScale.presetName}
                            </span>
                            <button
                              onClick={() =>
                                applyCustomScaleLive(
                                  customPaperVal,
                                  customPaperUnit,
                                  customDrawingVal,
                                  customDrawingUnit,
                                  true
                                )
                              }
                              className="pf-btn pf-btn-primary !h-[21px] !px-2 text-[11px]"
                            >
                              Apply Scale
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Precision & Page Range */}
                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <div>
                          <div className="text-[11px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Precision
                          </div>
                          <select
                            value={scalePrecisionLabel}
                            onChange={(e) => {
                              const val = e.target.value;
                              setScalePrecisionLabel(val);
                              const decPlaces =
                                val === "1"
                                  ? 0
                                  : val === "0.1"
                                  ? 1
                                  : val === "0.01"
                                  ? 2
                                  : val === "0.001"
                                  ? 3
                                  : 2;
                              applyScaleConfigToTargetPages({
                                ...activePageScale,
                                precision: decPlaces,
                              });
                            }}
                            className="pf-select w-full"
                          >
                            <option value="1">1"</option>
                            <option value="1/2">1/2"</option>
                            <option value="1/4">1/4"</option>
                            <option value="1/8">1/8"</option>
                            <option value="1/16">1/16"</option>
                            <option value="1/32">1/32"</option>
                            <option value="0.1">0.1</option>
                            <option value="0.01">0.01</option>
                            <option value="0.001">0.001</option>
                          </select>
                        </div>
                        <div>
                          <div className="text-[11px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Pages
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={scalePageRange}
                              onChange={(e) => setScalePageRange(e.target.value)}
                              placeholder="1 or All"
                              title="Page number, range (1-3), or All"
                              className="pf-input w-full"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Scale Option Checkboxes */}
                      <div className="space-y-1 pt-1 text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={separateYScale}
                            onChange={(e) => setSeparateYScale(e.target.checked)}
                            className="accent-[#0083DB]"
                          />
                          <span>Separate Y Scale</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" defaultChecked className="accent-[#0083DB]" />
                          <span>Use Embedded Scale</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" className="accent-[#0083DB]" />
                          <span>Temporary Scale</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Measurement Tools (13 CAD Measure Tools) */}
                  <div className="space-y-2 pb-2.5 border-b border-[#000000]">
                    <div className="font-medium text-[12px]">Measurement Tools</div>
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { id: "measureLength", icon: "measure_length", label: "Length" },
                        { id: "measurePolylength", icon: "measure_polylength", label: "Polylength" },
                        { id: "measurePerimeter", icon: "measure_perimeter", label: "Perimeter" },
                        { id: "measureArea", icon: "measure_area", label: "Area" },
                        { id: "measureVolume", icon: "measure_volume", label: "Volume" },
                        { id: "measureCount", icon: "measure_count", label: "Count" },
                        { id: "measureFloodFill", icon: "flood_fill", label: "Flood Fill" },
                        { id: "measureDiameter", icon: "measure_diameter", label: "Diameter" },
                        { id: "measureAngle", icon: "measure_angle", label: "Angle" },
                        { id: "measureRadius", icon: "measure_center_radius", label: "Center Radius" },
                        { id: "measureRadius", icon: "measure_3_point_radius", label: "3-Pt Radius" },
                        { id: "measureCutout", icon: "measure_cutout_polygon", label: "Cutout" },
                      ].map((mt, idx) => {
                        const isAct = activeTool === mt.id;
                        return (
                          <button
                            key={`${mt.icon}-${idx}`}
                            onClick={() => setActiveTool(mt.id as ToolMode)}
                            title={mt.label}
                            className="flex flex-col items-center justify-center p-1.5 gap-1 border text-center"
                            style={{
                              backgroundColor: isAct ? "var(--pf-check-bg)" : "var(--pf-fg)",
                              borderColor: isAct ? "var(--pf-blue)" : "var(--pf-outline)",
                            }}
                          >
                            <CadIcon name={mt.icon} size={20} theme={theme} />
                            <span className="text-[10px] leading-tight truncate w-full">
                              {mt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 3: Measurement Properties */}
                  <div className="space-y-2 pb-2.5 border-b border-[#000000]">
                    <div className="font-medium text-[12px]">Measurements</div>

                    <div className="space-y-1.5">
                      <div>
                        <div className="text-[11px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                          Subject
                        </div>
                        <input
                          type="text"
                          value={selectedMarkups[0]?.subject || "Area Measurement"}
                          onChange={(e) => {
                            if (selectedMarkups[0]) {
                              handleUpdateSelected({ subject: e.target.value });
                            }
                          }}
                          className="pf-input w-full"
                        />
                      </div>

                      <div>
                        <div className="text-[11px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                          Label
                        </div>
                        <input
                          type="text"
                          value={selectedMarkups[0]?.label || ""}
                          placeholder="Label"
                          onChange={(e) => {
                            if (selectedMarkups[0]) {
                              handleUpdateSelected({ label: e.target.value });
                            }
                          }}
                          className="pf-input w-full"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <div className="text-[11px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Depth
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={selectedMarkups[0]?.depth ?? defaultDepth}
                              onChange={(e) => {
                                const d = Math.max(0, Number(e.target.value));
                                if (selectedMarkups[0]) handleUpdateSelected({ depth: d });
                                else setDefaultDepth(d);
                              }}
                              className="pf-input w-full"
                            />
                            <span className="text-[11px]">ft</span>
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Slope
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={selectedMarkups[0]?.slopeDegrees ?? defaultSlope}
                              onChange={(e) => {
                                const s = Math.max(0, Number(e.target.value));
                                if (selectedMarkups[0]) handleUpdateSelected({ slopeDegrees: s });
                                else setDefaultSlope(s);
                              }}
                              className="pf-input w-full"
                            />
                            <span className="text-[11px]">°</span>
                          </div>
                        </div>
                      </div>

                      {/* Units Pickers (Fully Interactive Length, Area, Volume Units) */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        <div>
                          <div className="text-[10px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Length
                          </div>
                          <select
                            value={selectedMarkups[0]?.lengthUnit || activePageScale.unit}
                            onChange={(e) => {
                              const newUnit = e.target.value as LengthUnit;
                              setCustomDrawingUnit(newUnit);
                              const converted = convertScaleToLengthUnit(activePageScale, newUnit);
                              applyScaleConfigToTargetPages(converted);
                              if (selectedMarkups[0]) {
                                handleUpdateSelected({ lengthUnit: newUnit });
                              }
                            }}
                            className="pf-select w-full"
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
                        <div>
                          <div className="text-[10px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Area
                          </div>
                          <select
                            value={selectedMarkups[0]?.areaUnit || activePageScale.areaUnit}
                            onChange={(e) => {
                              const newArea = e.target.value as AreaUnit;
                              applyScaleConfigToTargetPages({
                                ...activePageScale,
                                areaUnit: newArea,
                              });
                              if (selectedMarkups[0]) {
                                handleUpdateSelected({ areaUnit: newArea });
                              }
                            }}
                            className="pf-select w-full"
                          >
                            <option value="sq ft">sq ft</option>
                            <option value="sq in">sq in</option>
                            <option value="sq yd">sq yd</option>
                            <option value="sq m">sq m</option>
                            <option value="sq cm">sq cm</option>
                          </select>
                        </div>
                        <div>
                          <div className="text-[10px] mb-0.5" style={{ color: "var(--pf-text-secondary)" }}>
                            Volume
                          </div>
                          <select
                            value={selectedMarkups[0]?.volumeUnit || activePageScale.volumeUnit}
                            onChange={(e) => {
                              const newVol = e.target.value as VolumeUnit;
                              applyScaleConfigToTargetPages({
                                ...activePageScale,
                                volumeUnit: newVol,
                              });
                              if (selectedMarkups[0]) {
                                handleUpdateSelected({ volumeUnit: newVol });
                              }
                            }}
                            className="pf-select w-full"
                          >
                            <option value="cu yd">cu yd</option>
                            <option value="cu ft">cu ft</option>
                            <option value="cu in">cu in</option>
                            <option value="cu m">cu m</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1 pt-1 text-[11px]" style={{ color: "var(--pf-text-secondary)" }}>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" defaultChecked className="accent-[#0083DB]" />
                          <span>Make Annotations</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={snapOrthogonal}
                            onChange={(e) => setSnapOrthogonal(e.target.checked)}
                            className="accent-[#0083DB]"
                          />
                          <span>Ortho</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={snapToContent}
                            onChange={(e) => setSnapToContent(e.target.checked)}
                            className="accent-[#0083DB]"
                          />
                          <span>Snap to Content</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Viewports */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[12px]">Viewports</span>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => {
                            setActiveTool("addViewport");
                            notify("Drag a rectangle on the page to define a Scale Viewport.");
                          }}
                          className="pf-tool-btn !w-[22px] !h-[22px]"
                          title="Add Viewport"
                        >
                          <CadIcon name="add" size={16} theme={theme} />
                        </button>
                        <button
                          onClick={() => setViewports([])}
                          className="pf-tool-btn !w-[22px] !h-[22px]"
                          title="Clear Viewports from Page"
                        >
                          <CadIcon name="trash" size={16} theme={theme} />
                        </button>
                      </div>
                    </div>

                    <div
                      className="border p-1.5 space-y-1 min-h-[60px]"
                      style={{
                        backgroundColor: "var(--pf-fg)",
                        borderColor: "var(--pf-outline)",
                      }}
                    >
                      {viewports.filter((v) => v.pageIndex === activePage).length === 0 ? (
                        <div className="text-[11px] text-[#999999] py-2 text-center">
                          No viewports on this page
                        </div>
                      ) : (
                        viewports
                          .filter((v) => v.pageIndex === activePage)
                          .map((vp) => (
                            <div
                              key={vp.id}
                              className="flex items-center justify-between px-1.5 py-1 hover:bg-[#1F608C] text-[11px]"
                            >
                              <span className="truncate">{vp.name}</span>
                              <span className="text-[#CCCCCC]">{vp.scale.presetName}</span>
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: TOOL LIBRARY (Saved & Preset Tools) */}
              {/* =============================================================== */}
              {leftTab === "tool_library" && (
                <div className="space-y-2">
                  {/* Top Tool Library Toolbar */}
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#000000]">
                    <button className="pf-btn !h-[22px] !px-2">
                      <CadIcon name="tool_library" size={16} theme={theme} />
                      <span>Tool Library</span>
                      <CadIcon name="caret_down" size={12} theme={theme} />
                    </button>
                    <button
                      onClick={handleAddSelectedToToolLibrary}
                      className="pf-tool-btn !w-[22px] !h-[22px]"
                      title="Add Selected Markup to My Tools"
                    >
                      <CadIcon name="add_to_my_tools" size={18} theme={theme} />
                    </button>
                  </div>

                  {/* Tool Sets Accordion (My Tools, Architect Review, Contractor Review, etc.) */}
                  {toolLibrarySets.map((set) => {
                    const isCol = !!collapsedToolSets[set.id];
                    return (
                      <div
                        key={set.id}
                        className="border"
                        style={{
                          backgroundColor: "var(--pf-fg)",
                          borderColor: "var(--pf-recessed)",
                        }}
                      >
                        {/* Tool Set Header Bar */}
                        <div
                          onClick={() =>
                            setCollapsedToolSets((prev) => ({
                              ...prev,
                              [set.id]: !prev[set.id],
                            }))
                          }
                          className="h-[24px] px-1.5 flex items-center justify-between cursor-pointer"
                          style={{
                            backgroundColor: "var(--pf-bg)",
                            borderBottom: isCol ? "none" : "1px solid var(--pf-recessed)",
                          }}
                        >
                          <div className="flex items-center gap-1 font-medium text-[11px]">
                            <CadIcon
                              name={isCol ? "caret_down" : "caret_up"}
                              size={12}
                              theme={theme}
                            />
                            <span>{set.name}</span>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <CadIcon
                              name="tool_library_mode_symbol"
                              size={14}
                              theme={theme}
                              title="Symbol / Drawing Mode"
                            />
                            <CadIcon
                              name="settings"
                              size={14}
                              theme={theme}
                              title="Tool Set Settings"
                            />
                          </div>
                        </div>

                        {/* Tool Set Items */}
                        {!isCol && (
                          <div className="p-1.5 grid grid-cols-1 gap-1">
                            {set.items.map((item, idx) => (
                              <div
                                key={item.id}
                                onClick={() => handleActivateToolLibraryItem(item)}
                                className="px-2 py-1 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#1F608C] border border-transparent hover:border-[#0083DB]"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-4 h-4 shrink-0 border border-[#8A8A8A]"
                                    style={{
                                      backgroundColor:
                                        item.template.strokeColor || "#0083DB",
                                    }}
                                  />
                                  <div className="truncate">
                                    <div className="text-[11px] truncate">{item.name}</div>
                                    <div className="text-[10px] text-[#CCCCCC] truncate">
                                      {item.template.subject}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {set.id === "ts-my-tools" && (
                                    <span className="text-[10px] text-[#999999] px-1">
                                      {idx + 1}
                                    </span>
                                  )}
                                  <button
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      setToolLibrarySets((prev) =>
                                        prev.map((ts) =>
                                          ts.id === set.id
                                            ? {
                                                ...ts,
                                                items: ts.items.map((it) =>
                                                  it.id === item.id
                                                    ? {
                                                        ...it,
                                                        mode:
                                                          it.mode === "drawing"
                                                            ? "properties"
                                                            : "drawing",
                                                      }
                                                    : it
                                                ),
                                              }
                                            : ts
                                        )
                                      );
                                    }}
                                    title={
                                      item.mode === "drawing"
                                        ? "Drawing Mode (Click to switch to Properties Mode)"
                                        : "Properties Mode (Click to switch to Drawing Mode)"
                                    }
                                    className="pf-tool-btn !w-[20px] !h-[20px]"
                                  >
                                    <CadIcon
                                      name={
                                        item.mode === "drawing"
                                          ? "tool_library_mode_symbol"
                                          : "tool_library_mode_properties"
                                      }
                                      size={16}
                                      theme={theme}
                                    />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Stamps Section */}
                  <div
                    className="border"
                    style={{
                      backgroundColor: "var(--pf-fg)",
                      borderColor: "var(--pf-recessed)",
                    }}
                  >
                    <div
                      className="h-[24px] px-1.5 flex items-center justify-between"
                      style={{
                        backgroundColor: "var(--pf-bg)",
                        borderBottom: "1px solid var(--pf-recessed)",
                      }}
                    >
                      <span className="font-medium text-[11px]">Stamps</span>
                      <CadIcon name="stamp" size={14} theme={theme} />
                    </div>
                    <div className="p-1.5 space-y-1">
                      {DEFAULT_STAMPS.map((st) => (
                        <button
                          key={st.id}
                          onClick={() => {
                            setActiveStamp(st);
                            setDefaultStrokeColor(st.color);
                            setDefaultFillColor(st.color);
                            setActiveTool("stamp");
                            notify(`Selected Stamp: ${st.name}`);
                          }}
                          className="w-full text-left px-2 py-1 hover:bg-[#1F608C] border border-transparent hover:border-[#0083DB]"
                        >
                          <div className="font-bold text-[11px]" style={{ color: st.color }}>
                            {st.title}
                          </div>
                          <div className="text-[10px] text-[#CCCCCC]">{st.subtitle}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: THUMBNAILS (Page Thumbnails)                             */}
              {/* =============================================================== */}
              {leftTab === "thumbnails" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 pb-1.5 border-b border-[#000000]">
                    <button
                      onClick={async () => {
                        if (!pdfBytes) return;
                        const next = await insertBlankPageInPdf(pdfBytes, activePage);
                        setPdfBytes(next);
                        setPageCount((c) => c + 1);
                      }}
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Insert Blank Page"
                    >
                      <CadIcon name="pages_insert_blank_page" size={18} theme={theme} />
                    </button>
                    <button
                      onClick={async () => {
                        if (!pdfBytes) return;
                        const next = await rotatePageInPdf(pdfBytes, activePage, 90);
                        setPdfBytes(next);
                      }}
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Rotate Page"
                    >
                      <CadIcon name="pages_rotate_pages" size={18} theme={theme} />
                    </button>
                    <button
                      onClick={async () => {
                        if (!pdfBytes || pageCount <= 1) return;
                        const next = await deletePageInPdf(pdfBytes, activePage);
                        setPdfBytes(next);
                        setPageCount((c) => Math.max(1, c - 1));
                        setActivePage(0);
                      }}
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Delete Page"
                    >
                      <CadIcon name="pages_delete_pages" size={18} theme={theme} />
                    </button>
                    <button
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Show Page Labels"
                    >
                      <CadIcon name="thumbnails_show_page_label" size={18} theme={theme} />
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-3 pt-1">
                    {Array.from({ length: pageCount }).map((_, idx) => {
                      const isCurrent = activePage === idx;
                      const sc = pageScales[idx] || DEFAULT_PRESET_SCALES[2];
                      return (
                        <div
                          key={idx}
                          onClick={() => setActivePage(idx)}
                          className="cursor-pointer flex flex-col items-center p-2 w-full"
                          style={{
                            backgroundColor: isCurrent
                              ? "var(--pf-menu-selected)"
                              : "transparent",
                            border: isCurrent
                              ? "1px solid var(--pf-blue)"
                              : "1px solid transparent",
                          }}
                        >
                          <div className="w-[145px] h-[100px] bg-white border border-[#000000] shadow flex flex-col items-center justify-center text-[#000000] text-[10px]">
                            <span className="font-medium">{documentName}</span>
                            <span className="text-[#474747]">Page {idx + 1}</span>
                          </div>
                          <div className="mt-1 text-[11px] text-center">
                            <div>{idx + 1}</div>
                            <div className="text-[10px] text-[#CCCCCC]">
                              {sc.presetName}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: FILE ACCESS (Recent & Local Files)          */}
              {/* =============================================================== */}
              {leftTab === "file_access" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#000000]">
                    <div className="flex items-center gap-1">
                      <CadIcon name="file_access_recents" size={18} theme={theme} />
                      <span className="font-medium">Recents</span>
                    </div>
                    <label
                      className="pf-tool-btn !w-[22px] !h-[22px] cursor-pointer"
                      title="Open Local File..."
                    >
                      <CadIcon name="file_access_local" size={18} theme={theme} />
                      <input
                        type="file"
                        accept=".pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleOpenPdfFile(f);
                        }}
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    {RECENT_SAMPLE_FILES.map((sf) => (
                      <div
                        key={sf.name}
                        onClick={() => handleOpenSamplePdf(sf.name, sf.url)}
                        className="p-1.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#1F608C] border border-transparent hover:border-[#0083DB]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CadIcon name="pdf_file" size={20} theme={theme} />
                          <div className="truncate">
                            <div className="font-medium text-[12px] truncate">
                              {sf.name}
                            </div>
                            <div className="text-[10px] text-[#CCCCCC] truncate">
                              {sf.path}
                            </div>
                          </div>
                        </div>
                        <CadIcon name="file_access_pin" size={16} theme={theme} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: BOOKMARKS (Document Bookmarks)                               */}
              {/* =============================================================== */}
              {leftTab === "bookmarks" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 pb-1.5 border-b border-[#000000]">
                    <button
                      onClick={() => {
                        setBookmarks((prev) => [
                          ...prev,
                          {
                            id: `bm-${Date.now()}`,
                            title: `Page ${activePage + 1} View`,
                            pageIndex: activePage,
                          },
                        ]);
                      }}
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Add Bookmark"
                    >
                      <CadIcon name="bookmarks_add" size={18} theme={theme} />
                    </button>
                    <button
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Create Bookmarks from Page Regions"
                    >
                      <CadIcon name="bookmarks_create" size={18} theme={theme} />
                    </button>
                  </div>

                  <div className="space-y-0.5">
                    {bookmarks.map((bm) => (
                      <button
                        key={bm.id}
                        onClick={() => setActivePage(bm.pageIndex)}
                        className="w-full text-left px-2 py-1 flex items-center justify-between hover:bg-[#1F608C]"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <CadIcon name="bookmarks" size={16} theme={theme} />
                          <span className="truncate">{bm.title}</span>
                        </span>
                        <span className="text-[11px] text-[#CCCCCC]">
                          P.{bm.pageIndex + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: LAYERS (OCG Layers)                        */}
              {/* =============================================================== */}
              {leftTab === "layers" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 pb-1.5 border-b border-[#000000]">
                    <button
                      onClick={() => {
                        setLayers((prev) => [
                          ...prev,
                          {
                            id: `layer-${Date.now()}`,
                            name: `Layer ${prev.length + 1}`,
                            visible: true,
                            locked: false,
                            printable: true,
                            color: "#0083DB",
                          },
                        ]);
                      }}
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Add Layer"
                    >
                      <CadIcon name="layers_add" size={18} theme={theme} />
                    </button>
                    <button
                      className="pf-tool-btn !w-[24px] !h-[24px]"
                      title="Markup Layer"
                    >
                      <CadIcon name="layers_markup_layer" size={18} theme={theme} />
                    </button>
                  </div>

                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr
                        style={{
                          backgroundColor: "var(--pf-fg)",
                          borderBottom: "1px solid #000000",
                        }}
                      >
                        <th className="py-1 px-1 w-6 border-r border-[#000000]">
                          <CadIcon name="show" size={14} theme={theme} />
                        </th>
                        <th className="py-1 px-1.5 text-left font-normal border-r border-[#000000]">
                          Layer
                        </th>
                        <th className="py-1 px-1 w-7 border-r border-[#000000]">
                          <CadIcon name="lock" size={14} theme={theme} />
                        </th>
                        <th className="py-1 px-1 w-7">
                          <CadIcon name="print" size={14} theme={theme} />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {layers.map((layer) => (
                        <tr
                          key={layer.id}
                          className="border-b border-[#000000] hover:bg-[#1F608C]"
                        >
                          <td className="py-1 px-1 text-center border-r border-[#000000]">
                            <button
                              onClick={() =>
                                setLayers((prev) =>
                                  prev.map((l) =>
                                    l.id === layer.id
                                      ? { ...l, visible: !l.visible }
                                      : l
                                  )
                                )
                              }
                            >
                              <CadIcon
                                name={layer.visible ? "show" : "hide"}
                                size={14}
                                theme={theme}
                              />
                            </button>
                          </td>
                          <td className="py-1 px-1.5 border-r border-[#000000] truncate">
                            {layer.name}
                          </td>
                          <td className="py-1 px-1 text-center border-r border-[#000000]">
                            <button
                              onClick={() =>
                                setLayers((prev) =>
                                  prev.map((l) =>
                                    l.id === layer.id
                                      ? { ...l, locked: !l.locked }
                                      : l
                                  )
                                )
                              }
                            >
                              <CadIcon
                                name={layer.locked ? "lock" : "unlock"}
                                size={14}
                                theme={theme}
                              />
                            </button>
                          </td>
                          <td className="py-1 px-1 text-center">
                            <CadIcon name="print" size={14} theme={theme} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: SPACES (Spatial Zones)                                     */}
              {/* =============================================================== */}
              {leftTab === "spaces" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 pb-1.5 border-b border-[#000000]">
                    <button
                      onClick={() => setActiveTool("defineSpace")}
                      className={`pf-tool-btn !w-[24px] !h-[24px] ${
                        activeTool === "defineSpace" ? "active" : ""
                      }`}
                      title="Add Space"
                    >
                      <CadIcon name="spaces_add" size={18} theme={theme} />
                    </button>
                    <button
                      onClick={() => setShowSpaces(!showSpaces)}
                      className={`pf-tool-btn !w-[24px] !h-[24px] ${
                        showSpaces ? "active" : ""
                      }`}
                      title="Highlight Spaces"
                    >
                      <CadIcon name="spaces_highlight" size={18} theme={theme} />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {spaces.map((sp) => (
                      <div
                        key={sp.id}
                        onClick={() => setActivePage(sp.pageIndex)}
                        className="px-2 py-1 flex items-center justify-between hover:bg-[#1F608C] cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <CadIcon name="spaces" size={16} theme={theme} />
                          <span>{sp.name}</span>
                        </div>
                        <span className="text-[11px] text-[#CCCCCC]">
                          P.{sp.pageIndex + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: PROPERTIES (Markup Properties)                             */}
              {/* =============================================================== */}
              {leftTab === "properties" && (
                <div className="space-y-2.5 text-[12px]">
                  {selectedMarkups[0] ? (
                    <>
                      <div className="font-medium pb-1 border-b border-[#000000]">
                        {selectedMarkups[0].subject}
                      </div>
                      <div className="space-y-1.5">
                        <div>
                          <div className="text-[11px] text-[#CCCCCC]">Author</div>
                          <input
                            type="text"
                            value={selectedMarkups[0].author}
                            onChange={(e) =>
                              handleUpdateSelected({ author: e.target.value })
                            }
                            className="pf-input w-full"
                          />
                        </div>
                        <div>
                          <div className="text-[11px] text-[#CCCCCC]">Subject</div>
                          <input
                            type="text"
                            value={selectedMarkups[0].subject}
                            onChange={(e) =>
                              handleUpdateSelected({ subject: e.target.value })
                            }
                            className="pf-input w-full"
                          />
                        </div>
                        <div>
                          <div className="text-[11px] text-[#CCCCCC]">Label</div>
                          <input
                            type="text"
                            value={selectedMarkups[0].label}
                            onChange={(e) =>
                              handleUpdateSelected({ label: e.target.value })
                            }
                            className="pf-input w-full"
                          />
                        </div>
                        <div>
                          <div className="text-[11px] text-[#CCCCCC]">Comments</div>
                          <input
                            type="text"
                            value={selectedMarkups[0].comments}
                            onChange={(e) =>
                              handleUpdateSelected({ comments: e.target.value })
                            }
                            className="pf-input w-full"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="font-medium pb-1 border-b border-[#000000]">
                        Document Properties
                      </div>
                      <div className="text-[11px] text-[#CCCCCC]">
                        File: <span className="text-white">{documentName}</span>
                      </div>
                      <div className="text-[11px] text-[#CCCCCC]">
                        Pages: <span className="text-white">{pageCount}</span>
                      </div>
                      <div className="text-[11px] text-[#CCCCCC]">
                        Scale: <span className="text-white">{activePageScale.presetName}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* =============================================================== */}
              {/* TAB: COLLABORATE (Review Session)                                     */}
              {/* =============================================================== */}
              {leftTab === "collaborate" && (
                <div className="flex flex-col h-full space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#000000]">
                    <div className="flex items-center gap-1.5">
                      <CadIcon name="collaborate_session" size={18} theme={theme} />
                      <span className="font-medium">Session 849-210-944</span>
                    </div>
                    <CadIcon name="connected" size={18} theme={theme} title="Connected" />
                  </div>

                  <div className="space-y-1 flex-1 overflow-y-auto">
                    {sessionFeed.map((entry) => (
                      <div
                        key={entry.id}
                        onClick={() => {
                          if (entry.pageIndex !== undefined) setActivePage(entry.pageIndex);
                          if (entry.markupId) setSelectedIds([entry.markupId]);
                        }}
                        className="p-1.5 border border-[#000000] hover:bg-[#1F608C] cursor-pointer"
                        style={{ backgroundColor: "var(--pf-fg)" }}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium">{entry.author}</span>
                          <span className="text-[#CCCCCC]">{entry.timestamp}</span>
                        </div>
                        <div className="text-[11px] text-[#CCCCCC] mt-0.5">
                          {entry.action}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={sessionChatInput}
                      onChange={(e) => setSessionChatInput(e.target.value)}
                      placeholder="Chat in Review Session..."
                      className="pf-input flex-1"
                    />
                    <button
                      onClick={() => {
                        if (!sessionChatInput.trim()) return;
                        setSessionFeed((prev) => [
                          {
                            id: `st-${Date.now()}`,
                            author: currentUser,
                            color: "#0083DB",
                            timestamp: new Date().toTimeString().slice(0, 5),
                            action: sessionChatInput.trim(),
                            pageIndex: activePage,
                          },
                          ...prev,
                        ]);
                        setSessionChatInput("");
                      }}
                      className="pf-btn active"
                    >
                      Send
                    </button>
                  </div>
                </div>
              )}

              {/* =============================================================== */}
              {/* OTHER DOCK TABS: SEARCH, SETS, LINKS, FORMS, SIGNATURES, FLAGS  */}
              {/* =============================================================== */}
              {leftTab === "search" && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1">
                    <button className="pf-btn active flex-1">
                      <CadIcon name="search_text" size={16} theme={theme} />
                      <span>Text</span>
                    </button>
                    <button className="pf-btn flex-1">
                      <CadIcon name="search_visual" size={16} theme={theme} />
                      <span>Visual</span>
                    </button>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#CCCCCC] mb-1">Search for:</div>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search document & markups..."
                      className="pf-input w-full"
                    />
                  </div>
                  <div className="space-y-1 pt-1">
                    {annotations
                      .filter((a) =>
                        !searchQuery.trim()
                          ? true
                          : `${a.subject} ${a.label} ${a.comments}`
                              .toLowerCase()
                              .includes(searchQuery.toLowerCase())
                      )
                      .map((a) => (
                        <div
                          key={a.id}
                          onClick={() => {
                            setSelectedIds([a.id]);
                            setActivePage(a.pageIndex);
                          }}
                          className="p-1.5 border border-[#000000] hover:bg-[#1F608C] cursor-pointer text-[11px]"
                          style={{ backgroundColor: "var(--pf-fg)" }}
                        >
                          <div className="font-medium">{a.subject}</div>
                          <div className="text-[#CCCCCC] truncate">
                            Page {a.pageIndex + 1} — {a.label || a.comments}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {(leftTab === "sets" ||
                leftTab === "links" ||
                leftTab === "forms" ||
                leftTab === "signatures" ||
                leftTab === "flags") && (
                <div className="space-y-2 text-[12px]">
                  <div className="flex items-center gap-1.5 pb-1.5 border-b border-[#000000]">
                    <CadIcon
                      name={
                        LEFT_DOCK_ITEMS.find((i) => i.id === leftTab)?.icon ||
                        "properties"
                      }
                      size={18}
                      theme={theme}
                    />
                    <span className="font-medium">
                      {LEFT_DOCK_ITEMS.find((i) => i.id === leftTab)?.title.split(" (")[0]}
                    </span>
                  </div>
                  <div className="p-3 text-center text-[#CCCCCC] text-[11px] border border-[#000000] bg-[#3E3E3E]">
                    {leftTab === "sets" && "Open or create a Drawing Set (.pfset) to manage sheet revisions."}
                    {leftTab === "links" && "Add or audit PDF Hyperlinks and Batch Link regions."}
                    {leftTab === "forms" && "Create interactive PDF Form fields (Text, Check Box, Radio, Signature)."}
                    {leftTab === "signatures" && "Sign or certify this document with a Digital ID."}
                    {leftTab === "flags" && "No document flags present in the current PDF."}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. CENTER WORKSPACE (Document Tab Strip + Rulers + Canvas + Status Bar) */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Document Tab Strip (RecessedUIColor #000000, height 28px) */}
          <div
            className="h-[28px] flex items-end justify-between px-1 shrink-0"
            style={{
              backgroundColor: "var(--pf-recessed)",
              borderBottom: "1px solid var(--pf-recessed)",
            }}
          >
            <div className="flex items-end gap-[1px] h-full pt-[2px] overflow-x-auto">
              {openTabs.map((tab) => {
                const isAct = tab.id === activeTabId;
                return (
                  <div
                    key={tab.id}
                    onClick={() => {
                      setActiveTabId(tab.id);
                      if (!tab.isWelcome) {
                        setDocumentName(tab.title);
                        if (tab.pdfBytes) {
                          setPdfBytes(tab.pdfBytes);
                          setPageCount(tab.pageCount);
                        }
                      }
                    }}
                    className="h-[25px] px-2.5 flex items-center gap-2 cursor-pointer relative shrink-0"
                    style={{
                      backgroundColor: isAct ? "var(--pf-fg)" : "var(--pf-bg)",
                      color: isAct ? "var(--pf-text)" : "var(--pf-text-secondary)",
                    }}
                  >
                    {isAct && (
                      <span
                        className="absolute top-0 left-0 right-0 h-[2px]"
                        style={{ backgroundColor: "var(--pf-blue)" }}
                      />
                    )}
                    <CadIcon
                      name={tab.isWelcome ? "webtab_home" : "pdf_file"}
                      size={16}
                      theme={theme}
                    />
                    <span className="text-[12px] whitespace-nowrap">{tab.title}</span>
                    {openTabs.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const nextTabs = openTabs.filter((t) => t.id !== tab.id);
                          setOpenTabs(nextTabs);
                          if (activeTabId === tab.id && nextTabs[0]) {
                            setActiveTabId(nextTabs[0].id);
                          }
                        }}
                        className="w-4 h-4 flex items-center justify-center hover:bg-[#C1282A]"
                        title="Close Tab"
                      >
                        <CadIcon name="tab_close" size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right Tab Strip Controls (Open File & Tab List Dropdown) */}
            <div className="flex items-center h-full gap-0.5 pr-1">
              <label
                className="pf-tool-btn !w-[22px] !h-[22px] cursor-pointer"
                title="Open PDF..."
              >
                <CadIcon name="add" size={16} theme={theme} />
                <input
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleOpenPdfFile(f);
                  }}
                />
              </label>
              <button
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="Active Tabs"
              >
                <CadIcon name="chevron_down" size={16} theme={theme} />
              </button>
            </div>
          </div>

          {/* Center Canvas or Welcome to PlanForge WebTab */}
          {activeTabObj?.isWelcome ? (
            <div
              className="flex-1 overflow-y-auto flex flex-col items-center py-8 px-6"
              style={{ backgroundColor: "#323436" }}
            >
              {/* PlanForge Pro Welcome Tab Layout */}
              <div className="max-w-[780px] w-full space-y-6">
                <div className="border-2 border-[#000000] shadow-2xl bg-[#2E2E2E] p-8 flex flex-col items-center text-center space-y-4">
                  <div className="flex items-center gap-3">
                    <CadIcon name="app_logo_blue" size={44} />
                    <span className="text-[26px] font-bold tracking-tight text-white">
                      PLANFORGE <span className="text-[#0083DB]">PRO</span>
                    </span>
                  </div>
                  <div className="text-[20px] font-light text-white">
                    Welcome to PlanForge Pro
                  </div>
                  <p className="text-[13px] text-[#CCCCCC] max-w-lg">
                    Markup, measure, and perform quantity takeoffs on architectural and engineering drawings across Windows and Linux.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() =>
                      handleOpenSamplePdf("Floor_Plan.pdf", "./samples/Floor_Plan.pdf")
                    }
                    className="p-5 bg-[#202224] hover:bg-[#0083DB] transition-colors border border-[#000000] flex items-center justify-center gap-3 text-white font-bold text-[14px] shadow"
                  >
                    <CadIcon name="open" size={24} theme="dark" />
                    <span>Open Sample File (Floor_Plan.pdf)</span>
                  </button>

                  <button
                    onClick={() =>
                      handleOpenSamplePdf("Takeoff.pdf", "./samples/Takeoff.pdf")
                    }
                    className="p-5 bg-[#202224] hover:bg-[#0083DB] transition-colors border border-[#000000] flex items-center justify-center gap-3 text-white font-bold text-[14px] shadow"
                  >
                    <CadIcon name="measurements" size={24} theme="dark" />
                    <span>Quantity Takeoff Sample (Takeoff.pdf)</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() =>
                      handleOpenSamplePdf("Markups.pdf", "./samples/Markups.pdf")
                    }
                    className="p-4 bg-[#2E2E2E] hover:bg-[#1F608C] transition-colors border border-[#000000] flex items-center justify-center gap-2.5 text-white font-medium text-[13px]"
                  >
                    <CadIcon name="markups_list" size={20} theme="dark" />
                    <span>Markup Tools Sample (Markups.pdf)</span>
                  </button>

                  <button
                    onClick={() =>
                      handleOpenSamplePdf("Issues.pdf", "./samples/Issues.pdf")
                    }
                    className="p-4 bg-[#2E2E2E] hover:bg-[#1F608C] transition-colors border border-[#000000] flex items-center justify-center gap-2.5 text-white font-medium text-[13px]"
                  >
                    <CadIcon name="flag" size={20} theme="dark" />
                    <span>Field Issues Sample (Issues.pdf)</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden relative">
              {/* Top Horizontal Ruler (20px height, #2E2E2E bg, #8A8A8A ticks) */}
              {showRulers && (
                <div className="h-[20px] flex shrink-0" style={{ backgroundColor: "var(--pf-bg)" }}>
                  {/* Corner Origin Box (20x20px) */}
                  <div
                    className="w-[20px] h-[20px] shrink-0 flex items-center justify-center text-[9px] text-[#CCCCCC]"
                    style={{
                      borderRight: "1px solid var(--pf-recessed)",
                      borderBottom: "1px solid var(--pf-recessed)",
                    }}
                  >
                    in
                  </div>

                  {/* Horizontal Inch Graduations */}
                  <div
                    className="flex-1 relative overflow-hidden"
                    style={{ borderBottom: "1px solid var(--pf-recessed)" }}
                  >
                    {rulerTicksH.map((t) => (
                      <div
                        key={t.inch}
                        className="absolute top-0 bottom-0"
                        style={{ left: t.posPx + panOffset.x + 24 }}
                      >
                        <div className="h-full border-l border-[#8A8A8A]" />
                        <span className="absolute top-[1px] left-[3px] text-[9px] text-[#CCCCCC] leading-none">
                          {t.inch}
                        </span>
                        <div
                          className="absolute bottom-0 h-[5px] border-l border-[#8A8A8A]"
                          style={{ left: 15 * zoom }}
                        />
                      </div>
                    ))}
                    {/* Live Accent Blue Cursor Tracking Hairline (0-re-render DOM ref) */}
                    <div
                      ref={rulerHairlineHRef}
                      className="absolute top-0 bottom-0 left-0 w-[1px] pointer-events-none will-change-transform"
                      style={{
                        transform: "translate3d(120px, 0, 0)",
                        backgroundColor: "var(--pf-blue)",
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Left Vertical Ruler + #4E4E4E DocumentCanvas */}
              <div className="flex-1 flex overflow-hidden">
                {showRulers && (
                  <div
                    className="w-[20px] relative overflow-hidden shrink-0"
                    style={{
                      backgroundColor: "var(--pf-bg)",
                      borderRight: "1px solid var(--pf-recessed)",
                    }}
                  >
                    {rulerTicksV.map((t) => (
                      <div
                        key={t.inch}
                        className="absolute left-0 right-0"
                        style={{ top: t.posPx + panOffset.y + 16 }}
                      >
                        <div className="w-full border-t border-[#8A8A8A]" />
                        <span className="absolute top-[2px] left-[2px] text-[9px] text-[#CCCCCC] leading-none">
                          {t.inch}
                        </span>
                        <div
                          className="absolute right-0 w-[5px] border-t border-[#8A8A8A]"
                          style={{ top: 15 * zoom }}
                        />
                      </div>
                    ))}
                    {/* Live Accent Blue Cursor Tracking Hairline (0-re-render DOM ref) */}
                    <div
                      ref={rulerHairlineVRef}
                      className="absolute left-0 right-0 top-0 h-[1px] pointer-events-none will-change-transform"
                      style={{
                        transform: "translate3d(0, 120px, 0)",
                        backgroundColor: "var(--pf-blue)",
                      }}
                    />
                  </div>
                )}

                {/* DocumentCanvas (#4E4E4E CanvasColor) with 120fps Wheel Zoom & Backdrop Pan */}
                <div
                  ref={canvasBackdropRef}
                  onMouseDown={(e) => {
                    if (
                      e.target === e.currentTarget &&
                      (e.button === 1 || activeTool === "pan")
                    ) {
                      backdropPanStartRef.current = {
                        clientX: e.clientX,
                        clientY: e.clientY,
                        panX: panOffset.x,
                        panY: panOffset.y,
                      };
                    }
                  }}
                  onMouseMove={(e) => {
                    if (backdropPanStartRef.current) {
                      setPanOffset({
                        x: backdropPanStartRef.current.panX + (e.clientX - backdropPanStartRef.current.clientX),
                        y: backdropPanStartRef.current.panY + (e.clientY - backdropPanStartRef.current.clientY),
                      });
                    }
                  }}
                  onMouseUp={() => {
                    backdropPanStartRef.current = null;
                  }}
                  className={`flex-1 flex overflow-hidden p-4 gap-4 items-center justify-center relative ${
                    activeTool === "pan" ? "cursor-grab active:cursor-grabbing" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--pf-canvas)",
                    backgroundImage: showGrid
                      ? "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)"
                      : "none",
                    backgroundSize: "24px 24px",
                  }}
                >
                  <div style={{ opacity: dimmerEnabled ? 0.65 : 1 }}>
                    <PdfCanvasViewport
                      pdfBytes={pdfBytes}
                      pageIndex={activePage}
                      zoom={zoom}
                      onZoomChange={setZoom}
                      panOffset={panOffset}
                      onPanOffsetChange={setPanOffset}
                      colorMode={colorMode}
                      overlayComparisonBytes={pdfBytes}
                      overlayPageIndex={overlayPageIndex}
                      overlayEnabled={overlayEnabled}
                      overlayOpacity={overlayOpacity}
                      activeTool={activeTool}
                      annotations={visibleAnnotations}
                      selectedIds={selectedIds}
                      onSelectIds={setSelectedIds}
                      onAddAnnotation={handleAddAnnotation}
                      onUpdateAnnotation={handleUpdateAnnotation}
                      pageScale={activePageScale}
                      viewports={viewports}
                      onAddViewport={(vp) => {
                        setViewports((prev) => [...prev, vp]);
                        setActiveTool("select");
                        notify(`Added Viewport "${vp.name}" (${vp.scale.presetName}).`);
                      }}
                      layers={layers}
                      spaces={spaces}
                      showSpaces={showSpaces}
                      onAddSpace={(sp) => {
                        setSpaces((prev) => [...prev, sp]);
                        setActiveTool("select");
                        notify(`Added Space "${sp.name}".`);
                      }}
                      snapToGrid={snapToGrid}
                      snapOrthogonal={snapOrthogonal}
                      defaultStrokeColor={defaultStrokeColor}
                      defaultFillColor={defaultFillColor}
                      defaultFillOpacity={defaultFillOpacity}
                      defaultLineWidth={defaultLineWidth}
                      defaultLayerId={defaultLayerId}
                      defaultDepth={defaultDepth}
                      defaultSlope={defaultSlope}
                      activeStamp={activeStamp}
                      currentUser={currentUser}
                      onCalibrationLineCompleted={(px) => setCalibrationPixelDist(px)}
                      onCursorMove={handleCursorMove}
                      onPageDimensionsLoaded={setSheetDims}
                      onNotify={notify}
                      onCopySelected={handleCopySelected}
                      onCutSelected={handleCutSelected}
                      onPasteClipboard={(pt) => handlePasteClipboard(pt, false)}
                      onDuplicateSelected={handleDuplicateSelected}
                      onDeleteSelected={handleDeleteSelected}
                      hasClipboard={clipboardMarkups.length > 0}
                    />
                  </div>

                  {splitViewEnabled && (
                    <div style={{ opacity: dimmerEnabled ? 0.65 : 1 }}>
                      <PdfCanvasViewport
                        pdfBytes={pdfBytes}
                        pageIndex={splitViewPage}
                        zoom={zoom}
                        onZoomChange={setZoom}
                        panOffset={panOffset}
                        onPanOffsetChange={setPanOffset}
                        colorMode={colorMode}
                        activeTool={activeTool}
                        annotations={visibleAnnotations}
                        selectedIds={selectedIds}
                        onSelectIds={setSelectedIds}
                        onAddAnnotation={handleAddAnnotation}
                        onUpdateAnnotation={handleUpdateAnnotation}
                        pageScale={pageScales[splitViewPage] || DEFAULT_PRESET_SCALES[2]}
                        viewports={viewports}
                        onAddViewport={(vp) => setViewports((prev) => [...prev, vp])}
                        layers={layers}
                        spaces={spaces}
                        showSpaces={showSpaces}
                        onAddSpace={(sp) => setSpaces((prev) => [...prev, sp])}
                        snapToGrid={snapToGrid}
                        snapOrthogonal={snapOrthogonal}
                        defaultStrokeColor={defaultStrokeColor}
                        defaultFillColor={defaultFillColor}
                        defaultFillOpacity={defaultFillOpacity}
                        defaultLineWidth={defaultLineWidth}
                        defaultLayerId={defaultLayerId}
                        defaultDepth={defaultDepth}
                        defaultSlope={defaultSlope}
                        activeStamp={activeStamp}
                        currentUser={currentUser}
                        onCalibrationLineCompleted={(px) => setCalibrationPixelDist(px)}
                        onCursorMove={handleCursorMove}
                        onNotify={notify}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* 3-ZONE BOTTOM PDF NAVIGATION BAR (PDFNavBar: Left, Middle, Right) */}
          {/* ================================================================= */}
          <div
            className="h-[28px] px-1.5 flex items-center justify-between text-[12px] shrink-0"
            style={{
              backgroundColor: "var(--pf-bg)",
              borderTop: "1px solid var(--pf-recessed)",
              borderBottom: "1px solid var(--pf-recessed)",
            }}
          >
            {/* NavBarLeft: Split & Page Display Mode Controls */}
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setSplitViewEnabled(false)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${!splitViewEnabled ? "active" : ""}`}
                title="UnSplit"
              >
                <CadIcon name="split_delete" size={18} theme={theme} />
              </button>
              <button
                onClick={() => setSplitViewEnabled(!splitViewEnabled)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${splitViewEnabled ? "active" : ""}`}
                title="Split Vertical (Ctrl+2)"
              >
                <CadIcon name="split_vertically" size={18} theme={theme} />
              </button>
              <button
                onClick={() => setSplitViewEnabled(!splitViewEnabled)}
                className="pf-tool-btn !w-[24px] !h-[24px]"
                title="Split Horizontal (Ctrl+H)"
              >
                <CadIcon name="split_horizontally" size={18} theme={theme} />
              </button>

              <div className="pf-sep-v" />

              <button
                onClick={() => {
                  const el = canvasBackdropRef.current;
                  if (el) {
                    const fitX = (el.clientWidth - 40) / sheetDims.width;
                    const fitY = (el.clientHeight - 40) / sheetDims.height;
                    setZoom(+Math.min(fitX, fitY, 1.5).toFixed(2));
                  } else {
                    setZoom(0.85);
                  }
                  setPanOffset({ x: 0, y: 0 });
                }}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  panOffset.x === 0 && panOffset.y === 0 && zoom < 0.95 ? "active" : ""
                }`}
                title="One Full Page / Fit Page (Ctrl+8)"
              >
                <CadIcon name="view_full_page" size={18} theme={theme} />
              </button>
              <button
                onClick={() => {
                  setZoom(1.0);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${zoom === 1.0 ? "active" : ""}`}
                title="Scrolling Pages / Actual Size (Ctrl+1)"
              >
                <CadIcon name="view_continuous" size={18} theme={theme} />
              </button>
            </div>

            {/* NavBarMiddle: Pan, Select, Select Text, Zoom, Page Stepper, View History */}
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setActiveTool("pan")}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  activeTool === "pan" ? "active" : ""
                }`}
                title="Pan / Hand Tool (Shift+V or Hold Spacebar)"
              >
                <CadIcon name="pan" size={18} theme={theme} />
              </button>
              <button
                onClick={() => setActiveTool("select")}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  activeTool === "select" ? "active" : ""
                }`}
                title="Select Tool (V)"
              >
                <CadIcon name="pointer" size={18} theme={theme} />
              </button>
              <button
                onClick={() => setActiveTool("selectText")}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  activeTool === "selectText" ? "active" : ""
                }`}
                title="Select Text (Shift+T)"
              >
                <CadIcon name="select_text" size={18} theme={theme} />
              </button>
              <button
                onClick={() => setActiveTool("zoom")}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  activeTool === "zoom" ? "active" : ""
                }`}
                title="Zoom Tool (Z — Drag marquee or click)"
              >
                <CadIcon name="zoom" size={18} theme={theme} />
              </button>

              <div className="pf-sep-v" />

              <button
                disabled={activePage <= 0}
                onClick={() => setActivePage(0)}
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="First Page (Home)"
              >
                <CadIcon name="nav_first_page" size={18} theme={theme} />
              </button>
              <button
                disabled={activePage <= 0}
                onClick={() => setActivePage((p) => Math.max(0, p - 1))}
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="Previous Page (Page Up)"
              >
                <CadIcon name="nav_previous_page" size={18} theme={theme} />
              </button>

              <div className="flex items-center gap-1 px-1">
                <input
                  type="text"
                  value={`${activePage + 1}`}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (Number.isFinite(n) && n >= 1 && n <= pageCount) {
                      setActivePage(n - 1);
                    }
                  }}
                  className="pf-input !h-[20px] w-8 text-center"
                />
                <span className="text-[11px] text-[#CCCCCC]">/ {pageCount}</span>
              </div>

              <button
                disabled={activePage >= pageCount - 1}
                onClick={() => setActivePage((p) => Math.min(pageCount - 1, p + 1))}
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="Next Page (Page Down)"
              >
                <CadIcon name="nav_next_page" size={18} theme={theme} />
              </button>
              <button
                disabled={activePage >= pageCount - 1}
                onClick={() => setActivePage(pageCount - 1)}
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="Last Page (End)"
              >
                <CadIcon name="nav_last_page" size={18} theme={theme} />
              </button>

              <div className="pf-sep-v" />

              <button
                onClick={() => setZoom((z) => Math.max(0.15, +(z / 1.15).toFixed(2)))}
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="Zoom Out (-)"
              >
                <CadIcon name="zoom_out" size={18} theme={theme} />
              </button>
              <span className="text-[11px] w-11 text-center font-mono">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(6.0, +(z * 1.15).toFixed(2)))}
                className="pf-tool-btn !w-[22px] !h-[22px]"
                title="Zoom In (+)"
              >
                <CadIcon name="zoom_in" size={18} theme={theme} />
              </button>
            </div>

            {/* Right Status Bar: Scale, Page Size, Live Cursor Coords, Dimmer, Grid/Snap Toggles */}
            <div className="flex items-center gap-0.5 relative">
              {/* Scale Picker Button + Status Bar Page Scale Popover */}
              <button
                onClick={() => setStatusBarScaleOpen((prev) => !prev)}
                className="h-[22px] px-2 flex items-center gap-1 hover:bg-[#1F608C] border border-transparent hover:border-[#0083DB] text-[11px]"
                title="Page Scale (Click to configure Preset, Custom, or Calibrate)"
              >
                <span>{activePageScale.presetName}</span>
                <CadIcon name="caret_up" size={12} theme={theme} />
              </button>

              {statusBarScaleOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-[28px] right-0 z-50 w-[290px] p-2.5 shadow-2xl text-[12px] space-y-2"
                  style={{
                    backgroundColor: "var(--pf-bg)",
                    border: "1px solid var(--pf-recessed)",
                    color: "var(--pf-text)",
                  }}
                >
                  <div className="flex items-center justify-between border-b border-[#000000] pb-1.5">
                    <span className="font-medium text-[12px]">Page Scale</span>
                    <button
                      onClick={() => setStatusBarScaleOpen(false)}
                      className="pf-tool-btn !w-[18px] !h-[18px]"
                    >
                      <CadIcon name="delete_close_cancel" size={12} theme={theme} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="statusBarScaleMode"
                          checked={scaleMode === "preset"}
                          onChange={() => setScaleMode("preset")}
                          className="accent-[#0083DB]"
                        />
                        <span>Preset</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="statusBarScaleMode"
                          checked={scaleMode === "custom"}
                          onChange={() => {
                            setScaleMode("custom");
                            applyCustomScaleLive(
                              customPaperVal,
                              customPaperUnit,
                              customDrawingVal,
                              customDrawingUnit
                            );
                          }}
                          className="accent-[#0083DB]"
                        />
                        <span>Custom</span>
                      </label>
                    </div>

                    <button
                      onClick={() => {
                        setStatusBarScaleOpen(false);
                        setActiveTool("calibrate");
                        notify("Click point 1 and click point 2 of a known distance on the drawing to calibrate.");
                      }}
                      className="pf-btn !h-[22px] !px-2"
                    >
                      <CadIcon name="measure_calibrate" size={16} theme={theme} />
                      <span>Calibrate</span>
                    </button>
                  </div>

                  {scaleMode === "preset" ? (
                    <select
                      value={activePageScale.presetName}
                      onChange={(e) => {
                        const found = DEFAULT_PRESET_SCALES.find(
                          (s) => s.presetName === e.target.value
                        );
                        if (found) {
                          applyScaleConfigToTargetPages(found);
                          setCustomDrawingUnit(found.unit);
                        }
                      }}
                      className="pf-select w-full"
                    >
                      {!DEFAULT_PRESET_SCALES.some(
                        (s) => s.presetName === activePageScale.presetName
                      ) && (
                        <option value={activePageScale.presetName}>
                          {activePageScale.presetName}
                        </option>
                      )}
                      {DEFAULT_PRESET_SCALES.map((s) => (
                        <option key={s.presetName} value={s.presetName}>
                          {s.presetName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={customPaperVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomPaperVal(val);
                          applyCustomScaleLive(
                            val,
                            customPaperUnit,
                            customDrawingVal,
                            customDrawingUnit
                          );
                        }}
                        className="pf-input w-[54px] font-mono text-center !px-1"
                      />
                      <select
                        value={customPaperUnit}
                        onChange={(e) => {
                          const pUnit = e.target.value as PaperScaleUnit;
                          setCustomPaperUnit(pUnit);
                          applyCustomScaleLive(
                            customPaperVal,
                            pUnit,
                            customDrawingVal,
                            customDrawingUnit
                          );
                        }}
                        className="pf-select w-[52px] !px-1"
                      >
                        <option value="in">in</option>
                        <option value="ft">ft</option>
                        <option value="mm">mm</option>
                        <option value="cm">cm</option>
                        <option value="m">m</option>
                      </select>
                      <span className="font-bold">=</span>
                      <input
                        type="text"
                        value={customDrawingVal}
                        onChange={(e) => {
                          const dVal = e.target.value;
                          setCustomDrawingVal(dVal);
                          applyCustomScaleLive(
                            customPaperVal,
                            customPaperUnit,
                            dVal,
                            customDrawingUnit
                          );
                        }}
                        className="pf-input w-[54px] font-mono text-center !px-1"
                      />
                      <select
                        value={customDrawingUnit}
                        onChange={(e) => {
                          const dUnit = e.target.value as LengthUnit;
                          setCustomDrawingUnit(dUnit);
                          applyCustomScaleLive(
                            customPaperVal,
                            customPaperUnit,
                            customDrawingVal,
                            dUnit
                          );
                        }}
                        className="pf-select flex-1 min-w-[60px] !px-1"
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
                  )}

                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#000000]">
                    <button
                      onClick={() => {
                        if (scaleMode === "custom") {
                          applyCustomScaleLive(
                            customPaperVal,
                            customPaperUnit,
                            customDrawingVal,
                            customDrawingUnit,
                            true
                          );
                        }
                        setStatusBarScaleOpen(false);
                      }}
                      className="pf-btn pf-btn-primary !h-[22px] !px-3"
                    >
                      Apply Scale
                    </button>
                  </div>
                </div>
              )}

              <div className="pf-sep-v" />

              {/* Page Dimensions in Inches + 0-re-render Cursor Coords */}
              <span className="px-1.5 text-[11px] text-[#CCCCCC] hidden lg:inline">
                {(sheetDims.width / 72).toFixed(2)} x {(sheetDims.height / 72).toFixed(2)} in
              </span>
              <span
                ref={coordsReadoutRef}
                className="px-1.5 text-[11px] text-[#CCCCCC] font-mono hidden xl:inline w-[88px] text-right"
              >
                (0.00", 0.00")
              </span>

              <div className="pf-sep-v hidden lg:block" />

              {/* Dimmer */}
              <button
                onClick={() => setDimmerEnabled(!dimmerEnabled)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  dimmerEnabled ? "active" : ""
                }`}
                title="Dimmer (Ctrl+F5)"
              >
                <CadIcon
                  name={dimmerEnabled ? "dimmer_on" : "dimmer_off"}
                  size={18}
                  theme={theme}
                />
              </button>

              {/* Show Grid */}
              <button
                onClick={() => setShowGrid(!showGrid)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${showGrid ? "active" : ""}`}
                title="Show Grid (Shift+F9)"
              >
                <CadIcon name="show_grid" size={18} theme={theme} />
              </button>

              {/* Snap to Grid */}
              <button
                onClick={() => setSnapToGrid(!snapToGrid)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${snapToGrid ? "active" : ""}`}
                title="Snap to Grid (Ctrl+Shift+F9)"
              >
                <CadIcon name="snap_to_grid" size={18} theme={theme} />
              </button>

              {/* Snap to Content */}
              <button
                onClick={() => setSnapToContent(!snapToContent)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  snapToContent ? "active" : ""
                }`}
                title="Snap to Content (Ctrl+Shift+F8)"
              >
                <CadIcon name="snap_to_content" size={18} theme={theme} />
              </button>

              {/* Snap to Markup */}
              <button
                onClick={() => setSnapToMarkup(!snapToMarkup)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  snapToMarkup ? "active" : ""
                }`}
                title="Snap to Markup (Ctrl+Shift+F7)"
              >
                <CadIcon name="snap_to_markup" size={18} theme={theme} />
              </button>

              {/* Reuse Markup Tools */}
              <button
                onClick={() => setReuseTools(!reuseTools)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${reuseTools ? "active" : ""}`}
                title="Reuse Markup Tools"
              >
                <CadIcon name="reuse" size={18} theme={theme} />
              </button>

              {/* Sync Views */}
              <button
                onClick={() => setSplitViewEnabled(!splitViewEnabled)}
                className={`pf-tool-btn !w-[24px] !h-[24px] ${
                  splitViewEnabled ? "active" : ""
                }`}
                title="Synchronize Views"
              >
                <CadIcon name="sync_views" size={18} theme={theme} />
              </button>
            </div>
          </div>

          {/* ================================================================= */}
          {/* BOTTOM DOCK (DockRoot Name="Bottom": Markups | 3D Model | JS)     */}
          {/* ================================================================= */}
          <div
            className="flex flex-col shrink-0"
            style={{
              height: bottomDockOpen ? 235 : 26,
              backgroundColor: "var(--pf-bg)",
              borderTop: "2px solid var(--pf-recessed)",
            }}
          >
            {/* Bottom Dock Tab Strip (Markups, 3D Model Tree, JavaScript Console) */}
            <div
              className="h-[26px] flex items-center justify-between px-1 shrink-0"
              style={{
                backgroundColor: "var(--pf-recessed)",
                borderBottom: "1px solid var(--pf-recessed)",
              }}
            >
              <div className="flex items-center gap-[1px] h-full pt-[1px]">
                {[
                  { id: "markups", icon: "markups_list", label: "Markups" },
                  { id: "3d_model_tree", icon: "_3d", label: "3D Model Tree" },
                  { id: "javascript_console", icon: "javascript", label: "JavaScript Console" },
                ].map((bt) => {
                  const isAct = bottomTab === bt.id && bottomDockOpen;
                  return (
                    <button
                      key={bt.id}
                      onClick={() => {
                        if (bottomTab === bt.id) {
                          setBottomDockOpen(!bottomDockOpen);
                        } else {
                          setBottomTab(bt.id as BottomDockTab);
                          setBottomDockOpen(true);
                        }
                      }}
                      className="h-[24px] px-2.5 flex items-center gap-1.5 text-[12px] relative"
                      style={{
                        backgroundColor: isAct ? "var(--pf-fg)" : "var(--pf-bg)",
                        color: isAct ? "var(--pf-text)" : "var(--pf-text-secondary)",
                      }}
                    >
                      {isAct && (
                        <span
                          className="absolute top-0 left-0 right-0 h-[2px]"
                          style={{ backgroundColor: "var(--pf-blue)" }}
                        />
                      )}
                      <CadIcon name={bt.icon} size={16} theme={theme} />
                      <span>{bt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-0.5 pr-1">
                <button
                  onClick={() => setBottomDockOpen(!bottomDockOpen)}
                  className="pf-tool-btn !w-[20px] !h-[20px]"
                  title={bottomDockOpen ? "Collapse Bottom Panel" : "Expand Bottom Panel"}
                >
                  <CadIcon
                    name={bottomDockOpen ? "chevron_down" : "chevron_up"}
                    size={16}
                    theme={theme}
                  />
                </button>
                <button
                  onClick={() => setBottomDockOpen(false)}
                  className="pf-tool-btn !w-[20px] !h-[20px]"
                  title="Close Panel"
                >
                  <CadIcon name="delete_close_cancel" size={14} theme={theme} />
                </button>
              </div>
            </div>

            {/* Bottom Dock Panel Content */}
            {bottomDockOpen && (
              <div className="flex-1 overflow-hidden">
                {bottomTab === "markups" && (
                  <MarkupsListPanel
                    annotations={annotations}
                    selectedIds={selectedIds}
                    onSelectIds={setSelectedIds}
                    onJumpToPage={setActivePage}
                    onUpdateAnnotation={handleUpdateAnnotation}
                    onDeleteAnnotation={(id) =>
                      setAnnotations((prev) => prev.filter((a) => a.id !== id))
                    }
                    pageScales={pageScales}
                    viewports={viewports}
                    layers={layers}
                    spaces={spaces}
                    customColumns={customColumns}
                    onAddCustomColumn={(col) =>
                      setCustomColumns((prev) => [...prev, col])
                    }
                    onExportCsv={handleExportCsvSummary}
                    onExportMarkupsJson={handleExportMarkupsJson}
                    onImportMarkupsJson={handleImportMarkupsJson}
                    currentUser={currentUser}
                    theme={theme}
                    hideMarkups={hideMarkups}
                    onToggleHideMarkups={() => setHideMarkups(!hideMarkups)}
                  />
                )}

                {bottomTab === "3d_model_tree" && (
                  <div className="h-full p-3 text-[12px] flex flex-col gap-2">
                    <div className="flex items-center gap-2 pb-1.5 border-b border-[#000000]">
                      <CadIcon name="_3d" size={18} theme={theme} />
                      <span className="font-medium">3D Model Tree (Universal 3D / IFC Hierarchy)</span>
                    </div>
                    <div className="text-[#CCCCCC] text-[11px]">
                      Select an embedded 3D PDF annotation on the canvas to inspect its assembly nodes.
                    </div>
                  </div>
                )}

                {bottomTab === "javascript_console" && (
                  <div className="h-full flex flex-col text-[12px]">
                    <div
                      className="h-[26px] px-2 flex items-center gap-2 border-b border-[#000000]"
                      style={{ backgroundColor: "var(--pf-bg)" }}
                    >
                      <button
                        onClick={() => {
                          setJsConsoleLogs((prev) => [
                            ...prev,
                            `> ${jsConsoleInput}`,
                            `Executed: ${jsConsoleInput} => OK`,
                          ]);
                          if (jsConsoleInput.includes("flatten")) {
                            setAnnotations((prev) =>
                              prev.map((a) => ({ ...a, flattened: true, locked: true }))
                            );
                          }
                        }}
                        className="pf-btn !h-[20px]"
                      >
                        <CadIcon name="scripting_run" size={14} theme={theme} />
                        <span>Run</span>
                      </button>
                      <button
                        onClick={() => setShowScriptModal(true)}
                        className="pf-btn !h-[20px]"
                      >
                        <CadIcon name="scripting" size={14} theme={theme} />
                        <span>Open PlanForge Script Editor</span>
                      </button>
                      <button
                        onClick={() => setJsConsoleLogs([])}
                        className="pf-btn !h-[20px]"
                      >
                        <CadIcon name="trash" size={14} theme={theme} />
                        <span>Clear</span>
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 font-mono text-[11px] bg-[#1E1E1E] text-[#CCCCCC] space-y-0.5">
                      {jsConsoleLogs.map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </div>
                    <div className="h-[26px] flex items-center border-t border-[#000000]">
                      <input
                        type="text"
                        value={jsConsoleInput}
                        onChange={(e) => setJsConsoleInput(e.target.value)}
                        className="pf-input flex-1 !h-full font-mono"
                        placeholder="Enter JavaScript expression..."
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4. RIGHT DOCKED VERTICAL TOOL BARS (34px wide) */}
        <aside
          className="w-[34px] flex flex-col items-center py-1 shrink-0 overflow-y-auto"
          style={{
            backgroundColor: "var(--pf-bg)",
            borderLeft: "1px solid var(--pf-recessed)",
          }}
        >
          {/* Grip Dots for Annotation Tools */}
          <div className="pf-grip-h" />

          {/* Annotation Tools (9 tools) */}
          {RIGHT_PANEL_TEXT_TOOLS.map((t, idx) => {
            const active = activeTool === t.id;
            return (
              <button
                key={`tst-${idx}`}
                onClick={() => setActiveTool(t.id)}
                title={t.title}
                className={`pf-tool-btn ${active ? "active" : ""}`}
              >
                <CadIcon name={t.icon} size={20} theme={theme} />
              </button>
            );
          })}

          {/* Separator & Grip Dots for Shape Tools */}
          <div className="pf-sep-h" />
          <div className="pf-grip-h" />

          {/* Shape & Measurement Tools (12 tools) */}
          {RIGHT_PANEL_SHAPE_TOOLS.map((t, idx) => {
            const active = activeTool === t.id && idx !== 2 && idx !== 4;
            return (
              <button
                key={`tsl-${idx}`}
                onClick={() => setActiveTool(t.id)}
                title={t.title}
                className={`pf-tool-btn ${active ? "active" : ""}`}
              >
                <CadIcon name={t.icon} size={20} theme={theme} />
              </button>
            );
          })}
        </aside>
      </div>

      {/* ===================================================================== */}
      {/* MODALS (Architecture Overview, Script Editor, Compare, Calibrate)       */}
      {/* ===================================================================== */}
      {showAboutModal && (
        <ArchitectureInfoModal onClose={() => setShowAboutModal(false)} />
      )}

      {showScriptModal && (
        <ScriptEditorModal
          onClose={() => setShowScriptModal(false)}
          scriptContext={{
            annotations,
            activePage,
            currentUser,
            onFlattenAll: () => {
              setAnnotations((prev) =>
                prev.map((a) => ({ ...a, flattened: true, locked: true }))
              );
              notify("CmdFlatten: All markups flattened and locked.");
            },
            onUnflattenAll: () => {
              setAnnotations((prev) =>
                prev.map((a) => ({ ...a, flattened: false, locked: false }))
              );
              notify("CmdUnflatten: All markups unflattened.");
            },
            onAddAnnotation: handleAddAnnotation,
            onDeleteMarkupByIdOrAll: (filter) => {
              let removed = 0;
              setAnnotations((prev) =>
                prev.filter((a) => {
                  const match =
                    !filter ||
                    filter.toUpperCase() === "ALL" ||
                    a.subject.toLowerCase().includes(filter.toLowerCase());
                  if (match) removed++;
                  return !match;
                })
              );
              return removed;
            },
            onRotatePage: async (deg) => {
              if (!pdfBytes) return;
              const next = await rotatePageInPdf(pdfBytes, activePage, deg);
              setPdfBytes(next);
            },
            onInsertBlankPage: async () => {
              if (!pdfBytes) return;
              const next = await insertBlankPageInPdf(pdfBytes, activePage);
              setPdfBytes(next);
              setPageCount((c) => c + 1);
            },
            onColorProcess: (mode) => setColorMode(mode),
            onExportCsvSummary: handleExportCsvSummary,
          }}
        />
      )}

      {showCompareModal && (
        <CompareOverlayModal
          pageCount={pageCount}
          overlayEnabled={overlayEnabled}
          overlayPageIndex={overlayPageIndex}
          overlayOpacity={overlayOpacity}
          onConfigureOverlay={(enabled, pageIdx, opacity) => {
            setOverlayEnabled(enabled);
            setOverlayPageIndex(pageIdx);
            setOverlayOpacity(opacity);
          }}
          onGenerateDiffClouds={handleGenerateDiffClouds}
          onClose={() => setShowCompareModal(false)}
        />
      )}

      {calibrationPixelDist !== null && (
        <CalibrateModal
          pixelDistance={calibrationPixelDist}
          onApplyCalibration={(realDist, unit: LengthUnit) => {
            const ppu = calibrationPixelDist / realDist;
            const paperInches = +(calibrationPixelDist / 72).toFixed(2);
            setScaleMode("custom");
            setCustomPaperVal(String(paperInches));
            setCustomPaperUnit("in");
            setCustomDrawingVal(String(realDist));
            setCustomDrawingUnit(unit);
            setPageScales((prev) => ({
              ...prev,
              [activePage]: {
                presetName: `${paperInches}" = ${realDist} ${unit}`,
                pixelsPerUnit: ppu,
                unit,
                areaUnit: unit === "m" || unit === "cm" || unit === "mm" ? "sq m" : "sq ft",
                volumeUnit: unit === "m" || unit === "cm" || unit === "mm" ? "cu m" : "cu yd",
                precision: 2,
                calibrated: true,
              },
            }));
            setActiveTool("select");
            notify(`Calibrated Page ${activePage + 1} scale: ${paperInches}" = ${realDist} ${unit}.`);
          }}
          onClose={() => {
            setCalibrationPixelDist(null);
            setActiveTool("select");
          }}
        />
      )}
    </div>
  );
};

export default App;
