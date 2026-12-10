import {
  AreaUnit,
  CustomColumnDefinition,
  LengthUnit,
  MarkupAnnotation,
  PageScaleConfig,
  PdfSpace,
  Point2D,
  ScaleViewport,
  VolumeUnit,
} from "../types/planforge";

export type PaperScaleUnit = "in" | "ft" | "mm" | "cm" | "m";

export const PAPER_POINTS_PER_UNIT: Record<PaperScaleUnit, number> = {
  in: 72, // 72 PDF points = 1 inch on paper
  ft: 864, // 12 * 72 PDF points = 1 foot on paper
  mm: 72 / 25.4, // 2.83464567 PDF points = 1 mm on paper
  cm: 72 / 2.54, // 28.3464567 PDF points = 1 cm on paper
  m: 72 / 0.0254, // 2834.64567 PDF points = 1 m on paper
};

export const LENGTH_UNIT_METERS: Record<LengthUnit, number> = {
  "ft-in": 0.3048,
  ft: 0.3048,
  in: 0.0254,
  yd: 0.9144,
  m: 1.0,
  cm: 0.01,
  mm: 0.001,
};

export const AREA_UNIT_SQ_METERS: Record<AreaUnit, number> = {
  "sq ft": 0.3048 * 0.3048,
  "sq in": 0.0254 * 0.0254,
  "sq yd": 0.9144 * 0.9144,
  "sq m": 1.0,
  "sq cm": 0.0001,
};

export const VOLUME_UNIT_CU_METERS: Record<VolumeUnit, number> = {
  "cu ft": 0.3048 * 0.3048 * 0.3048,
  "cu in": 0.0254 * 0.0254 * 0.0254,
  "cu yd": 0.9144 * 0.9144 * 0.9144,
  "cu m": 1.0,
};

/**
 * Converts an existing PageScaleConfig when the user changes the LengthUnit (e.g., ft-in -> in, ft, m, mm)
 * so that physical real-world scale stays consistent.
 */
export function convertScaleToLengthUnit(
  scale: PageScaleConfig,
  newUnit: LengthUnit
): PageScaleConfig {
  const oldMeters = LENGTH_UNIT_METERS[scale.unit] || 0.3048;
  const newMeters = LENGTH_UNIT_METERS[newUnit] || 0.3048;
  const newPpu = scale.pixelsPerUnit * (newMeters / oldMeters);
  const isMetric = newUnit === "m" || newUnit === "cm" || newUnit === "mm";
  return {
    ...scale,
    unit: newUnit,
    pixelsPerUnit: newPpu,
    areaUnit: isMetric ? "sq m" : scale.areaUnit,
    volumeUnit: isMetric ? "cu m" : scale.volumeUnit,
  };
}

/**
 * Parses a CAD scale value string supporting decimals ("0.25", "20"),
 * fractions ("1/4", "3/16", "3/8"), mixed numbers ("1-1/2", "1 1/2"),
 * and architectural feet-inches ("1'-6\"", "1'-0\"").
 */
