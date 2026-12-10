import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  MarkupAnnotation,
  PageScaleConfig,
  PdfLayer,
  PdfSpace,
  Point2D,
  ScaleViewport,
  StampConfig,
  ToolMode,
} from "../types/planforge";
import {
  buildCloudSvgPath,
  circleFromThreePoints,
  computeAnnotationMeasurements,
  distance2D,
  formatLengthValue,
  getBoundingBox,
  polygonCentroid,
  resolveEffectiveScale,
} from "../utils/measurementEngine";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextSpan {
  id: string;
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

interface PdfCanvasViewportProps {
  pdfBytes: Uint8Array | null;
  pageIndex: number;
  zoom: number;
  onZoomChange?: (newZoom: number) => void;
  panOffset?: Point2D;
  onPanOffsetChange?: (newPan: Point2D) => void;
  colorMode: "normal" | "monochrome" | "blueprint" | "night";
  overlayComparisonBytes?: Uint8Array | null;
  overlayPageIndex?: number;
  overlayEnabled?: boolean;
  overlayOpacity?: number;
  activeTool: ToolMode;
  annotations: MarkupAnnotation[];
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onAddAnnotation: (ann: MarkupAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<MarkupAnnotation>) => void;
  pageScale: PageScaleConfig;
  viewports: ScaleViewport[];
  onAddViewport: (vp: ScaleViewport) => void;
  layers: PdfLayer[];
  spaces: PdfSpace[];
  showSpaces: boolean;
  onAddSpace: (space: PdfSpace) => void;
  snapToGrid: boolean;
  snapOrthogonal: boolean;
  defaultStrokeColor: string;
  defaultFillColor: string;
  defaultFillOpacity: number;
  defaultLineWidth: number;
  defaultLayerId: string;
  defaultDepth: number;
  defaultSlope: number;
  activeStamp: StampConfig;
  currentUser: string;
  onCalibrationLineCompleted: (pixelDistance: number) => void;
  onCursorMove?: (pt: Point2D) => void;
  onPageDimensionsLoaded?: (dims: { width: number; height: number }) => void;
  onNotify?: (msg: string) => void;
  onCopySelected?: () => void;
  onCutSelected?: () => void;
  onPasteClipboard?: (atPoint?: Point2D) => void;
  onDuplicateSelected?: () => void;
  onDeleteSelected?: () => void;
  hasClipboard?: boolean;
}

const MULTI_POINT_TOOLS: ToolMode[] = [
  "polygon",
  "polyline",
  "measurePolylength",
  "measurePerimeter",
  "measureArea",
  "measureVolume",
  "measureCutout",
  "defineSpace",
];

const BOX_SHAPE_TOOLS: Set<ToolMode> = new Set([
  "rectangle",
  "ellipse",
  "textBox",
  "typewriter",
  "cloud",
  "cloudCallout",
  "highlight",
  "redaction",
  "stamp",
  "snapshot",
  "addViewport",
]);

// Two-point tools that support Click-1-to-start -> Move -> Click-2-to-end (plus Click-and-Drag)
const CLICK_TWO_POINT_TOOLS: Set<ToolMode> = new Set([
  "measureLength",
  "calibrate",
  "measureRadius",
  "measureDiameter",
  "line",
  "arrow",
  "callout",
]);

type BoxResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

/**
 * CAD Length / Dimension Line SVG Renderer
 * Renders:
 * 1. Perpendicular witness / extension lines at both endpoints P1 and P2
 * 2. Dimension line connecting P1 and P2
 * 3. Outward-pointing filled arrowheads (or 45-deg architectural slashes) at P1 and P2
 * 4. Upright rotated dimension text in strokeColor (#FF0000 Red) with crisp white knock-out halo
 */
function renderCadDimensionLine(
  p1: Point2D,
  p2: Point2D,
  color: string,
  lineWidth: number,
  labelText: string,
  endStyle: string = "ClosedArrow",
  dashArray?: string
): React.ReactNode {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);

  if (len < 1.5) {
    return <circle cx={p1.x} cy={p1.y} r={2.5} fill={color} />;
  }

  const ux = dx / len;
  const uy = dy / len;
  // Perpendicular unit normal vector
  const nx = -uy;
  const ny = ux;

  // Witness / extension lines at P1 and P2 (perpendicular to dimension line)
  const extHalf = Math.min(10, Math.max(5.5, len * 0.14));
  const arrowLen = Math.min(9.5, Math.max(4.5, len * 0.22));
  const arrowHalfW = Math.min(3.3, Math.max(1.8, len * 0.08));

  // Keep dimension caption upright within [-90deg, +90deg]
  const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const textAngle =
    rawDeg > 90 ? rawDeg - 180 : rawDeg < -90 ? rawDeg + 180 : rawDeg;

  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;

  return (
    <g>
      {/* Perpendicular Witness / Extension Line at P1 */}
      <line
        x1={p1.x - nx * extHalf}
        y1={p1.y - ny * extHalf}
        x2={p1.x + nx * extHalf}
        y2={p1.y + ny * extHalf}
        stroke={color}
        strokeWidth={Math.max(1.1, lineWidth * 0.85)}
        strokeLinecap="square"
      />
      {/* Perpendicular Witness / Extension Line at P2 */}
      <line
        x1={p2.x - nx * extHalf}
        y1={p2.y - ny * extHalf}
        x2={p2.x + nx * extHalf}
        y2={p2.y + ny * extHalf}
        stroke={color}
        strokeWidth={Math.max(1.1, lineWidth * 0.85)}
        strokeLinecap="square"
      />

      {/* Main Dimension Line */}
      <line
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke={color}
        strokeWidth={lineWidth}
        strokeDasharray={dashArray}
      />

      {/* Endpoint Terminators: Architectural 45° Slash vs Outward Filled Arrowheads */}
      {endStyle === "Slash" ? (
        <>
          <line
            x1={p1.x - (ux + nx) * 5}
            y1={p1.y - (uy + ny) * 5}
            x2={p1.x + (ux + nx) * 5}
            y2={p1.y + (uy + ny) * 5}
            stroke={color}
            strokeWidth={Math.max(1.4, lineWidth)}
          />
          <line
            x1={p2.x - (ux + nx) * 5}
            y1={p2.y - (uy + ny) * 5}
            x2={p2.x + (ux + nx) * 5}
            y2={p2.y + (uy + ny) * 5}
            stroke={color}
            strokeWidth={Math.max(1.4, lineWidth)}
          />
        </>
      ) : (
        <>
          {/* Outward-pointing arrowhead at P1 */}
          <polygon
            points={`${p1.x},${p1.y} ${p1.x + ux * arrowLen + nx * arrowHalfW},${p1.y + uy * arrowLen + ny * arrowHalfW} ${p1.x + ux * arrowLen - nx * arrowHalfW},${p1.y + uy * arrowLen - ny * arrowHalfW}`}
            fill={color}
          />
          {/* Outward-pointing arrowhead at P2 */}
          <polygon
            points={`${p2.x},${p2.y} ${p2.x - ux * arrowLen + nx * arrowHalfW},${p2.y - uy * arrowLen + ny * arrowHalfW} ${p2.x - ux * arrowLen - nx * arrowHalfW},${p2.y - uy * arrowLen - ny * arrowHalfW}`}
            fill={color}
          />
        </>
      )}

      {/* Rotated Inline / Above-Line Dimension Caption with White Paper Halo */}
      {labelText && (
        <g transform={`translate(${mx}, ${my}) rotate(${textAngle})`}>
          <text
            x={0}
            y={-5}
            textAnchor="middle"
            fill={color}
            fontSize={11}
            fontWeight={600}
            fontFamily="Roboto, Arial, sans-serif"
            style={{
              paintOrder: "stroke",
              stroke: "#ffffff",
              strokeWidth: 4,
              strokeLinejoin: "round",
            }}
          >
            {labelText}
          </text>
        </g>
      )}
    </g>
  );
}