export function parseScaleInput(raw: string): number {
  const s = (raw || "").trim();
  if (!s) return 0;

  // Handle architectural feet-inches e.g. 1'-6" or 10'-0"
  const ftInMatch = s.match(/^(\d+(?:\.\d+)?)\s*'\s*(?:-\s*)?(\d+(?:\.\d+)?)?\s*"?$/);
  if (ftInMatch) {
    const ft = parseFloat(ftInMatch[1]) || 0;
    const inches = ftInMatch[2] ? parseFloat(ftInMatch[2]) || 0 : 0;
    return ft + inches / 12;
  }

  // Strip trailing quote marks (e.g. 1/4" or 10')
  const cleaned = s.replace(/["']/g, "").trim();

  // Mixed fraction e.g. "1-1/2" or "1 1/2"
  const mixedMatch = cleaned.match(/^(\d+)\s*[-\s]\s*(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = parseFloat(mixedMatch[1]) || 0;
    const num = parseFloat(mixedMatch[2]) || 0;
    const den = parseFloat(mixedMatch[3]) || 1;
    return den !== 0 ? whole + num / den : whole;
  }

  // Simple fraction e.g. "1/4" or "3/16"
  const fracMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fracMatch) {
    const num = parseFloat(fracMatch[1]) || 0;
    const den = parseFloat(fracMatch[2]) || 1;
    return den !== 0 ? num / den : 0;
  }

  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Computes a PageScaleConfig from Custom Scale inputs:
 * [paperVal] [paperUnit] = [drawingVal] [drawingUnit]
 */
export function computeCustomScaleConfig(
  paperValStr: string,
  paperUnit: PaperScaleUnit,
  drawingValStr: string,
  drawingUnit: LengthUnit,
  precision = 2,
  overrideAreaUnit?: AreaUnit,
  overrideVolumeUnit?: VolumeUnit
): PageScaleConfig | null {
  const pVal = parseScaleInput(paperValStr);
  const dVal = parseScaleInput(drawingValStr);
  if (pVal <= 0 || dVal <= 0) return null;

  const totalPaperPoints = pVal * (PAPER_POINTS_PER_UNIT[paperUnit] || 72);
  const pixelsPerUnit = totalPaperPoints / dVal;

  const isMetric =
    drawingUnit === "m" || drawingUnit === "cm" || drawingUnit === "mm";
  const areaUnit: AreaUnit = overrideAreaUnit || (isMetric ? "sq m" : "sq ft");
  const volumeUnit: VolumeUnit =
    overrideVolumeUnit || (isMetric ? "cu m" : "cu yd");

  const pLabel = paperUnit === "in" ? `${paperValStr}"` : `${paperValStr} ${paperUnit}`;
  const dLabel =
    drawingUnit === "ft-in"
      ? `${drawingValStr}'-0"`
      : drawingUnit === "ft"
      ? `${drawingValStr}'`
      : drawingUnit === "in"
      ? `${drawingValStr}"`
      : `${drawingValStr} ${drawingUnit}`;

  return {
    presetName: `${pLabel} = ${dLabel}`,
    pixelsPerUnit,
    unit: drawingUnit,
    areaUnit,
    volumeUnit,
    precision,
    calibrated: true,
  };
}

// Standard Architectural, Civil & Metric Preset Scales
export const DEFAULT_PRESET_SCALES: PageScaleConfig[] = [
  {
    presetName: '1/8" = 1\'-0"',
    pixelsPerUnit: 9, // 72 dpi * (1/8 inch) = 9 pts per 1 foot
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '3/16" = 1\'-0"',
    pixelsPerUnit: 13.5,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1/4" = 1\'-0"',
    pixelsPerUnit: 18, // 72 dpi * 0.25" = 18 pts per 1 foot
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '3/8" = 1\'-0"',
    pixelsPerUnit: 27,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1/2" = 1\'-0"',
    pixelsPerUnit: 36,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '3/4" = 1\'-0"',
    pixelsPerUnit: 54,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 1\'-0"',
    pixelsPerUnit: 72,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1-1/2" = 1\'-0"',
    pixelsPerUnit: 108,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '3" = 1\'-0"',
    pixelsPerUnit: 216,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1/16" = 1\'-0"',
    pixelsPerUnit: 4.5,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '3/32" = 1\'-0"',
    pixelsPerUnit: 6.75,
    unit: "ft-in",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 10\'',
    pixelsPerUnit: 7.2,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 20\'',
    pixelsPerUnit: 3.6,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 30\'',
    pixelsPerUnit: 2.4,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 40\'',
    pixelsPerUnit: 1.8,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 50\'',
    pixelsPerUnit: 1.44,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 60\'',
    pixelsPerUnit: 1.2,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: '1" = 100\'',
    pixelsPerUnit: 0.72,
    unit: "ft",
    areaUnit: "sq ft",
    volumeUnit: "cu yd",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:10 (Metric)",
    pixelsPerUnit: 283.465,
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:20 (Metric)",
    pixelsPerUnit: 141.732,
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:25 (Metric)",
    pixelsPerUnit: 113.386,
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:50 (Metric)",
    pixelsPerUnit: 56.693,
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:100 (Metric)",
    pixelsPerUnit: 28.346, // 1m at 1:100 = 10mm = 28.346 PDF points
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:200 (Metric)",
    pixelsPerUnit: 14.173,
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
  {
    presetName: "1:500 (Metric)",
    pixelsPerUnit: 5.669,
    unit: "m",
    areaUnit: "sq m",
    volumeUnit: "cu m",
    precision: 2,
    calibrated: true,
  },
];

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polylineLengthPx(points: Point2D[], closed = false): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += distance2D(points[i], points[i + 1]);
  }
  if (closed && points.length > 2) {
    total += distance2D(points[points.length - 1], points[0]);
  }
  return total;
}

export function polygonAreaPx(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    sum += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  return Math.abs(sum) / 2;
}

export function polygonCentroid(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, y: 0 };
  const sum = points.reduce(
    (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
    { x: 0, y: 0 }
  );
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export function getBoundingBox(points: Point2D[]): {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
} {
  if (points.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0, centerX: 0, centerY: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  return {
    x: minX,
    y: minY,
    width,
    height,
    centerX: minX + width / 2,
    centerY: minY + height / 2,
  };
}

// Viewport-aware scale resolution (detail viewport overrides page scale)
export function resolveEffectiveScale(
  annotation: MarkupAnnotation,
  pageScale: PageScaleConfig,
  viewports: ScaleViewport[]
): PageScaleConfig {
  const c = polygonCentroid(annotation.points);
  const pageViewports = viewports.filter((v) => v.pageIndex === annotation.pageIndex);
  for (let i = pageViewports.length - 1; i >= 0; i--) {
    const vp = pageViewports[i];
    if (
      c.x >= vp.x &&
      c.x <= vp.x + vp.width &&
      c.y >= vp.y &&
      c.y <= vp.y + vp.height
    ) {
      return vp.scale;
    }
  }
  return pageScale;
}

export function pointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Spatial zone containment check via ray-casting
export function resolveContainingSpaceName(
  annotation: MarkupAnnotation,
  spaces: PdfSpace[]
): string {
  const c = polygonCentroid(annotation.points);
  const matching = spaces.filter(
    (s) => s.pageIndex === annotation.pageIndex && pointInPolygon(c, s.points)
  );
  return matching.map((s) => s.name).join(", ");
}

// Circle from 3 points (3-point circumcircle calculation)
export function circleFromThreePoints(
  p1: Point2D,
  p2: Point2D,
  p3: Point2D
): { center: Point2D; radius: number } | null {
  const ax = p1.x,
    ay = p1.y;
  const bx = p2.x,
    by = p2.y;
  const cx = p3.x,
    cy = p3.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-6) return null;
  const ux =
    ((ax * ax + ay * ay) * (by - cy) +
      (bx * bx + by * by) * (cy - ay) +
      (cx * cx + cy * cy) * (ay - by)) /
    d;
  const uy =
    ((ax * ax + ay * ay) * (cx - bx) +
      (bx * bx + by * by) * (ax - cx) +
      (cx * cx + cy * cy) * (bx - ax)) /
    d;
  const center = { x: ux, y: uy };
  return { center, radius: distance2D(center, p1) };
}

export function angleBetweenThreePointsDeg(
  a: Point2D,
  vertex: Point2D,
  c: Point2D
): number {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = c.x - vertex.x;
  const v2y = c.y - vertex.y;
  const dot = v1x * v2x + v1y * v2y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function formatLengthValue(
  valueInBaseUnits: number,
  unit: LengthUnit,
  precision = 2
): string {
  if (!Number.isFinite(valueInBaseUnits)) return "0";
  if (unit === "ft-in") {
    const totalInches = Math.abs(valueInBaseUnits) * 12;
    const feet = Math.floor(totalInches / 12);
    const remInches = totalInches - feet * 12;
    const wholeInches = Math.floor(remInches + 1e-6);
    const fracEighths = Math.round((remInches - wholeInches) * 8);
    if (fracEighths === 8) {
      return `${feet}'-${wholeInches + 1}"`;
    }
    const fracMap: Record<number, string> = {
      1: "1/8",
      2: "1/4",
      3: "3/8",
      4: "1/2",
      5: "5/8",
      6: "3/4",
      7: "7/8",
    };
    const fracStr = fracEighths > 0 ? ` ${fracMap[fracEighths]}` : "";
    return `${feet}'-${wholeInches}${fracStr}"`;
  }
  return `${valueInBaseUnits.toFixed(precision)} ${unit}`;
}

export interface ComputedMeasurementMetrics {
  length: number;
  area: number;
  volume: number;
  wallArea: number;
  angleDeg: number;
  radius: number;
  diameter: number;
  count: number;
  width: number;
  height: number;
  displayLabel: string;
}

export function computeAnnotationMeasurements(
  ann: MarkupAnnotation,
  pageScale: PageScaleConfig,
  viewports: ScaleViewport[] = []
): ComputedMeasurementMetrics {
  const scale = resolveEffectiveScale(ann, pageScale, viewports);
  const ppu = Math.max(0.001, scale.pixelsPerUnit);
  const unit = ann.lengthUnit || scale.unit;
  const areaUnit = ann.areaUnit || scale.areaUnit;
  const volumeUnit = ann.volumeUnit || scale.volumeUnit;
  const slopeFactor =
    ann.slopeDegrees && ann.slopeDegrees > 0
      ? 1 / Math.cos((Math.min(85, ann.slopeDegrees) * Math.PI) / 180)
      : 1;
  const depth = ann.depth ?? 0;
  const riseDrop = ann.riseDrop ?? 0;

  const bbox = getBoundingBox(ann.points);
  const widthUnits = bbox.width / ppu;
  const heightUnits = bbox.height / ppu;

  let length = 0;
  let area = 0;
  let volume = 0;
  let wallArea = 0;
  let angleDeg = 0;
  let radius = 0;
  let diameter = 0;
  let count = 0;
  let displayLabel = "";

  switch (ann.type) {
    case "measureLength":
    case "line":
    case "arrow": {
      const rawLen = (polylineLengthPx(ann.points, false) / ppu) * slopeFactor + riseDrop;
      length = rawLen;
      wallArea = length * depth;
      if (ann.type === "measureLength") {
        displayLabel = formatLengthValue(length, unit, scale.precision);
      }
      break;
    }
    case "measurePolylength":
    case "polyline": {
      const rawLen = (polylineLengthPx(ann.points, false) / ppu) * slopeFactor + riseDrop;
      length = rawLen;
      wallArea = length * depth;
      if (ann.type === "measurePolylength") {
        displayLabel = `Total: ${formatLengthValue(length, unit, scale.precision)}`;
      }
      break;
    }
    case "measurePerimeter": {
      const rawLen = (polylineLengthPx(ann.points, false) / ppu) * slopeFactor;
      length = rawLen;
      wallArea = length * depth;
      displayLabel = `Perim: ${formatLengthValue(length, unit, scale.precision)}`;
      break;
    }
    case "measureArea":
    case "measureVolume":
    case "measureFloodFill":
    case "polygon":
    case "cloud": {
      const grossAreaPx = polygonAreaPx(ann.points);
      const cutoutAreaPx = (ann.cutouts || []).reduce(
        (sum, c) => sum + polygonAreaPx(c),
        0
      );
      const netAreaPx = Math.max(0, grossAreaPx - cutoutAreaPx);
      area = (netAreaPx / (ppu * ppu)) * slopeFactor;
      length = polylineLengthPx(ann.points, true) / ppu;
      wallArea = length * depth;

      // Volume conversion: if base is ft & volumeUnit is cu yd, divide by 27
      const rawVolCubicBase = area * (depth || 1);
      volume =
        volumeUnit === "cu yd" && (unit === "ft" || unit === "ft-in")
          ? rawVolCubicBase / 27
          : rawVolCubicBase;

      if (ann.type === "measureArea" || ann.type === "measureFloodFill") {
        displayLabel = `${area.toFixed(scale.precision)} ${areaUnit}`;
        if (depth > 0) {
          displayLabel += ` | Vol: ${volume.toFixed(scale.precision)} ${volumeUnit}`;
        }
      } else if (ann.type === "measureVolume") {
        displayLabel = `${volume.toFixed(scale.precision)} ${volumeUnit} (${area.toFixed(1)} ${areaUnit})`;
      }
      break;
    }
    case "rectangle":
    case "ellipse": {
      if (ann.points.length >= 2) {
        const w = Math.abs(ann.points[1].x - ann.points[0].x) / ppu;
        const h = Math.abs(ann.points[1].y - ann.points[0].y) / ppu;
        if (ann.type === "rectangle") {
          area = w * h;
          length = 2 * (w + h);
        } else {
          area = Math.PI * (w / 2) * (h / 2);
          length = Math.PI * (3 * (w / 2 + h / 2) - Math.sqrt((3 * w / 2 + h / 2) * (w / 2 + 3 * h / 2)));
        }
      }
      break;
    }
    case "measureCount": {
      count = ann.points.length;
      displayLabel = `Count: ${count}`;
      break;
    }
    case "measureAngle": {
      if (ann.points.length >= 3) {
        angleDeg = angleBetweenThreePointsDeg(
          ann.points[0],
          ann.points[1],
          ann.points[2]
        );
        displayLabel = `${angleDeg.toFixed(1)}°`;
      }
      break;
    }
    case "measureRadius":
    case "measureDiameter": {
      if (ann.points.length >= 2) {
        let rPx = distance2D(ann.points[0], ann.points[1]);
        if (ann.points.length >= 3) {
          const c3 = circleFromThreePoints(
            ann.points[0],
            ann.points[1],
            ann.points[2]
          );
          if (c3) rPx = c3.radius;
        }
        radius = rPx / ppu;
        diameter = radius * 2;
        area = Math.PI * radius * radius;
        length = 2 * Math.PI * radius;
        displayLabel =
          ann.type === "measureRadius"
            ? `R = ${formatLengthValue(radius, unit, scale.precision)}`
            : `⌀ = ${formatLengthValue(diameter, unit, scale.precision)}`;
      }
      break;
    }
    default:
      break;
  }

  return {
    length,
    area,
    volume,
    wallArea,
    angleDeg,
    radius,
    diameter,
    count,
    width: widthUnits,
    height: heightUnits,
    displayLabel,
  };
}

// Custom Column Arithmetic Formula Evaluator
export function evaluateCustomColumnFormula(
  expression: string,
  ann: MarkupAnnotation,
  metrics: ComputedMeasurementMetrics,
  customColumns: CustomColumnDefinition[]
): number {
  if (!expression || !expression.trim()) return 0;

  // Build variable map
  const vars: Record<string, number> = {
    Area: metrics.area,
    Length: metrics.length,
    Perimeter: metrics.length,
    Volume: metrics.volume,
    WallArea: metrics.wallArea,
    Count: metrics.count || 1,
    Depth: ann.depth || 0,
    Slope: ann.slopeDegrees || 0,
    RiseDrop: ann.riseDrop || 0,
    Width: metrics.width,
    Height: metrics.height,
  };

  for (const col of customColumns) {
    if (col.id === expression) continue;
    const rawVal = ann.customValues[col.id];
    if (col.type === "Number" || col.type === "Currency") {
      vars[col.name.replace(/\s+/g, "")] = Number(rawVal ?? col.defaultValue ?? 0);
      vars[col.name] = Number(rawVal ?? col.defaultValue ?? 0);
    } else if (col.type === "Choice" && col.choiceOptions) {
      const chosen = col.choiceOptions.find((o) => o.label === String(rawVal));
      vars[col.name.replace(/\s+/g, "")] = chosen ? chosen.numericValue : 0;
      vars[col.name] = chosen ? chosen.numericValue : 0;
    }
  }

  // Safe arithmetic expression parser supporting +, -, *, /, parentheses, and variables
  let normalized = expression;
  const sortedKeys = Object.keys(vars).sort((a, b) => b.length - a.length);
  for (const k of sortedKeys) {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    normalized = normalized.replace(new RegExp(`\\b${escaped}\\b`, "gi"), String(vars[k] ?? 0));
  }

  // Reject anything except numbers, operators, whitespace, decimal points, and parens
  if (!/^[0-9+\-*/().\s]+$/.test(normalized)) {
    return 0;
  }

  try {
    // Evaluate pure arithmetic expression via a simple shunting-yard / recursive descent parser
    return safeEvalArithmetic(normalized);
  } catch {
    return 0;
  }
}

function safeEvalArithmetic(expr: string): number {
  const tokens = expr.match(/(\d+\.?\d*|\.\d+|[+\-*/()])/g) || [];
  let pos = 0;

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === "+" || tokens[pos] === "-")) {
      const op = tokens[pos++];
      const right = parseTerm();
      val = op === "+" ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (pos < tokens.length && (tokens[pos] === "*" || tokens[pos] === "/")) {
      const op = tokens[pos++];
      const right = parseFactor();
      val = op === "*" ? val * right : right !== 0 ? val / right : 0;
    }
    return val;
  }

  function parseFactor(): number {
    if (tokens[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (tokens[pos] === "-") {
      pos++;
      return -parseFactor();
    }
    if (tokens[pos] === "(") {
      pos++;
      const val = parseExpression();
      if (tokens[pos] === ")") pos++;
      return val;
    }
    const num = parseFloat(tokens[pos++] || "0");
    return Number.isFinite(num) ? num : 0;
  }

  const res = parseExpression();
  return Number.isFinite(res) ? res : 0;
}

// Revision Cloud Scalloped Vector Arc Path Generator
// Generates scalloped revision-cloud SVG path around a polygon
export function buildCloudSvgPath(
  points: Point2D[],
  arcRadius = 14,
  inverted = false
): string {
  if (points.length < 2) return "";
  const closed = [...points, points[0]];
  const dParts: string[] = [`M ${closed[0].x.toFixed(1)} ${closed[0].y.toFixed(1)}`];
  const sweepFlag = inverted ? 0 : 1;

  for (let i = 0; i < closed.length - 1; i++) {
    const p1 = closed[i];
    const p2 = closed[i + 1];
    const segLen = distance2D(p1, p2);
    if (segLen < 2) continue;
    const steps = Math.max(1, Math.round(segLen / (arcRadius * 1.45)));
    const dx = (p2.x - p1.x) / steps;
    const dy = (p2.y - p1.y) / steps;
    const r = Math.max(4, segLen / steps / 1.8);

    for (let s = 1; s <= steps; s++) {
      const tx = p1.x + dx * s;
      const ty = p1.y + dy * s;
      dParts.push(
        `A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweepFlag} ${tx.toFixed(1)} ${ty.toFixed(1)}`
      );
    }
  }
  dParts.push("Z");
  return dParts.join(" ");
}

// Multi-Markup Geometric Alignment Engine
export type AlignmentAction =
  | "Left"
  | "Top"
  | "Right"
  | "Bottom"
  | "Center"
  | "Middle"
  | "FlipHorizontal"
  | "FlipVertical";

export function alignAnnotations(
  annotations: MarkupAnnotation[],
  selectedIds: string[],
  action: AlignmentAction
): MarkupAnnotation[] {
  const selected = annotations.filter((a) => selectedIds.includes(a.id) && !a.locked);
  if (selected.length === 0) return annotations;

  const boxes = selected.map((a) => ({ id: a.id, box: getBoundingBox(a.points) }));
  const globalMinX = Math.min(...boxes.map((b) => b.box.x));
  const globalMinY = Math.min(...boxes.map((b) => b.box.y));
  const globalMaxX = Math.max(...boxes.map((b) => b.box.x + b.box.width));
  const globalMaxY = Math.max(...boxes.map((b) => b.box.y + b.box.height));
  const globalCenterX = (globalMinX + globalMaxX) / 2;
  const globalCenterY = (globalMinY + globalMaxY) / 2;

  return annotations.map((ann) => {
    if (!selectedIds.includes(ann.id) || ann.locked) return ann;
    const box = getBoundingBox(ann.points);
    let dx = 0;
    let dy = 0;

    if (action === "Left") dx = globalMinX - box.x;
    else if (action === "Right") dx = globalMaxX - (box.x + box.width);
    else if (action === "Top") dy = globalMinY - box.y;
    else if (action === "Bottom") dy = globalMaxY - (box.y + box.height);
    else if (action === "Center") dx = globalCenterX - box.centerX;
    else if (action === "Middle") dy = globalCenterY - box.centerY;
    else if (action === "FlipHorizontal") {
      return {
        ...ann,
        points: ann.points.map((p) => ({
          x: box.centerX - (p.x - box.centerX),
          y: p.y,
        })),
      };
    } else if (action === "FlipVertical") {
      return {
        ...ann,
        points: ann.points.map((p) => ({
          x: p.x,
          y: box.centerY - (p.y - box.centerY),
        })),
      };
    }

    return {
      ...ann,
      points: ann.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      leaderPoint: ann.leaderPoint
        ? { x: ann.leaderPoint.x + dx, y: ann.leaderPoint.y + dy }
        : undefined,
      kneePoint: ann.kneePoint
        ? { x: ann.kneePoint.x + dx, y: ann.kneePoint.y + dy }
        : undefined,
    };
  });
}