export const PdfCanvasViewport: React.FC<PdfCanvasViewportProps> = React.memo(({
  pdfBytes,
  pageIndex,
  zoom,
  onZoomChange,
  panOffset = { x: 0, y: 0 },
  onPanOffsetChange,
  colorMode,
  overlayComparisonBytes,
  overlayPageIndex = 0,
  overlayEnabled = false,
  overlayOpacity = 0.45,
  activeTool,
  annotations,
  selectedIds,
  onSelectIds,
  onAddAnnotation,
  onUpdateAnnotation,
  pageScale,
  viewports,
  onAddViewport,
  layers,
  spaces,
  showSpaces,
  onAddSpace,
  snapToGrid,
  snapOrthogonal,
  defaultStrokeColor,
  defaultFillColor,
  defaultFillOpacity,
  defaultLineWidth,
  defaultLayerId,
  defaultDepth,
  defaultSlope,
  activeStamp,
  currentUser,
  onCalibrationLineCompleted,
  onCursorMove,
  onPageDimensionsLoaded,
  onNotify,
  onCopySelected,
  onCutSelected,
  onPasteClipboard,
  onDuplicateSelected,
  onDeleteSelected,
  hasClipboard = false,
}) => {
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Cached PDF.js document and page proxies so zooming NEVER re-parses the PDF file
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const pdfPageRef = useRef<pdfjsLib.PDFPageProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const lastRenderedScaleRef = useRef<number>(0);

  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number }>({
    width: 1080,
    height: 720,
  });

  // Vector text items extracted from the PDF page for the "Select Text" (selectText) tool
  const [pdfTextItems, setPdfTextItems] = useState<PdfTextSpan[]>([]);
  const [selectedTextIds, setSelectedTextIds] = useState<string[]>([]);

  // Drawing / interaction states
  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [cursorPt, setCursorPt] = useState<Point2D | null>(null);
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  const [draggingAnnotationId, setDraggingAnnotationId] = useState<string | null>(null);
  const [dragStartPt, setDragStartPt] = useState<Point2D | null>(null);
  const [draggingVertex, setDraggingVertex] = useState<{
    annId: string;
    vertexIndex: number;
  } | null>(null);
  const [draggingBoxHandle, setDraggingBoxHandle] = useState<{
    annId: string;
    handle: BoxResizeHandle;
    initialBox: { x: number; y: number; width: number; height: number };
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    pagePt: Point2D;
  } | null>(null);

  // Marquee box for:
  // - "select" (Rubber-band markup selection)
  // - "zoom" (Marquee zoom window)
  // - "selectText" (Text selection box)
  const [marqueeBox, setMarqueeBox] = useState<{
    mode: "select" | "zoom" | "selectText";
    start: Point2D;
    current: Point2D;
  } | null>(null);

  // Panning (Hand tool, Middle-Mouse button, or Spacebar+Drag)
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const panStartScreenRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);

  // Inline text editor when double-clicking a markup
  const [editingMarkupId, setEditingMarkupId] = useState<string | null>(null);
  const [editingTextValue, setEditingTextValue] = useState<string>("");

  // Spacebar shortcut for temporary Hand/Grab panning + Escape to cancel in-progress measurement
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setSpacePressed(true);
      }
      if (e.key === "Escape") {
        setDraftPoints([]);
        setIsDraggingShape(false);
        setMarqueeBox(null);
      }
      // Ctrl+C when text is selected in Select Text mode
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && selectedTextIds.length > 0) {
        const text = pdfTextItems
          .filter((item) => selectedTextIds.includes(item.id))
          .map((item) => item.str)
          .join(" ");
        if (text) {
          navigator.clipboard?.writeText(text).catch(() => {});
          onNotify?.(`Copied "${text.slice(0, 48)}${text.length > 48 ? "..." : ""}" to clipboard.`);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setSpacePressed(false);
        setIsPanning(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [selectedTextIds, pdfTextItems, onNotify]);

  // Step 1: Parse PDF bytes ONCE when pdfBytes changes
  const renderPageAtResolution = useCallback(
    async (page: pdfjsLib.PDFPageProxy, targetZoom: number) => {
      const canvas = baseCanvasRef.current;
      if (!canvas) return;

      // Cancel any in-flight render task
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Render at least 1.5x base resolution so zooming in/out via CSS is always crisp
      const rasterScale = Math.min(3.2, Math.max(1.5, targetZoom * dpr));
      if (Math.abs(lastRenderedScaleRef.current - rasterScale) < 0.15 && canvas.width > 0) {
        return;
      }

      const renderVp = page.getViewport({ scale: rasterScale });
      const offscreen = document.createElement("canvas");
      offscreen.width = renderVp.width;
      offscreen.height = renderVp.height;
      const offCtx = offscreen.getContext("2d", { alpha: false });
      if (!offCtx) return;

      try {
        const task = page.render({ canvasContext: offCtx, viewport: renderVp });
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;

        if (!baseCanvasRef.current) return;
        baseCanvasRef.current.width = offscreen.width;
        baseCanvasRef.current.height = offscreen.height;
        const visCtx = baseCanvasRef.current.getContext("2d", { alpha: false });
        if (visCtx) {
          visCtx.drawImage(offscreen, 0, 0);
          lastRenderedScaleRef.current = rasterScale;
        }
      } catch {
        // Render cancelled during rapid zoom; ignore cleanly
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    async function loadDocumentAndPage() {
      if (!pdfBytes) return;
      try {
        lastRenderedScaleRef.current = 0;
        const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice(0) });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        pdfDocRef.current = pdf;

        const safePageNum = Math.min(pdf.numPages, Math.max(1, pageIndex + 1));
        const page = await pdf.getPage(safePageNum);
        if (cancelled) return;
        pdfPageRef.current = page;

        const baseVp = page.getViewport({ scale: 1 });
        const dims = { width: baseVp.width, height: baseVp.height };
        setPageDimensions(dims);
        onPageDimensionsLoaded?.(dims);

        // Immediately rasterize initial page
        await renderPageAtResolution(page, zoom);

        // Extract selectable vector PDF text spans for "Select Text" (selectText) tool
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const spans: PdfTextSpan[] = [];
        textContent.items.forEach((rawItem: any, idx: number) => {
          const str = (rawItem.str || "").trim();
          if (!str || !Array.isArray(rawItem.transform)) return;
          const tx = pdfjsLib.Util.transform(baseVp.transform, rawItem.transform);
          const fontHeight = Math.max(8, Math.hypot(tx[2], tx[3]));
          const w = Math.max(10, (rawItem.width || str.length * fontHeight * 0.5));
          const x = tx[4];
          const y = tx[5] - fontHeight;
          spans.push({
            id: `txt-${pageIndex}-${idx}`,
            str,
            x,
            y,
            width: w,
            height: fontHeight * 1.2,
            fontSize: fontHeight,
          });
        });
        setPdfTextItems(spans);
        setSelectedTextIds([]);
      } catch (err) {
        console.error("PDF load error:", err);
      }
    }
    loadDocumentAndPage();
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, pageIndex]);

  // Step 2: Debounced crisp re-rasterization ONLY after wheel zoom settles (150ms idle)
  // While zooming, CSS scale handles 120fps instant scaling with zero lag!
  useEffect(() => {
    const page = pdfPageRef.current;
    if (!page) return;
    const timer = window.setTimeout(() => {
      renderPageAtResolution(page, zoom);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [zoom, renderPageAtResolution]);

  // Step 3: Overlay Comparison page (Auto-Alignment & Sheet Diffing)
  useEffect(() => {
    let cancelled = false;
    async function renderOverlayPage() {
      const canvas = overlayCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!overlayEnabled || !overlayComparisonBytes) {
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      try {
        const loadingTask = pdfjsLib.getDocument({ data: overlayComparisonBytes.slice(0) });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        const safePage = Math.min(pdf.numPages, Math.max(1, overlayPageIndex + 1));
        const page = await pdf.getPage(safePage);
        if (cancelled) return;

        const renderVp = page.getViewport({ scale: 1.5 });
        canvas.width = renderVp.width;
        canvas.height = renderVp.height;
        if (!ctx) return;
        await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum > 240) {
            d[i + 3] = 0;
          } else {
            d[i] = 239;
            d[i + 1] = 40;
            d[i + 2] = 60;
            d[i + 3] = 215;
          }
        }
        ctx.putImageData(img, 0, 0);
      } catch (e) {
        console.error("Overlay render error:", e);
      }
    }
    renderOverlayPage();
    return () => {
      cancelled = true;
    };
  }, [overlayEnabled, overlayComparisonBytes, overlayPageIndex]);

  // Clear draft when tool changes
  useEffect(() => {
    setDraftPoints([]);
    setIsDraggingShape(false);
    setMarqueeBox(null);
    if (activeTool !== "selectText") {
      setSelectedTextIds([]);
    }
  }, [activeTool, pageIndex]);

  // Convert client mouse event to PDF sheet coordinates (accounting for zoom & pan)
  function toPagePointFromClient(clientX: number, clientY: number, shiftKey = false): Point2D {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    let x = (clientX - rect.left) / zoom;
    let y = (clientY - rect.top) / zoom;

    if (snapToGrid) {
      const gridStep = 10;
      x = Math.round(x / gridStep) * gridStep;
      y = Math.round(y / gridStep) * gridStep;
    }

    // For box-drag tools (rectangle, ellipse), Shift constrains to a Square/Circle — never a 1D line!
    if (shiftKey && draftPoints.length > 0 && (activeTool === "rectangle" || activeTool === "ellipse")) {
      const p0 = draftPoints[0];
      const dx = x - p0.x;
      const dy = y - p0.y;
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      x = p0.x + (dx >= 0 ? side : -side);
      y = p0.y + (dy >= 0 ? side : -side);
    } else if (
      (snapOrthogonal || shiftKey) &&
      draftPoints.length > 0 &&
      activeTool !== "pen" &&
      !BOX_SHAPE_TOOLS.has(activeTool)
    ) {
      const prev = MULTI_POINT_TOOLS.includes(activeTool)
        ? draftPoints[draftPoints.length - 1]
        : draftPoints[0];
      const dx = Math.abs(x - prev.x);
      const dy = Math.abs(y - prev.y);
      if (dx > dy) y = prev.y;
      else x = prev.x;
    }

    return { x, y };
  }

  function toPagePoint(e: React.MouseEvent<Element>): Point2D {
    return toPagePointFromClient(e.clientX, e.clientY, e.shiftKey);
  }

  function createCompletedMarkup(points: Point2D[], tool: ToolMode): MarkupAnnotation {
    const now = new Date().toISOString().slice(0, 16).replace("T", " ");
    const subjectMap: Record<ToolMode, string> = {
      select: "Selection",
      selectText: "Text Selection",
      pan: "Pan",
      zoom: "Zoom",
      textBox: "Text Box",
      typewriter: "Typewriter",
      callout: "Architecture Callout",
      note: "Sticky Note",
      cloud: "Revision Cloud",
      cloudCallout: "RFI Cloud Callout",
      rectangle: "Rectangle Markup",
      ellipse: "Ellipse Markup",
      polygon: "Polygon Markup",
      polyline: "Polyline Markup",
      line: "Line Markup",
      arrow: "Leader Arrow",
      pen: "Freehand Ink",
      highlight: "Highlighter",
      underline: "Underline",
      strikeout: "StrikeOut",
      squiggly: "Squiggly",
      redaction: "Redaction Zone",
      stamp: activeStamp.name || "AEC Stamp",
      snapshot: "Snapshot",
      calibrate: "Calibration",
      measureLength: "Length Measurement",
      measurePolylength: "Polylength Measurement",
      measurePerimeter: "Perimeter Measurement",
      measureArea: "Area Measurement",
      measureVolume: "Volume Measurement",
      measureCount: "Count Measurement",
      measureAngle: "Angle Measurement",
      measureRadius: "Radius Measurement",
      measureDiameter: "Diameter Measurement",
      measureFloodFill: "Flood Fill Measurement",
      measureCutout: "Area Cutout",
      defineSpace: "Space Zone",
      addViewport: "Scale Viewport",
    };

    const box = getBoundingBox(points);
    const normalizedPoints =
      BOX_SHAPE_TOOLS.has(tool) && points.length === 2
        ? [
            { x: box.x, y: box.y },
            { x: box.x + Math.max(8, box.width), y: box.y + Math.max(8, box.height) },
          ]
        : points;

    const isTakeoffArea =
      tool === "measureArea" ||
      tool === "measureVolume" ||
      tool === "measureFloodFill" ||
      tool === "polygon";

    return {
      id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: tool,
      pageIndex,
      subject: subjectMap[tool] || "Markup",
      label:
        tool === "cloudCallout"
          ? "RFI #043"
          : tool === "callout"
          ? "Field Note"
          : tool === "textBox" || tool === "typewriter"
          ? "VERIFY DIMENSION ON SITE"
          : tool === "note"
          ? "Review Comment"
          : "",
      comments:
        tool === "cloudCallout"
          ? "RFI #043: Coordinate slab opening with structural engineer"
          : tool === "callout"
          ? "Verify field clearance before rough-in"
          : tool === "textBox" || tool === "typewriter"
          ? "VERIFY DIMENSION ON SITE"
          : tool === "note"
          ? "Check specification section 03 30 00"
          : "",
      author: currentUser,
      createdAt: now,
      modifiedAt: now,
      status: "None",
      statusHistory: [],
      replies: [],
      checked: false,
      locked: false,
      layerId: defaultLayerId,
      points: normalizedPoints,
      leaderPoint:
        tool === "cloudCallout"
          ? { x: box.x + box.width, y: box.centerY }
          : tool === "callout"
          ? points[0]
          : undefined,
      kneePoint:
        tool === "cloudCallout"
          ? { x: box.x + box.width + 45, y: box.centerY - 35 }
          : tool === "callout" && points.length >= 2
          ? { x: (points[0].x + points[1].x) / 2, y: points[1].y }
          : undefined,
      strokeColor:
        tool === "highlight"
          ? "#facc15"
          : tool === "underline"
          ? "#22c55e"
          : tool === "strikeout"
          ? "#ef4444"
          : tool === "redaction"
          ? "#dc2626"
          : defaultStrokeColor,
      fillColor:
        tool === "highlight"
          ? "#facc15"
          : tool === "redaction"
          ? "#09090b"
          : isTakeoffArea
          ? defaultStrokeColor
          : defaultFillColor,
      strokeOpacity: tool === "highlight" ? 0.65 : 1,
      fillOpacity:
        tool === "highlight"
          ? 0.38
          : tool === "redaction"
          ? 0.92
          : isTakeoffArea
          ? defaultFillOpacity > 0
            ? defaultFillOpacity
            : 0.1
          : defaultFillOpacity,
      lineWidth: tool === "highlight" ? 2 : defaultLineWidth,
      lineStyle: tool === "cloud" || tool === "cloudCallout" ? "Cloud" : "Solid",
      hatchPattern: tool === "redaction" ? "Crosshatch" : "None",
      startEnding:
        tool === "measureLength" || tool === "measureDiameter"
          ? "ClosedArrow"
          : "None",
      endEnding:
        tool === "arrow" ||
        tool === "callout" ||
        tool === "cloudCallout" ||
        tool === "measureLength" ||
        tool === "measureRadius" ||
        tool === "measureDiameter"
          ? "ClosedArrow"
          : "None",
      fontSize: 11,
      fontFamily: "Roboto, Arial, sans-serif",
      textColor: defaultStrokeColor,
      bold: true,
      cloudArcSize: 13,
      noteIcon: "Comment",
      countStyle: "Circle",
      stampConfig: tool === "stamp" ? activeStamp : undefined,
      showCaption: true,
      showSegments: true,
      showCentroid: true,
      depth:
        tool === "measureVolume"
          ? Math.max(0.5, defaultDepth || 1)
          : defaultDepth,
      slopeDegrees: defaultSlope,
      customValues: {
        "col-material": "Polished Concrete ($8.50/sf)",
        "col-unit-cost": 8.5,
        "col-waste-factor": 1.08,
      },
    };
  }

  function commitTwoPointDraft(p0: Point2D, p1: Point2D) {
    setDraftPoints([]);
    setIsDraggingShape(false);
    const pxDist = distance2D(p0, p1);
    if (activeTool === "calibrate") {
      if (pxDist > 3) {
        onCalibrationLineCompleted(pxDist);
      }
      return;
    }
    const finalP1 = pxDist < 3 ? { x: p0.x + 108, y: p0.y } : p1;
    const mk = createCompletedMarkup([p0, finalP1], activeTool);
    onAddAnnotation(mk);
    onSelectIds([mk.id]);
  }

  function handleSvgMouseDown(e: React.MouseEvent<SVGSVGElement>) {
    // Middle-mouse button (button === 1) OR Spacebar+Left-Click OR activeTool === "pan" => Start 120fps Pan/Grab!
    if (
      e.button === 1 ||
      (e.button === 0 && (activeTool === "pan" || spacePressed))
    ) {
      e.preventDefault();
      setIsPanning(true);
      panStartScreenRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: panOffset.x,
        panY: panOffset.y,
      };
      return;
    }

    // Right-click in Zoom tool => Zoom Out
    if (e.button === 2 && activeTool === "zoom") {
      e.preventDefault();
      onZoomChange?.(Math.max(0.15, +(zoom * 0.78).toFixed(3)));
      return;
    }

    if (e.button !== 0) return;
    const pt = toPagePoint(e);

    // Zoom Tool (Marquee Zoom or Click-to-Zoom)
    if (activeTool === "zoom") {
      setMarqueeBox({ mode: "zoom", start: pt, current: pt });
      return;
    }

    // Select Text Tool (I-Beam PDF Text Selection)
    if (activeTool === "selectText") {
      setMarqueeBox({ mode: "selectText", start: pt, current: pt });
      // Check if single-clicking directly on a text span
      const hitSpan = pdfTextItems.find(
        (s) =>
          pt.x >= s.x - 4 &&
          pt.x <= s.x + s.width + 4 &&
          pt.y >= s.y - 4 &&
          pt.y <= s.y + s.height + 4
      );
      setSelectedTextIds(hitSpan ? [hitSpan.id] : []);
      return;
    }

    // Select Tool (Pointer: Click background to start rubber-band selection box)
    if (activeTool === "select") {
      if (e.target === e.currentTarget) {
        if (!e.shiftKey) onSelectIds([]);
        setMarqueeBox({ mode: "select", start: pt, current: pt });
      }
      return;
    }

    // Single-click placement tools
    if (activeTool === "note" || activeTool === "typewriter") {
      const mk = createCompletedMarkup(
        [pt, { x: pt.x + 150, y: pt.y + 38 }],
        activeTool
      );
      onAddAnnotation(mk);
      onSelectIds([mk.id]);
      return;
    }

    if (activeTool === "stamp") {
      const mk = createCompletedMarkup(
        [pt, { x: pt.x + 210, y: pt.y + 66 }],
        "stamp"
      );
      onAddAnnotation(mk);
      onSelectIds([mk.id]);
      return;
    }

    if (activeTool === "measureFloodFill") {
      const matchingSpace = spaces.find(
        (s) => s.pageIndex === pageIndex && distance2D(pt, polygonCentroid(s.points)) < 160
      );
      const boundaryPts = matchingSpace
        ? matchingSpace.points.map((p) => ({ x: p.x + 4, y: p.y + 4 }))
        : [
            { x: pt.x - 95, y: pt.y - 70 },
            { x: pt.x + 95, y: pt.y - 70 },
            { x: pt.x + 95, y: pt.y + 70 },
            { x: pt.x - 95, y: pt.y + 70 },
          ];
      const mk = createCompletedMarkup(boundaryPts, "measureFloodFill");
      mk.subject = "Flood Fill Area";
      mk.label = matchingSpace ? `${matchingSpace.name} Fill` : "Bounded Zone Fill";
      onAddAnnotation(mk);
      onSelectIds([mk.id]);
      return;
    }

    if (activeTool === "measureCount") {
      const selectedCount = annotations.find(
        (a) =>
          selectedIds.includes(a.id) &&
          a.type === "measureCount" &&
          a.pageIndex === pageIndex &&
          !a.locked
      );
      if (selectedCount) {
        onUpdateAnnotation(selectedCount.id, {
          points: [...selectedCount.points, pt],
          modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        });
      } else {
        const mk = createCompletedMarkup([pt], "measureCount");
        onAddAnnotation(mk);
        onSelectIds([mk.id]);
      }
      return;
    }

    if (activeTool === "measureAngle") {
      const next = [...draftPoints, pt];
      if (next.length >= 3) {
        const mk = createCompletedMarkup(next, "measureAngle");
        onAddAnnotation(mk);
        onSelectIds([mk.id]);
        setDraftPoints([]);
      } else {
        setDraftPoints(next);
        setCursorPt(pt);
      }
      return;
    }

    if (MULTI_POINT_TOOLS.includes(activeTool)) {
      if (draftPoints.length >= 3 && distance2D(pt, draftPoints[0]) < 14 / zoom) {
        finishMultiPointDraft(draftPoints);
        return;
      }
      setDraftPoints((prev) => [...prev, pt]);
      setCursorPt(pt);
      return;
    }

    // Click-1-to-start, Click-2-to-end tools (measureLength, calibrate, measureRadius, measureDiameter, line, arrow, callout)
    if (CLICK_TWO_POINT_TOOLS.has(activeTool)) {
      if (draftPoints.length >= 1) {
        // 2nd Click: Finish and commit the measurement between draftPoints[0] and pt!
        commitTwoPointDraft(draftPoints[0], pt);
        return;
      }
      // 1st Click: Place start point P1 and begin live preview
      setDraftPoints([pt]);
      setCursorPt(pt);
      setIsDraggingShape(true);
      return;
    }

    // Box / drag tools (rectangle, ellipse, cloud, cloudCallout, textBox, highlight, redaction, snapshot, addViewport, pen)
    setIsDraggingShape(true);
    setDraftPoints([pt, pt]);
    setCursorPt(pt);
  }

  function handleSvgMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    // 1. Handle active 120fps Pan / Hand drag immediately
    if (isPanning && panStartScreenRef.current) {
      const dx = e.clientX - panStartScreenRef.current.clientX;
      const dy = e.clientY - panStartScreenRef.current.clientY;
      onPanOffsetChange?.({
        x: panStartScreenRef.current.panX + dx,
        y: panStartScreenRef.current.panY + dy,
      });
      return;
    }

    const pt = toPagePoint(e);
    // Notify parent via ref callback (0 React state re-renders in App.tsx!)
    onCursorMove?.(pt);

    // 2. Handle Marquee Box (Rubber-band Select, Zoom Window, or Select Text)
    if (marqueeBox) {
      setMarqueeBox((prev) => (prev ? { ...prev, current: pt } : null));
      if (marqueeBox.mode === "selectText") {
        const minX = Math.min(marqueeBox.start.x, pt.x);
        const maxX = Math.max(marqueeBox.start.x, pt.x);
        const minY = Math.min(marqueeBox.start.y, pt.y);
        const maxY = Math.max(marqueeBox.start.y, pt.y);
        const hits = pdfTextItems
          .filter(
            (s) =>
              s.x + s.width >= minX &&
              s.x <= maxX &&
              s.y + s.height >= minY &&
              s.y <= maxY
          )
          .map((s) => s.id);
        setSelectedTextIds(hits);
      }
      return;
    }

    // 3. Handle 8-Handle Rectangular Box Resizing (nw, n, ne, e, se, s, sw, w)
    if (draggingBoxHandle) {
      const target = annotations.find((a) => a.id === draggingBoxHandle.annId);
      if (target && !target.locked) {
        const b = draggingBoxHandle.initialBox;
        let x1 = b.x;
        let y1 = b.y;
        let x2 = b.x + b.width;
        let y2 = b.y + b.height;
        const h = draggingBoxHandle.handle;
        if (h.includes("w")) x1 = pt.x;
        if (h.includes("e")) x2 = pt.x;
        if (h.includes("n")) y1 = pt.y;
        if (h.includes("s")) y2 = pt.y;

        const minX = Math.min(x1, x2);
        const maxX = Math.max(minX + 8, Math.max(x1, x2));
        const minY = Math.min(y1, y2);
        const maxY = Math.max(minY + 8, Math.max(y1, y2));

        onUpdateAnnotation(target.id, {
          points: [
            { x: minX, y: minY },
            { x: maxX, y: maxY },
          ],
          modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        });
      }
      return;
    }

    // 4. Handle Vertex Dragging
    if (draggingVertex) {
      const target = annotations.find((a) => a.id === draggingVertex.annId);
      if (target && !target.locked) {
        const updatedPts = target.points.map((p, idx) =>
          idx === draggingVertex.vertexIndex ? pt : p
        );
        onUpdateAnnotation(target.id, {
          points: updatedPts,
          modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        });
      }
      return;
    }

    // 4. Handle Markup Shape Dragging
    if (draggingAnnotationId && dragStartPt) {
      const target = annotations.find((a) => a.id === draggingAnnotationId);
      if (target && !target.locked) {
        const dx = pt.x - dragStartPt.x;
        const dy = pt.y - dragStartPt.y;
        onUpdateAnnotation(target.id, {
          points: target.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
          leaderPoint: target.leaderPoint
            ? { x: target.leaderPoint.x + dx, y: target.leaderPoint.y + dy }
            : undefined,
          kneePoint: target.kneePoint
            ? { x: target.kneePoint.x + dx, y: target.kneePoint.y + dy }
            : undefined,
          modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        });
        setDragStartPt(pt);
      }
      return;
    }

    // 5. Update cursorPt whenever a draft is active (Click-Click two-point tools OR multi-point tools OR box drag)
    if (draftPoints.length > 0) {
      setCursorPt(pt);
    }

    if (!isDraggingShape) return;

    if (activeTool === "pen") {
      setDraftPoints((prev) => [...prev, pt]);
    } else if (!CLICK_TWO_POINT_TOOLS.has(activeTool) && draftPoints.length >= 1) {
      setDraftPoints([draftPoints[0], pt]);
    }
  }

  function handleSvgMouseUp(e: React.MouseEvent<SVGSVGElement>) {
    if (isPanning) {
      setIsPanning(false);
      panStartScreenRef.current = null;
      return;
    }

    if (marqueeBox) {
      const minX = Math.min(marqueeBox.start.x, marqueeBox.current.x);
      const maxX = Math.max(marqueeBox.start.x, marqueeBox.current.x);
      const minY = Math.min(marqueeBox.start.y, marqueeBox.current.y);
      const maxY = Math.max(marqueeBox.start.y, marqueeBox.current.y);
      const boxW = maxX - minX;
      const boxH = maxY - minY;

      if (marqueeBox.mode === "zoom") {
        if (boxW > 12 && boxH > 12) {
          // Zoom directly into marquee rectangle!
          const ratioX = (pageDimensions.width * 0.85) / boxW;
          const ratioY = (pageDimensions.height * 0.85) / boxH;
          const nextZoom = Math.min(6, Math.max(0.2, Math.min(ratioX, ratioY)));
          const centerX = (minX + maxX) / 2;
          const centerY = (minY + maxY) / 2;
          const sheetCenterX = pageDimensions.width / 2;
          const sheetCenterY = pageDimensions.height / 2;
          onZoomChange?.(+nextZoom.toFixed(2));
          onPanOffsetChange?.({
            x: (sheetCenterX - centerX) * nextZoom,
            y: (sheetCenterY - centerY) * nextZoom,
          });
        } else {
          // Single click with Zoom tool: Zoom in (or Alt+Click to Zoom out)
          const factor = e.altKey ? 0.78 : 1.28;
          onZoomChange?.(Math.min(6, Math.max(0.15, +(zoom * factor).toFixed(2))));
        }
      } else if (marqueeBox.mode === "select" && (boxW > 4 || boxH > 4)) {
        // Select all markups on this page intersecting the rubber-band box
        const matchingIds = pageAnnotations
          .filter((ann) => {
            const b = getBoundingBox(ann.points);
            return (
              b.x + b.width >= minX &&
              b.x <= maxX &&
              b.y + b.height >= minY &&
              b.y <= maxY
            );
          })
          .map((a) => a.id);
        onSelectIds(
          e.shiftKey
            ? Array.from(new Set([...selectedIds, ...matchingIds]))
            : matchingIds
        );
      }
      setMarqueeBox(null);
      return;
    }

    if (draggingBoxHandle) {
      setDraggingBoxHandle(null);
      return;
    }
    if (draggingVertex) {
      setDraggingVertex(null);
      return;
    }
    if (draggingAnnotationId) {
      setDraggingAnnotationId(null);
      setDragStartPt(null);
      return;
    }
    if (!isDraggingShape) return;
    setIsDraggingShape(false);

    // For Click-1-to-start, Click-2-to-end tools (measureLength, calibrate, measureRadius, measureDiameter, line, arrow, callout):
    // If the user clicked once (distance < 10px), keep draftPoints=[p0] active so they can move the mouse and click a 2nd time to finish!
    // If the user held and dragged >= 10px, commit immediately so both Click-Click and Click-Drag work!
    if (CLICK_TWO_POINT_TOOLS.has(activeTool)) {
      if (draftPoints.length === 0) return;
      const p0 = draftPoints[0];
      const pt = toPagePoint(e);
      if (distance2D(p0, pt) >= 10 / zoom) {
        commitTwoPointDraft(p0, pt);
      }
      return;
    }

    if (draftPoints.length < 2) {
      setDraftPoints([]);
      return;
    }

    const d = distance2D(draftPoints[0], draftPoints[draftPoints.length - 1]);
    if (d < 4 && activeTool !== "pen") {
      const p0 = draftPoints[0];
      draftPoints[1] = { x: p0.x + 120, y: p0.y + 65 };
    }

    if (activeTool === "calibrate") {
      const pxDist = distance2D(draftPoints[0], draftPoints[1]);
      setDraftPoints([]);
      if (pxDist > 5) {
        onCalibrationLineCompleted(pxDist);
      }
      return;
    }

    if (activeTool === "addViewport") {
      const box = getBoundingBox(draftPoints);
      onAddViewport({
        id: `vp-${Date.now()}`,
        name: `Detail Viewport (${viewports.length + 1})`,
        pageIndex,
        x: box.x,
        y: box.y,
        width: Math.max(80, box.width),
        height: Math.max(60, box.height),
        scale: {
          presetName: '1/2" = 1\'-0"',
          pixelsPerUnit: 36,
          unit: "ft-in",
          areaUnit: "sq ft",
          volumeUnit: "cu yd",
          precision: 2,
          calibrated: true,
        },
      });
      setDraftPoints([]);
      return;
    }

    const mk = createCompletedMarkup(draftPoints, activeTool);
    onAddAnnotation(mk);
    onSelectIds([mk.id]);
    setDraftPoints([]);
  }

  function finishMultiPointDraft(pointsToCommit: Point2D[]) {
    if (pointsToCommit.length < 2) {
      setDraftPoints([]);
      return;
    }

    if (activeTool === "defineSpace") {
      onAddSpace({
        id: `space-${Date.now()}`,
        name: `RM ${105 + spaces.length} - Custom Space`,
        pageIndex,
        points: pointsToCommit,
        color: "#06b6d4",
        opacity: 0.14,
      });
      setDraftPoints([]);
      return;
    }

    if (activeTool === "measureCutout") {
      const targetArea =
        annotations.find(
          (a) =>
            selectedIds.includes(a.id) &&
            (a.type === "measureArea" ||
              a.type === "measureVolume" ||
              a.type === "measureFloodFill")
        ) ||
        [...annotations]
          .reverse()
          .find(
            (a) =>
              a.pageIndex === pageIndex &&
              (a.type === "measureArea" ||
                a.type === "measureVolume" ||
                a.type === "measureFloodFill")
          );
      if (targetArea) {
        onUpdateAnnotation(targetArea.id, {
          cutouts: [...(targetArea.cutouts || []), pointsToCommit],
          modifiedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        });
      }
      setDraftPoints([]);
      return;
    }

    const mk = createCompletedMarkup(pointsToCommit, activeTool);
    onAddAnnotation(mk);
    onSelectIds([mk.id]);
    setDraftPoints([]);
  }

  function handleSvgDoubleClick() {
    if (MULTI_POINT_TOOLS.includes(activeTool) && draftPoints.length >= 2) {
      finishMultiPointDraft(draftPoints);
    }
  }

  // Create a markup (Highlight / Underline / StrikeOut) directly from selected PDF text spans
  function createMarkupFromSelectedText(toolType: "highlight" | "underline" | "strikeout") {
    const selectedSpans = pdfTextItems.filter((s) => selectedTextIds.includes(s.id));
    if (selectedSpans.length === 0) return;
    const minX = Math.min(...selectedSpans.map((s) => s.x));
    const minY = Math.min(...selectedSpans.map((s) => s.y));
    const maxX = Math.max(...selectedSpans.map((s) => s.x + s.width));
    const maxY = Math.max(...selectedSpans.map((s) => s.y + s.height));
    const combinedText = selectedSpans.map((s) => s.str).join(" ");

    const mk = createCompletedMarkup(
      [
        { x: minX, y: minY },
        { x: maxX, y: maxY },
      ],
      toolType
    );
    mk.comments = combinedText;
    mk.label = combinedText.slice(0, 32);
    onAddAnnotation(mk);
    onSelectIds([mk.id]);
    setSelectedTextIds([]);
    onNotify?.(`Created ${mk.subject} on "${combinedText.slice(0, 36)}".`);
  }

  const visibleLayerIds = useMemo(
    () => new Set(layers.filter((l) => l.visible).map((l) => l.id)),
    [layers]
  );
  const pageAnnotations = useMemo(
    () =>
      annotations.filter(
        (a) => a.pageIndex === pageIndex && visibleLayerIds.has(a.layerId)
      ),
    [annotations, pageIndex, visibleLayerIds]
  );
  const pageSpaces = useMemo(
    () => spaces.filter((s) => s.pageIndex === pageIndex),
    [spaces, pageIndex]
  );
  const pageViewports = useMemo(
    () => viewports.filter((v) => v.pageIndex === pageIndex),
    [viewports, pageIndex]
  );

  const canvasFilterStyle =
    colorMode === "monochrome"
      ? "grayscale(100%) contrast(115%)"
      : colorMode === "blueprint"
      ? "invert(92%) sepia(85%) saturate(350%) hue-rotate(175deg)"
      : colorMode === "night"
      ? "invert(90%) hue-rotate(180deg) contrast(105%)"
      : "none";

  const cursorClass =
    isPanning
      ? "cursor-grabbing"
      : activeTool === "pan" || spacePressed
      ? "cursor-grab"
      : activeTool === "selectText"
      ? "cursor-text"
      : activeTool === "zoom"
      ? "cursor-zoom-in"
      : activeTool === "select"
      ? "cursor-default"
      : "cursor-crosshair";

  const selectedTextSpans = useMemo(
    () => pdfTextItems.filter((s) => selectedTextIds.includes(s.id)),
    [pdfTextItems, selectedTextIds]
  );

  const editingMarkup = useMemo(
    () => pageAnnotations.find((a) => a.id === editingMarkupId) || null,
    [pageAnnotations, editingMarkupId]
  );

  return (
    <div
      ref={containerRef}
      onClick={() => {
        if (contextMenu) setContextMenu(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (activeTool === "zoom") return;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = (e.clientX - rect.left) / zoom;
        const y = (e.clientY - rect.top) / zoom;
        setContextMenu({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          pagePt: { x, y },
        });
      }}
      className="relative inline-block shadow-[0_3px_12px_rgba(0,0,0,0.55)] border border-[#000000] bg-white will-change-transform"
      style={{
        width: pageDimensions.width * zoom,
        height: pageDimensions.height * zoom,
        transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0)`,
      }}
    >
      {/* Right-Click Context Menu for Copy / Cut / Paste / Duplicate / Delete */}
      {contextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute z-40 min-w-[175px] py-1 shadow-2xl text-[12px]"
          style={{
            left: Math.min(pageDimensions.width * zoom - 180, Math.max(4, contextMenu.x)),
            top: Math.min(pageDimensions.height * zoom - 150, Math.max(4, contextMenu.y)),
            backgroundColor: "#3E3E3E",
            border: "1px solid #000000",
            color: "#FFFFFF",
          }}
        >
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              onCopySelected?.();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
          >
            <span>Copy</span>
            <span className="text-[11px] text-[#CCCCCC]">Ctrl+C</span>
          </button>
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              onCutSelected?.();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
          >
            <span>Cut</span>
            <span className="text-[11px] text-[#CCCCCC]">Ctrl+X</span>
          </button>
          <button
            disabled={!hasClipboard}
            onClick={() => {
              onPasteClipboard?.(contextMenu.pagePt);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
          >
            <span>Paste</span>
            <span className="text-[11px] text-[#CCCCCC]">Ctrl+V</span>
          </button>
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              onDuplicateSelected?.();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#1F608C] disabled:opacity-40"
          >
            <span>Duplicate</span>
            <span className="text-[11px] text-[#CCCCCC]">Ctrl+D</span>
          </button>
          <div className="my-1 border-t border-[#4E4E4E]" />
          <button
            disabled={selectedIds.length === 0}
            onClick={() => {
              onDeleteSelected?.();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#C1282A] disabled:opacity-40"
          >
            <span>Delete</span>
            <span className="text-[11px] text-[#CCCCCC]">Del</span>
          </button>
        </div>
      )}
      {/* Base PDF Page Canvas — scaled via GPU hardware CSS width/height for 0ms 120fps zoom */}
      <canvas
        ref={baseCanvasRef}
        className="block pointer-events-none w-full h-full"
        style={{
          width: pageDimensions.width * zoom,
          height: pageDimensions.height * zoom,
          filter: canvasFilterStyle,
        }}
      />

      {/* Document Compare / Overlay Pages Canvas */}
      <canvas
        ref={overlayCanvasRef}
        className="absolute inset-0 pointer-events-none transition-opacity"
        style={{
          width: pageDimensions.width * zoom,
          height: pageDimensions.height * zoom,
          opacity: overlayEnabled ? overlayOpacity : 0,
          mixBlendMode: "multiply",
        }}
      />

      {/* Floating Quick-Action Bar when PDF Text is selected with the "Select Text" tool */}
      {selectedTextSpans.length > 0 && (
        <div
          className="absolute z-30 flex items-center gap-1 px-2 py-1 rounded shadow-xl text-[11px]"
          style={{
            left: Math.max(8, Math.min(...selectedTextSpans.map((s) => s.x)) * zoom),
            top: Math.max(8, Math.min(...selectedTextSpans.map((s) => s.y)) * zoom - 34),
            backgroundColor: "#2E2E2E",
            border: "1px solid #0083DB",
            color: "#FFFFFF",
          }}
        >
          <button
            onClick={() => {
              const text = selectedTextSpans.map((s) => s.str).join(" ");
              navigator.clipboard?.writeText(text).catch(() => {});
              onNotify?.(`Copied "${text.slice(0, 48)}" to clipboard.`);
            }}
            className="px-1.5 py-0.5 hover:bg-[#1F608C] rounded font-medium"
          >
            Copy Text (Ctrl+C)
          </button>
          <div className="w-[1px] h-3.5 bg-[#4E4E4E]" />
          <button
            onClick={() => createMarkupFromSelectedText("highlight")}
            className="px-1.5 py-0.5 hover:bg-[#1F608C] rounded text-[#facc15]"
          >
            Highlight
          </button>
          <button
            onClick={() => createMarkupFromSelectedText("underline")}
            className="px-1.5 py-0.5 hover:bg-[#1F608C] rounded text-[#4ade80]"
          >
            Underline
          </button>
          <button
            onClick={() => createMarkupFromSelectedText("strikeout")}
            className="px-1.5 py-0.5 hover:bg-[#1F608C] rounded text-[#f87171]"
          >
            StrikeOut
          </button>
        </div>
      )}

      {/* Inline Double-Click Text Editor for Markups */}
      {editingMarkup && (
        <div
          className="absolute z-30 p-1.5 shadow-xl flex items-center gap-1"
          style={{
            left: getBoundingBox(editingMarkup.points).x * zoom,
            top: Math.max(4, getBoundingBox(editingMarkup.points).y * zoom - 36),
            backgroundColor: "#2E2E2E",
            border: "1px solid #0083DB",
          }}
        >
          <input
            type="text"
            autoFocus
            value={editingTextValue}
            onChange={(e) => setEditingTextValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onUpdateAnnotation(editingMarkup.id, {
                  label: editingTextValue,
                  comments: editingTextValue,
                });
                setEditingMarkupId(null);
              } else if (e.key === "Escape") {
                setEditingMarkupId(null);
              }
            }}
            className="pf-input w-56 text-[12px]"
          />
          <button
            onClick={() => {
              onUpdateAnnotation(editingMarkup.id, {
                label: editingTextValue,
                comments: editingTextValue,
              });
              setEditingMarkupId(null);
            }}
            className="pf-btn pf-btn-primary text-[11px]"
          >
            OK
          </button>
        </div>
      )}

      {/* Interactive Vector Markup & Takeoff SVG Layer */}
      <svg
        viewBox={`0 0 ${pageDimensions.width} ${pageDimensions.height}`}
        className={`absolute inset-0 w-full h-full ${cursorClass}`}
        onMouseDown={handleSvgMouseDown}
        onMouseMove={handleSvgMouseMove}
        onMouseUp={handleSvgMouseUp}
        onDoubleClick={handleSvgDoubleClick}
      >
        <defs>
          {/* Vector Hatch Patterns */}
          <pattern
            id="hatch-Diagonal"
            width="10"
            height="10"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="10" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.55" />
          </pattern>
          <pattern
            id="hatch-Crosshatch"
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 0 0 L 10 10 M 10 0 L 0 10" stroke="#f87171" strokeWidth="1.2" strokeOpacity="0.5" />
          </pattern>
          <pattern
            id="hatch-Concrete"
            width="16"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="3" cy="4" r="1.2" fill="#38bdf8" fillOpacity="0.6" />
            <circle cx="11" cy="12" r="1.5" fill="#38bdf8" fillOpacity="0.6" />
            <polygon points="8,3 11,6 6,7" fill="#38bdf8" fillOpacity="0.45" />
          </pattern>
          <pattern
            id="hatch-Brick"
            width="16"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 0 0 H 16 M 0 4 H 16 M 4 0 V 4 M 12 4 V 8" stroke="#fb923c" strokeWidth="1" strokeOpacity="0.5" />
          </pattern>

          {/* Line Ending Markers */}
          <marker
            id="arrow-ClosedArrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
          </marker>
          <marker
            id="arrow-Slash"
            viewBox="0 0 10 10"
            refX="5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <line x1="2" y1="9" x2="8" y2="1" stroke="#00a3e0" strokeWidth="2" />
          </marker>
        </defs>

        {/* Highlighted PDF Vector Text Spans when using Select Text (selectText) tool */}
        {activeTool === "selectText" &&
          pdfTextItems.map((span) => {
            const isSel = selectedTextIds.includes(span.id);
            return (
              <rect
                key={span.id}
                x={span.x}
                y={span.y}
                width={span.width}
                height={span.height}
                fill={isSel ? "#0083DB" : "transparent"}
                fillOpacity={isSel ? 0.35 : 0}
                stroke={isSel ? "#0083DB" : "transparent"}
                strokeWidth={0.7}
                className="cursor-text hover:fill-[#0083DB]/15"
                onMouseDown={(ev) => {
                  ev.stopPropagation();
                  setSelectedTextIds((prev) =>
                    ev.shiftKey
                      ? prev.includes(span.id)
                        ? prev.filter((i) => i !== span.id)
                        : [...prev, span.id]
                      : [span.id]
                  );
                }}
              />
            );
          })}

        {/* Spaces Layer (PDFSpaceModel) */}
        {showSpaces &&
          pageSpaces.map((sp) => {
            const c = polygonCentroid(sp.points);
            return (
              <g key={sp.id} className="pointer-events-none">
                <polygon
                  points={sp.points.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill={sp.color}
                  fillOpacity={sp.opacity}
                  stroke={sp.color}
                  strokeWidth={1.5}
                  strokeDasharray="5,3"
                />
                <rect
                  x={c.x - 58}
                  y={c.y - 26}
                  width={116}
                  height={16}
                  rx={3}
                  fill="#0f172a"
                  fillOpacity={0.82}
                  stroke={sp.color}
                  strokeWidth={0.8}
                />
                <text
                  x={c.x}
                  y={c.y - 15}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize={8.5}
                  fontWeight={600}
                >
                  {sp.name}
                </text>
              </g>
            );
          })}

        {/* Scale Viewports Layer (PDFViewportModel) */}
        {pageViewports.map((vp) => (
          <g key={vp.id} className="pointer-events-none">
            <rect
              x={vp.x}
              y={vp.y}
              width={vp.width}
              height={vp.height}
              fill="#0284c7"
              fillOpacity={0.05}
              stroke="#0284c7"
              strokeWidth={1.4}
              strokeDasharray="6,4"
            />
            <rect
              x={vp.x + 4}
              y={vp.y + 4}
              width={165}
              height={16}
              rx={2}
              fill="#0369a1"
            />
            <text
              x={vp.x + 8}
              y={vp.y + 15}
              fill="#ffffff"
              fontSize={8.5}
              fontWeight={700}
            >
              VP: {vp.name} ({vp.scale.presetName})
            </text>
          </g>
        ))}

        {/* Markups & Measurements Layer */}
        {pageAnnotations.map((ann) => {
          const isSelected = selectedIds.includes(ann.id);
          const metrics = computeAnnotationMeasurements(ann, pageScale, viewports);
          const effectiveScale = resolveEffectiveScale(ann, pageScale, viewports);
          const box = getBoundingBox(ann.points);
          const centroid = polygonCentroid(ann.points);

          const dashArray =
            ann.lineStyle === "Dashed"
              ? "8,5"
              : ann.lineStyle === "DashDot"
              ? "9,4,2,4"
              : ann.lineStyle === "Dotted"
              ? "2,4"
              : undefined;

          const handleShapeMouseDown = (e: React.MouseEvent) => {
            if (e.button === 1 || activeTool === "pan" || spacePressed) return;
            e.stopPropagation();
            if (activeTool === "select") {
              if (e.shiftKey) {
                onSelectIds(
                  isSelected
                    ? selectedIds.filter((id) => id !== ann.id)
                    : [...selectedIds, ann.id]
                );
              } else {
                onSelectIds([ann.id]);
              }
              if (!ann.locked) {
                setDraggingAnnotationId(ann.id);
                setDragStartPt(toPagePoint(e));
              }
            }
          };

          const handleShapeDoubleClick = (e: React.MouseEvent) => {
            e.stopPropagation();
            if (!ann.locked) {
              setEditingMarkupId(ann.id);
              setEditingTextValue(ann.comments || ann.label || ann.subject);
            }
          };

          const fillUrl =
            ann.hatchPattern && ann.hatchPattern !== "None"
              ? `url(#hatch-${ann.hatchPattern})`
              : ann.fillColor;

          return (
            <g
              key={ann.id}
              onMouseDown={handleShapeMouseDown}
              onDoubleClick={handleShapeDoubleClick}
              className={activeTool === "select" ? "cursor-move" : ""}
            >
              {/* Render by AnnotationTypeEnum */}
              {(ann.type === "rectangle" ||
                ann.type === "highlight" ||
                ann.type === "redaction" ||
                ann.type === "textBox" ||
                ann.type === "typewriter") && (
                <g>
                  <rect
                    x={box.x}
                    y={box.y}
                    width={Math.max(8, box.width)}
                    height={Math.max(8, box.height)}
                    stroke={ann.strokeColor}
                    strokeWidth={ann.type === "typewriter" ? 0 : ann.lineWidth}
                    strokeOpacity={ann.strokeOpacity}
                    strokeDasharray={dashArray}
                    fill={fillUrl}
                    fillOpacity={ann.fillOpacity}
                  />
                  {(ann.comments || ann.label) && ann.type !== "highlight" && (
                    <text
                      x={box.x + 8}
                      y={box.y + Math.min(22, box.height / 2 + 5)}
                      fill={ann.textColor || ann.strokeColor}
                      fontSize={ann.fontSize || 12}
                      fontWeight={ann.bold ? 700 : 400}
                      fontStyle={ann.italic ? "italic" : "normal"}
                    >
                      {ann.comments || ann.label}
                    </text>
                  )}
                </g>
              )}

              {/* Underline / StrikeOut / Squiggly Text Markups */}
              {(ann.type === "underline" ||
                ann.type === "strikeout" ||
                ann.type === "squiggly") && (
                <line
                  x1={box.x}
                  y1={
                    ann.type === "strikeout"
                      ? box.y + box.height / 2
                      : box.y + box.height
                  }
                  x2={box.x + Math.max(12, box.width)}
                  y2={
                    ann.type === "strikeout"
                      ? box.y + box.height / 2
                      : box.y + box.height
                  }
                  stroke={ann.strokeColor}
                  strokeWidth={2}
                  strokeDasharray={ann.type === "squiggly" ? "3,2" : undefined}
                />
              )}

              {ann.type === "ellipse" && (
                <ellipse
                  cx={box.centerX}
                  cy={box.centerY}
                  rx={Math.max(4, box.width / 2)}
                  ry={Math.max(4, box.height / 2)}
                  stroke={ann.strokeColor}
                  strokeWidth={ann.lineWidth}
                  strokeOpacity={ann.strokeOpacity}
                  strokeDasharray={dashArray}
                  fill={fillUrl}
                  fillOpacity={ann.fillOpacity}
                />
              )}

              {(ann.type === "cloud" || ann.type === "cloudCallout") && (
                <g>
                  <path
                    d={buildCloudSvgPath(
                      ann.points.length === 2
                        ? [
                            { x: box.x, y: box.y },
                            { x: box.x + box.width, y: box.y },
                            { x: box.x + box.width, y: box.y + box.height },
                            { x: box.x, y: box.y + box.height },
                          ]
                        : ann.points,
                      ann.cloudArcSize || 13,
                      ann.cloudInverted
                    )}
                    stroke={ann.strokeColor}
                    strokeWidth={ann.lineWidth}
                    strokeOpacity={ann.strokeOpacity}
                    fill={ann.fillColor}
                    fillOpacity={ann.fillOpacity}
                  />
                  {ann.type === "cloudCallout" && (
                    <g>
                      {(() => {
                        const lp = ann.leaderPoint || { x: box.x + box.width, y: box.centerY };
                        const kp = ann.kneePoint || { x: lp.x + 42, y: lp.y - 32 };
                        const ldx = lp.x - kp.x;
                        const ldy = lp.y - kp.y;
                        const lLen = Math.max(1, Math.hypot(ldx, ldy));
                        const lux = ldx / lLen;
                        const luy = ldy / lLen;
                        const lnx = -luy;
                        const lny = lux;
                        return (
                          <>
                            <polyline
                              points={`${lp.x},${lp.y} ${kp.x},${kp.y} ${kp.x + 18},${kp.y}`}
                              fill="none"
                              stroke={ann.strokeColor}
                              strokeWidth={ann.lineWidth}
                            />
                            <polygon
                              points={`${lp.x},${lp.y} ${lp.x - lux * 8 + lnx * 3},${lp.y - luy * 8 + lny * 3} ${lp.x - lux * 8 - lnx * 3},${lp.y - luy * 8 - lny * 3}`}
                              fill={ann.strokeColor}
                            />
                            <rect
                              x={kp.x + 18}
                              y={kp.y - 18}
                              width={175}
                              height={36}
                              fill="#ffffff"
                              fillOpacity={0.96}
                              stroke={ann.strokeColor}
                              strokeWidth={1.5}
                            />
                            <text
                              x={kp.x + 24}
                              y={kp.y - 3}
                              fill={ann.strokeColor}
                              fontSize={10}
                              fontWeight={700}
                            >
                              {ann.label || "RFI Cloud Callout"}
                            </text>
                            <text
                              x={kp.x + 24}
                              y={kp.y + 11}
                              fill={ann.strokeColor}
                              fontSize={8.5}
                            >
                              {(ann.comments || "").slice(0, 30)}
                            </text>
                          </>
                        );
                      })()}
                    </g>
                  )}
                </g>
              )}

              {ann.type === "callout" && ann.points.length >= 2 && (
                <g>
                  {(() => {
                    const pStart = ann.points[0];
                    const pBox = ann.points[1];
                    const knee = ann.kneePoint || {
                      x: (pStart.x + pBox.x) / 2,
                      y: pBox.y,
                    };
                    const ldx = pStart.x - knee.x;
                    const ldy = pStart.y - knee.y;
                    const lLen = Math.max(1, Math.hypot(ldx, ldy));
                    const lux = ldx / lLen;
                    const luy = ldy / lLen;
                    const lnx = -luy;
                    const lny = lux;
                    return (
                      <>
                        <polyline
                          points={`${pStart.x},${pStart.y} ${knee.x},${knee.y} ${pBox.x},${pBox.y}`}
                          fill="none"
                          stroke={ann.strokeColor}
                          strokeWidth={ann.lineWidth}
                        />
                        <polygon
                          points={`${pStart.x},${pStart.y} ${pStart.x - lux * 9 + lnx * 3.2},${pStart.y - luy * 9 + lny * 3.2} ${pStart.x - lux * 9 - lnx * 3.2},${pStart.y - luy * 9 - lny * 3.2}`}
                          fill={ann.strokeColor}
                        />
                        <rect
                          x={pBox.x}
                          y={pBox.y - 18}
                          width={170}
                          height={36}
                          fill="#ffffff"
                          fillOpacity={0.96}
                          stroke={ann.strokeColor}
                          strokeWidth={1.5}
                        />
                        <text
                          x={pBox.x + 7}
                          y={pBox.y - 3}
                          fill={ann.strokeColor}
                          fontSize={10}
                          fontWeight={700}
                        >
                          {ann.label || ann.subject}
                        </text>
                        <text
                          x={pBox.x + 7}
                          y={pBox.y + 10}
                          fill={ann.strokeColor}
                          fontSize={8.5}
                        >
                          {(ann.comments || "").slice(0, 28)}
                        </text>
                      </>
                    );
                  })()}
                </g>
              )}

              {ann.type === "note" && ann.points[0] && (
                <g>
                  <rect
                    x={ann.points[0].x}
                    y={ann.points[0].y}
                    width={24}
                    height={24}
                    rx={3}
                    fill={ann.strokeColor}
                    stroke="#ffffff"
                    strokeWidth={1.2}
                  />
                  <text
                    x={ann.points[0].x + 12}
                    y={ann.points[0].y + 16}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={11}
                    fontWeight={700}
                  >
                    ★
                  </text>
                  {ann.comments && (
                    <text
                      x={ann.points[0].x + 30}
                      y={ann.points[0].y + 16}
                      fill={ann.strokeColor}
                      fontSize={10}
                      fontWeight={600}
                      style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: 3 }}
                    >
                      {ann.label || ann.comments.slice(0, 24)}
                    </text>
                  )}
                </g>
              )}

              {ann.type === "stamp" && ann.points[0] && (
                <g>
                  {(() => {
                    const w = Math.max(185, box.width);
                    const h = Math.max(58, box.height);
                    const sc = ann.stampConfig;
                    const dateStr = ann.createdAt.slice(0, 10);
                    const sub = (sc?.subtitle || "BY &[User] • &[Date]")
                      .replace("&[User]", ann.author)
                      .replace("&[Date]", dateStr)
                      .replace("&[Time]", ann.createdAt.slice(11, 16));
                    return (
                      <>
                        <rect
                          x={box.x}
                          y={box.y}
                          width={w}
                          height={h}
                          rx={6}
                          fill={ann.fillColor}
                          fillOpacity={0.12}
                          stroke={ann.strokeColor}
                          strokeWidth={2.6}
                        />
                        <rect
                          x={box.x + 4}
                          y={box.y + 4}
                          width={w - 8}
                          height={h - 8}
                          rx={4}
                          fill="none"
                          stroke={ann.strokeColor}
                          strokeWidth={1}
                        />
                        <text
                          x={box.x + w / 2}
                          y={box.y + 26}
                          textAnchor="middle"
                          fill={ann.strokeColor}
                          fontSize={13}
                          fontWeight={800}
                          letterSpacing={1.2}
                        >
                          {sc?.title || ann.label || "APPROVED"}
                        </text>
                        <text
                          x={box.x + w / 2}
                          y={box.y + 44}
                          textAnchor="middle"
                          fill={ann.strokeColor}
                          fontSize={8.5}
                          fontWeight={600}
                        >
                          {sub}
                        </text>
                      </>
                    );
                  })()}
                </g>
              )}

              {/* Area / Volume / Flood Fill / Polygon — CAD Takeoff Appearance */}
              {(ann.type === "polygon" ||
                ann.type === "measureArea" ||
                ann.type === "measureVolume" ||
                ann.type === "measureFloodFill") && (
                <g>
                  <path
                    fillRule="evenodd"
                    d={[
                      `M ${ann.points.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`,
                      ...(ann.cutouts || []).map(
                        (cut) => `M ${cut.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`
                      ),
                    ].join(" ")}
                    fill={ann.fillColor}
                    fillOpacity={ann.fillOpacity}
                    stroke={ann.strokeColor}
                    strokeWidth={ann.lineWidth}
                    strokeDasharray={dashArray}
                  />
                  {ann.hatchPattern && ann.hatchPattern !== "None" && (
                    <path
                      fillRule="evenodd"
                      d={[
                        `M ${ann.points.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`,
                        ...(ann.cutouts || []).map(
                          (cut) => `M ${cut.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`
                        ),
                      ].join(" ")}
                      fill={fillUrl}
                      fillOpacity={0.45}
                    />
                  )}
                  {ann.showSegments &&
                    ann.points.map((p1, idx) => {
                      const p2 = ann.points[(idx + 1) % ann.points.length];
                      const segPx = distance2D(p1, p2);
                      if (segPx < 35) return null;
                      const segVal = segPx / effectiveScale.pixelsPerUnit;
                      const mx = (p1.x + p2.x) / 2;
                      const my = (p1.y + p2.y) / 2;
                      const rawDeg = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
                      const textAngle =
                        rawDeg > 90 ? rawDeg - 180 : rawDeg < -90 ? rawDeg + 180 : rawDeg;
                      return (
                        <g key={idx} transform={`translate(${mx}, ${my}) rotate(${textAngle})`}>
                          <text
                            x={0}
                            y={-4}
                            textAnchor="middle"
                            fill={ann.strokeColor}
                            fontSize={9.5}
                            fontWeight={600}
                            fontFamily="Roboto, Arial, sans-serif"
                            style={{
                              paintOrder: "stroke",
                              stroke: "#ffffff",
                              strokeWidth: 3.5,
                              strokeLinejoin: "round",
                            }}
                          >
                            {formatLengthValue(segVal, effectiveScale.unit, 1)}
                          </text>
                        </g>
                      );
                    })}
                  {ann.showCaption !== false && ann.type !== "polygon" && (
                    <g>
                      {ann.label ? (
                        <>
                          <text
                            x={centroid.x}
                            y={centroid.y - 3}
                            textAnchor="middle"
                            fill={ann.strokeColor}
                            fontSize={10.5}
                            fontWeight={700}
                            fontFamily="Roboto, Arial, sans-serif"
                            style={{
                              paintOrder: "stroke",
                              stroke: "#ffffff",
                              strokeWidth: 4,
                              strokeLinejoin: "round",
                            }}
                          >
                            {ann.label}
                          </text>
                          <text
                            x={centroid.x}
                            y={centroid.y + 11}
                            textAnchor="middle"
                            fill={ann.strokeColor}
                            fontSize={11}
                            fontWeight={700}
                            fontFamily="Roboto, Arial, sans-serif"
                            style={{
                              paintOrder: "stroke",
                              stroke: "#ffffff",
                              strokeWidth: 4,
                              strokeLinejoin: "round",
                            }}
                          >
                            {metrics.displayLabel}
                          </text>
                        </>
                      ) : (
                        <text
                          x={centroid.x}
                          y={centroid.y + 4}
                          textAnchor="middle"
                          fill={ann.strokeColor}
                          fontSize={11}
                          fontWeight={700}
                          fontFamily="Roboto, Arial, sans-serif"
                          style={{
                            paintOrder: "stroke",
                            stroke: "#ffffff",
                            strokeWidth: 4,
                            strokeLinejoin: "round",
                          }}
                        >
                          {metrics.displayLabel}
                        </text>
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* Length Measurement — CAD Dimension Line */}
              {ann.type === "measureLength" && ann.points.length >= 2 && (
                <g>
                  {renderCadDimensionLine(
                    ann.points[0],
                    ann.points[ann.points.length - 1],
                    ann.strokeColor,
                    ann.lineWidth,
                    ann.showCaption !== false
                      ? ann.label
                        ? `${ann.label}: ${metrics.displayLabel}`
                        : metrics.displayLabel
                      : "",
                    ann.endEnding || "ClosedArrow",
                    dashArray
                  )}
                </g>
              )}

              {/* Lines, Arrows, Polylines, Polylength, Perimeter, Freehand Pen */}
              {(ann.type === "line" ||
                ann.type === "arrow" ||
                ann.type === "polyline" ||
                ann.type === "pen" ||
                ann.type === "measurePolylength" ||
                ann.type === "measurePerimeter") && (
                <g>
                  <polyline
                    points={ann.points.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke={ann.strokeColor}
                    strokeWidth={ann.lineWidth}
                    strokeOpacity={ann.strokeOpacity}
                    strokeDasharray={dashArray}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Arrowhead for Leader Arrow or Line with ClosedArrow */}
                  {(ann.type === "arrow" || ann.endEnding === "ClosedArrow") &&
                    ann.points.length >= 2 &&
                    (() => {
                      const pStart = ann.points[ann.points.length - 2];
                      const pEnd = ann.points[ann.points.length - 1];
                      const dx = pEnd.x - pStart.x;
                      const dy = pEnd.y - pStart.y;
                      const len = Math.hypot(dx, dy);
                      if (len < 2) return null;
                      const ux = dx / len;
                      const uy = dy / len;
                      const nx = -uy;
                      const ny = ux;
                      const aLen = Math.min(9.5, len * 0.35);
                      const aHalf = Math.min(3.4, len * 0.14);
                      return (
                        <polygon
                          points={`${pEnd.x},${pEnd.y} ${pEnd.x - ux * aLen + nx * aHalf},${pEnd.y - uy * aLen + ny * aHalf} ${pEnd.x - ux * aLen - nx * aHalf},${pEnd.y - uy * aLen - ny * aHalf}`}
                          fill={ann.strokeColor}
                        />
                      );
                    })()}
                  {(ann.type === "measurePolylength" ||
                    ann.type === "measurePerimeter") &&
                    ann.points.map((pt, i) => (
                      <circle
                        key={i}
                        cx={pt.x}
                        cy={pt.y}
                        r={2.4}
                        fill={ann.strokeColor}
                      />
                    ))}
                  {ann.showSegments &&
                    (ann.type === "measurePolylength" || ann.type === "measurePerimeter") &&
                    ann.points.slice(0, -1).map((p1, idx) => {
                      const p2 = ann.points[idx + 1];
                      const segPx = distance2D(p1, p2);
                      if (segPx < 25) return null;
                      const segVal = segPx / effectiveScale.pixelsPerUnit;
                      const mx = (p1.x + p2.x) / 2;
                      const my = (p1.y + p2.y) / 2;
                      const rawDeg = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
                      const textAngle =
                        rawDeg > 90 ? rawDeg - 180 : rawDeg < -90 ? rawDeg + 180 : rawDeg;
                      return (
                        <g key={idx} transform={`translate(${mx}, ${my}) rotate(${textAngle})`}>
                          <text
                            x={0}
                            y={-5}
                            textAnchor="middle"
                            fill={ann.strokeColor}
                            fontSize={10}
                            fontWeight={600}
                            fontFamily="Roboto, Arial, sans-serif"
                            style={{
                              paintOrder: "stroke",
                              stroke: "#ffffff",
                              strokeWidth: 3.5,
                              strokeLinejoin: "round",
                            }}
                          >
                            {formatLengthValue(segVal, effectiveScale.unit, 1)}
                          </text>
                        </g>
                      );
                    })}
                  {metrics.displayLabel && ann.showCaption !== false && (
                    <text
                      x={centroid.x}
                      y={centroid.y - 12}
                      textAnchor="middle"
                      fill={ann.strokeColor}
                      fontSize={11}
                      fontWeight={700}
                      fontFamily="Roboto, Arial, sans-serif"
                      style={{
                        paintOrder: "stroke",
                        stroke: "#ffffff",
                        strokeWidth: 4,
                        strokeLinejoin: "round",
                      }}
                    >
                      {ann.label ? `${ann.label}: ${metrics.displayLabel}` : metrics.displayLabel}
                    </text>
                  )}
                </g>
              )}

              {/* Count Measurement */}
              {ann.type === "measureCount" && (
                <g>
                  {ann.points.map((pt, idx) => (
                    <g key={idx}>
                      {ann.countStyle === "Square" ? (
                        <rect
                          x={pt.x - 10}
                          y={pt.y - 10}
                          width={20}
                          height={20}
                          rx={3}
                          fill={ann.fillColor}
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      ) : ann.countStyle === "Diamond" ? (
                        <polygon
                          points={`${pt.x},${pt.y - 12} ${pt.x + 12},${pt.y} ${pt.x},${pt.y + 12} ${pt.x - 12},${pt.y}`}
                          fill={ann.fillColor}
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={10.5}
                          fill={ann.fillColor}
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      )}
                      <text
                        x={pt.x}
                        y={pt.y + 3.5}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={9.5}
                        fontWeight={800}
                      >
                        {idx + 1}
                      </text>
                    </g>
                  ))}
                </g>
              )}

              {/* Angle Measurement — CAD Angle Arc & Readout */}
              {ann.type === "measureAngle" && ann.points.length >= 3 && (
                <g>
                  <polyline
                    points={ann.points.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke={ann.strokeColor}
                    strokeWidth={ann.lineWidth}
                  />
                  <circle
                    cx={ann.points[1].x}
                    cy={ann.points[1].y}
                    r={20}
                    fill="none"
                    stroke={ann.strokeColor}
                    strokeWidth={1.2}
                    strokeDasharray="3,2"
                  />
                  <text
                    x={ann.points[1].x + 25}
                    y={ann.points[1].y - 5}
                    fill={ann.strokeColor}
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="Roboto, Arial, sans-serif"
                    style={{
                      paintOrder: "stroke",
                      stroke: "#ffffff",
                      strokeWidth: 4,
                      strokeLinejoin: "round",
                    }}
                  >
                    {metrics.displayLabel}
                  </text>
                </g>
              )}

              {/* Radius & Diameter Measurement — CAD Circle & Dimension Line */}
              {(ann.type === "measureRadius" || ann.type === "measureDiameter") &&
                ann.points.length >= 2 && (
                  <g>
                    {(() => {
                      let center = ann.points[0];
                      let rPx = distance2D(ann.points[0], ann.points[1]);
                      if (ann.points.length >= 3) {
                        const c3 = circleFromThreePoints(
                          ann.points[0],
                          ann.points[1],
                          ann.points[2]
                        );
                        if (c3) {
                          center = c3.center;
                          rPx = c3.radius;
                        }
                      }
                      const pEdge = ann.points[1];
                      const dx = pEdge.x - center.x;
                      const dy = pEdge.y - center.y;
                      const len = Math.max(1, Math.hypot(dx, dy));
                      const ux = dx / len;
                      const uy = dy / len;
                      const nx = -uy;
                      const ny = ux;
                      const oppEdge = {
                        x: center.x - ux * rPx,
                        y: center.y - uy * rPx,
                      };
                      const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
                      const textAngle =
                        rawDeg > 90 ? rawDeg - 180 : rawDeg < -90 ? rawDeg + 180 : rawDeg;
                      const labelPos =
                        ann.type === "measureDiameter"
                          ? center
                          : { x: (center.x + pEdge.x) / 2, y: (center.y + pEdge.y) / 2 };

                      return (
                        <>
                          <circle
                            cx={center.x}
                            cy={center.y}
                            r={rPx}
                            fill={ann.fillColor}
                            fillOpacity={ann.fillOpacity || 0}
                            stroke={ann.strokeColor}
                            strokeWidth={ann.lineWidth}
                          />
                          {/* Center Crosshair (+) */}
                          <line
                            x1={center.x - 4}
                            y1={center.y}
                            x2={center.x + 4}
                            y2={center.y}
                            stroke={ann.strokeColor}
                            strokeWidth={1.2}
                          />
                          <line
                            x1={center.x}
                            y1={center.y - 4}
                            x2={center.x}
                            y2={center.y + 4}
                            stroke={ann.strokeColor}
                            strokeWidth={1.2}
                          />
                          {/* Radial or Diametric Dimension Line with Arrowheads */}
                          <line
                            x1={ann.type === "measureDiameter" ? oppEdge.x : center.x}
                            y1={ann.type === "measureDiameter" ? oppEdge.y : center.y}
                            x2={pEdge.x}
                            y2={pEdge.y}
                            stroke={ann.strokeColor}
                            strokeWidth={ann.lineWidth}
                          />
                          <polygon
                            points={`${pEdge.x},${pEdge.y} ${pEdge.x - ux * 8.5 + nx * 3},${pEdge.y - uy * 8.5 + ny * 3} ${pEdge.x - ux * 8.5 - nx * 3},${pEdge.y - uy * 8.5 - ny * 3}`}
                            fill={ann.strokeColor}
                          />
                          {ann.type === "measureDiameter" && (
                            <polygon
                              points={`${oppEdge.x},${oppEdge.y} ${oppEdge.x + ux * 8.5 + nx * 3},${oppEdge.y + uy * 8.5 + ny * 3} ${oppEdge.x + ux * 8.5 - nx * 3},${oppEdge.y + uy * 8.5 - ny * 3}`}
                              fill={ann.strokeColor}
                            />
                          )}
                          <g transform={`translate(${labelPos.x}, ${labelPos.y}) rotate(${textAngle})`}>
                            <text
                              x={0}
                              y={-5}
                              textAnchor="middle"
                              fill={ann.strokeColor}
                              fontSize={11}
                              fontWeight={600}
                              fontFamily="Roboto, Arial, sans-serif"
                              style={{
                                paintOrder: "stroke",
                                stroke: "#ffffff",
                                strokeWidth: 4,
                                strokeLinejoin: "round",
                              }}
                            >
                              {metrics.displayLabel}
                            </text>
                          </g>
                        </>
                      );
                    })()}
                  </g>
                )}

              {/* Selection Bounding Box & Interactive 8-Handle Rectangular / Vertex Control Handles */}
              {isSelected && (
                <g>
                  <rect
                    x={box.x - 4}
                    y={box.y - 4}
                    width={box.width + 8}
                    height={box.height + 8}
                    fill="none"
                    stroke="#0083DB"
                    strokeWidth={1.3}
                    strokeDasharray="4,3"
                  />
                  {!ann.locked &&
                    (BOX_SHAPE_TOOLS.has(ann.type) && ann.points.length === 2
                      ? (
                          [
                            { id: "nw" as BoxResizeHandle, x: box.x, y: box.y, cur: "cursor-nwse-resize" },
                            { id: "n" as BoxResizeHandle, x: box.x + box.width / 2, y: box.y, cur: "cursor-ns-resize" },
                            { id: "ne" as BoxResizeHandle, x: box.x + box.width, y: box.y, cur: "cursor-nesw-resize" },
                            { id: "e" as BoxResizeHandle, x: box.x + box.width, y: box.y + box.height / 2, cur: "cursor-ew-resize" },
                            { id: "se" as BoxResizeHandle, x: box.x + box.width, y: box.y + box.height, cur: "cursor-nwse-resize" },
                            { id: "s" as BoxResizeHandle, x: box.x + box.width / 2, y: box.y + box.height, cur: "cursor-ns-resize" },
                            { id: "sw" as BoxResizeHandle, x: box.x, y: box.y + box.height, cur: "cursor-nesw-resize" },
                            { id: "w" as BoxResizeHandle, x: box.x, y: box.y + box.height / 2, cur: "cursor-ew-resize" },
                          ] as const
                        ).map((h) => (
                          <rect
                            key={h.id}
                            x={h.x - 4.5}
                            y={h.y - 4.5}
                            width={9}
                            height={9}
                            fill="#ffffff"
                            stroke="#0083DB"
                            strokeWidth={2}
                            className={h.cur}
                            onMouseDown={(ev) => {
                              ev.stopPropagation();
                              setDraggingBoxHandle({
                                annId: ann.id,
                                handle: h.id,
                                initialBox: {
                                  x: box.x,
                                  y: box.y,
                                  width: Math.max(8, box.width),
                                  height: Math.max(8, box.height),
                                },
                              });
                            }}
                          />
                        ))
                      : ann.points.map((pt, vIdx) => (
                          <rect
                            key={vIdx}
                            x={pt.x - 4.5}
                            y={pt.y - 4.5}
                            width={9}
                            height={9}
                            fill="#ffffff"
                            stroke="#0083DB"
                            strokeWidth={2}
                            className="cursor-pointer"
                            onMouseDown={(ev) => {
                              ev.stopPropagation();
                              setDraggingVertex({ annId: ann.id, vertexIndex: vIdx });
                            }}
                          />
                        )))}
                </g>
              )}
            </g>
          );
        })}

        {/* Marquee Box (Rubber-band Select, Zoom Window, or Select Text) */}
        {marqueeBox && (
          <rect
            x={Math.min(marqueeBox.start.x, marqueeBox.current.x)}
            y={Math.min(marqueeBox.start.y, marqueeBox.current.y)}
            width={Math.abs(marqueeBox.current.x - marqueeBox.start.x)}
            height={Math.abs(marqueeBox.current.y - marqueeBox.start.y)}
            fill="#0083DB"
            fillOpacity={marqueeBox.mode === "zoom" ? 0.16 : 0.12}
            stroke="#0083DB"
            strokeWidth={1.5}
            strokeDasharray={marqueeBox.mode === "zoom" ? "5,3" : "3,2"}
            className="pointer-events-none"
          />
        )}

        {/* Live Draft Preview while drawing — Renders CAD Dimensions, Polygons & Shapes */}
        {draftPoints.length > 0 && cursorPt && (
          <g className="pointer-events-none">
            {MULTI_POINT_TOOLS.includes(activeTool) ? (
              <>
                <polyline
                  points={[...draftPoints, cursorPt].map((p) => `${p.x},${p.y}`).join(" ")}
                  fill={
                    activeTool === "measureArea" ||
                    activeTool === "measureVolume" ||
                    activeTool === "polygon" ||
                    activeTool === "defineSpace"
                      ? defaultStrokeColor
                      : "none"
                  }
                  fillOpacity={0.12}
                  stroke={defaultStrokeColor}
                  strokeWidth={defaultLineWidth}
                  strokeDasharray="5,3"
                />
                {/* Live Segment Lengths while drawing Area / Polylength / Perimeter */}
                {(activeTool === "measureArea" ||
                  activeTool === "measureVolume" ||
                  activeTool === "measurePolylength" ||
                  activeTool === "measurePerimeter") &&
                  [...draftPoints, cursorPt].slice(0, -1).map((p1, idx) => {
                    const p2 = [...draftPoints, cursorPt][idx + 1];
                    const segPx = distance2D(p1, p2);
                    if (segPx < 15) return null;
                    const segVal = segPx / pageScale.pixelsPerUnit;
                    const mx = (p1.x + p2.x) / 2;
                    const my = (p1.y + p2.y) / 2;
                    const rawDeg = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
                    const textAngle =
                      rawDeg > 90 ? rawDeg - 180 : rawDeg < -90 ? rawDeg + 180 : rawDeg;
                    return (
                      <g key={idx} transform={`translate(${mx}, ${my}) rotate(${textAngle})`}>
                        <text
                          x={0}
                          y={-5}
                          textAnchor="middle"
                          fill={defaultStrokeColor}
                          fontSize={10}
                          fontWeight={600}
                          fontFamily="Roboto, Arial, sans-serif"
                          style={{
                            paintOrder: "stroke",
                            stroke: "#ffffff",
                            strokeWidth: 3.5,
                            strokeLinejoin: "round",
                          }}
                        >
                          {formatLengthValue(segVal, pageScale.unit, pageScale.precision)}
                        </text>
                      </g>
                    );
                  })}
                {draftPoints.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={i === 0 ? 4.5 : 3}
                    fill="#ffffff"
                    stroke={defaultStrokeColor}
                    strokeWidth={1.8}
                  />
                ))}
              </>
            ) : activeTool === "measureLength" || activeTool === "calibrate" ? (
              (() => {
                const p0 = draftPoints[0];
                const p1 = cursorPt;
                const pxDist = distance2D(p0, p1);
                const liveVal = pxDist / pageScale.pixelsPerUnit;
                const liveLabel =
                  activeTool === "calibrate"
                    ? `${(pxDist / 72).toFixed(2)}"`
                    : formatLengthValue(liveVal, pageScale.unit, pageScale.precision);
                return renderCadDimensionLine(
                  p0,
                  p1,
                  defaultStrokeColor,
                  defaultLineWidth,
                  liveLabel,
                  "ClosedArrow",
                  activeTool === "calibrate" ? "5,3" : undefined
                );
              })()
            ) : activeTool === "measureRadius" || activeTool === "measureDiameter" ? (
              (() => {
                const center = draftPoints[0];
                const pEdge = cursorPt;
                const rPx = distance2D(center, pEdge);
                const rVal = rPx / pageScale.pixelsPerUnit;
                const liveLabel =
                  activeTool === "measureDiameter"
                    ? `Ø ${formatLengthValue(rVal * 2, pageScale.unit, pageScale.precision)}`
                    : `R ${formatLengthValue(rVal, pageScale.unit, pageScale.precision)}`;
                const mx = (center.x + pEdge.x) / 2;
                const my = (center.y + pEdge.y) / 2;
                return (
                  <g>
                    <circle
                      cx={center.x}
                      cy={center.y}
                      r={rPx}
                      fill="none"
                      stroke={defaultStrokeColor}
                      strokeWidth={defaultLineWidth}
                      strokeDasharray="5,3"
                    />
                    <line
                      x1={center.x}
                      y1={center.y}
                      x2={pEdge.x}
                      y2={pEdge.y}
                      stroke={defaultStrokeColor}
                      strokeWidth={defaultLineWidth}
                    />
                    <text
                      x={mx}
                      y={my - 6}
                      textAnchor="middle"
                      fill={defaultStrokeColor}
                      fontSize={11}
                      fontWeight={600}
                      fontFamily="Roboto, Arial, sans-serif"
                      style={{
                        paintOrder: "stroke",
                        stroke: "#ffffff",
                        strokeWidth: 4,
                        strokeLinejoin: "round",
                      }}
                    >
                      {liveLabel}
                    </text>
                  </g>
                );
              })()
            ) : BOX_SHAPE_TOOLS.has(activeTool) && draftPoints.length >= 2 ? (
              (() => {
                const p0 = draftPoints[0];
                const p1 = draftPoints[draftPoints.length - 1];
                const bx = Math.min(p0.x, p1.x);
                const by = Math.min(p0.y, p1.y);
                const bw = Math.max(2, Math.abs(p1.x - p0.x));
                const bh = Math.max(2, Math.abs(p1.y - p0.y));
                if (activeTool === "ellipse") {
                  return (
                    <ellipse
                      cx={bx + bw / 2}
                      cy={by + bh / 2}
                      rx={bw / 2}
                      ry={bh / 2}
                      stroke={defaultStrokeColor}
                      strokeWidth={defaultLineWidth}
                      fill={defaultFillColor}
                      fillOpacity={defaultFillOpacity}
                    />
                  );
                }
                if (activeTool === "cloud" || activeTool === "cloudCallout") {
                  return (
                    <path
                      d={buildCloudSvgPath(
                        [
                          { x: bx, y: by },
                          { x: bx + bw, y: by },
                          { x: bx + bw, y: by + bh },
                          { x: bx, y: by + bh },
                        ],
                        13,
                        false
                      )}
                      stroke={defaultStrokeColor}
                      strokeWidth={defaultLineWidth}
                      fill={defaultFillColor}
                      fillOpacity={defaultFillOpacity}
                    />
                  );
                }
                return (
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    stroke={
                      activeTool === "highlight"
                        ? "#facc15"
                        : activeTool === "redaction"
                        ? "#dc2626"
                        : activeTool === "snapshot" || activeTool === "addViewport"
                        ? "#0083DB"
                        : defaultStrokeColor
                    }
                    strokeWidth={
                      activeTool === "snapshot" || activeTool === "addViewport"
                        ? 1.5
                        : defaultLineWidth
                    }
                    strokeDasharray={
                      activeTool === "snapshot" || activeTool === "addViewport"
                        ? "5,3"
                        : undefined
                    }
                    fill={
                      activeTool === "highlight"
                        ? "#facc15"
                        : activeTool === "redaction"
                        ? "#09090b"
                        : activeTool === "snapshot" || activeTool === "addViewport"
                        ? "#0083DB"
                        : defaultFillColor
                    }
                    fillOpacity={
                      activeTool === "highlight"
                        ? 0.35
                        : activeTool === "redaction"
                        ? 0.65
                        : activeTool === "snapshot" || activeTool === "addViewport"
                        ? 0.14
                        : defaultFillOpacity
                    }
                  />
                );
              })()
            ) : (
              <polyline
                points={
                  CLICK_TWO_POINT_TOOLS.has(activeTool)
                    ? `${draftPoints[0].x},${draftPoints[0].y} ${cursorPt.x},${cursorPt.y}`
                    : draftPoints.map((p) => `${p.x},${p.y}`).join(" ")
                }
                fill="none"
                stroke={defaultStrokeColor}
                strokeWidth={defaultLineWidth}
              />
            )}
          </g>
        )}
      </svg>
    </div>
  );
});
