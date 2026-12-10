import { describe, expect, it } from "vitest";
import {
  alignAnnotations,
  angleBetweenThreePointsDeg,
  buildCloudSvgPath,
  computeAnnotationMeasurements,
  computeCustomScaleConfig,
  convertScaleToLengthUnit,
  DEFAULT_PRESET_SCALES,
  evaluateCustomColumnFormula,
  formatLengthValue,
  parseScaleInput,
  resolveContainingSpaceName,
} from "../utils/measurementEngine";
import {
  DEFAULT_CUSTOM_COLUMNS,
  DEFAULT_SPACES,
  DEFAULT_STARTER_MARKUPS,
  DEFAULT_VIEWPORTS,
} from "../data/defaultPresets";
import { executeAutomationScript } from "../utils/scriptEngine";
import {
  combinePdfsWithBinder,
  exportAnnotatedPdfBytes,
  generateSampleBlueprintPdf,
} from "../utils/sampleBlueprintPdf";
import { ARCHITECTURE_SPEC } from "../data/architectureSpec";
import { MarkupAnnotation } from "../types/planforge";

describe("PlanForge Pro — CAD Markup & Quantity Takeoff Engine", () => {
  const quarterInchScale = DEFAULT_PRESET_SCALES[2]; // 1/4" = 1'-0" (18 pts = 1 ft)

  it("validates Architecture Specification module catalog", () => {
    expect(ARCHITECTURE_SPEC.length).toBeGreaterThanOrEqual(5);
    for (const mod of ARCHITECTURE_SPEC) {
      expect(mod.id.length).toBeGreaterThan(0);
      expect(mod.keyExports.length).toBeGreaterThan(0);
      expect(mod.capabilities.length).toBeGreaterThan(0);
    }
  });

  it("computes Area, Perimeter, Volume, and Wall Area with Cutout subtraction", () => {
    // 180 x 180 pts at 18 pts/ft = 10 ft x 10 ft = 100 sq ft
    const areaMarkup: MarkupAnnotation = {
      ...DEFAULT_STARTER_MARKUPS[0],
      points: [
        { x: 100, y: 100 },
        { x: 280, y: 100 },
        { x: 280, y: 280 },
        { x: 100, y: 280 },
      ],
      // 36 x 36 pts cutout = 2 ft x 2 ft = 4 sq ft hole -> Net Area = 96 sq ft
      cutouts: [
        [
          { x: 120, y: 120 },
          { x: 156, y: 120 },
          { x: 156, y: 156 },
          { x: 120, y: 156 },
        ],
      ],
      depth: 3, // 3 ft depth -> 96 * 3 = 288 cu ft = 10.6667 cu yd; Wall Area = 40 ft * 3 ft = 120 sq ft
      slopeDegrees: 0,
    };

    const metrics = computeAnnotationMeasurements(areaMarkup, quarterInchScale, []);
    expect(metrics.area).toBeCloseTo(96, 2);
    expect(metrics.length).toBeCloseTo(40, 2);
    expect(metrics.wallArea).toBeCloseTo(120, 2);
    expect(metrics.volume).toBeCloseTo(288 / 27, 2);
  });

  it("overrides page scale when annotation falls inside a ScaleViewport", () => {
    // Viewport vp-enlarged-mech at x:470..640, y:405..580 has scale 1/2" = 1'-0" (36 pts = 1 ft)
    const insideVpMarkup: MarkupAnnotation = {
      ...DEFAULT_STARTER_MARKUPS[0],
      type: "measureLength",
      points: [
        { x: 500, y: 450 },
        { x: 572, y: 450 }, // 72 pts -> at 36 pts/ft = 2 ft (vs 4 ft at page scale)
      ],
      depth: 0,
    };

    const metricsWithVp = computeAnnotationMeasurements(
      insideVpMarkup,
      quarterInchScale,
      DEFAULT_VIEWPORTS
    );
    expect(metricsWithVp.length).toBeCloseTo(2.0, 2);
  });

  it("formats architectural Feet & Inches (ft-in) and computes Custom Page Scales (Paper = Drawing)", () => {
    expect(formatLengthValue(12.5, "ft-in")).toBe(`12'-6"`);
    expect(formatLengthValue(5.25, "ft-in")).toBe(`5'-3"`);

    expect(parseScaleInput("1/4")).toBeCloseTo(0.25, 4);
    expect(parseScaleInput("1-1/2")).toBeCloseTo(1.5, 4);
    expect(parseScaleInput(`10'-6"`)).toBeCloseTo(10.5, 4);

    // 1/4" = 1'-0" -> 18 PDF points per foot
    const customArch = computeCustomScaleConfig("1/4", "in", "1", "ft-in");
    expect(customArch?.pixelsPerUnit).toBeCloseTo(18, 3);
    expect(customArch?.unit).toBe("ft-in");

    // 1" = 20' -> 3.6 PDF points per foot
    const customCivil = computeCustomScaleConfig("1", "in", "20", "ft");
    expect(customCivil?.pixelsPerUnit).toBeCloseTo(3.6, 3);

    // Convert 1/4" = 1'-0" (18 pts/ft) to inches -> 1.5 pts/inch
    const inScale = convertScaleToLengthUnit(quarterInchScale, "in");
    expect(inScale.pixelsPerUnit).toBeCloseTo(1.5, 3);
    expect(inScale.unit).toBe("in");
  });

  it("evaluates CustomColumnFormula expressions with Area, Length, UnitCost, and WasteFactor", () => {
    const ann = DEFAULT_STARTER_MARKUPS[0];
    const metrics = computeAnnotationMeasurements(ann, quarterInchScale, []);
    const formulaVal = evaluateCustomColumnFormula(
      "(Area + Length) * UnitCost * WasteFactor",
      ann,
      metrics,
      DEFAULT_CUSTOM_COLUMNS
    );
    expect(formulaVal).toBeGreaterThan(1000);
  });

  it("resolves containing Space and aligns/flips annotations", () => {
    const spaceName = resolveContainingSpaceName(
      DEFAULT_STARTER_MARKUPS[0],
      DEFAULT_SPACES
    );
    expect(spaceName).toContain("RM 101 - Main Lobby");

    const aligned = alignAnnotations(
      DEFAULT_STARTER_MARKUPS,
      [DEFAULT_STARTER_MARKUPS[0].id, DEFAULT_STARTER_MARKUPS[1].id],
      "Left"
    );
    expect(aligned[1].points[0].x).toBeCloseTo(aligned[0].points[0].x, 1);

    const cloudD = buildCloudSvgPath(DEFAULT_STARTER_MARKUPS[1].points, 12, false);
    expect(cloudD).toContain("A ");
    expect(angleBetweenThreePointsDeg({ x: 0, y: 10 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(90, 1);
  });

  it("executes Automation Script Engine batch commands", async () => {
    const added: MarkupAnnotation[] = [];
    let flattened = false;
    const logs = await executeAutomationScript(
      `Stamp("APPROVED", 400, 200)\nFlatten()\nColorProcess("blueprint")`,
      {
        annotations: [...DEFAULT_STARTER_MARKUPS],
        activePage: 0,
        currentUser: "Tester",
        onFlattenAll: () => {
          flattened = true;
        },
        onUnflattenAll: () => {},
        onAddAnnotation: (a) => added.push(a),
        onDeleteMarkupByIdOrAll: () => 0,
        onRotatePage: async () => {},
        onInsertBlankPage: async () => {},
        onColorProcess: () => {},
        onExportCsvSummary: () => {},
      }
    );
    expect(logs.every((l) => l.status === "ok")).toBe(true);
    expect(added.length).toBe(1);
    expect(flattened).toBe(true);
  });

  it("generates 3-page Architectural/Structural/MEP PDF, flattens markups, and combines via PDF Binder", async () => {
    const sampleBytes = await generateSampleBlueprintPdf();
    expect(sampleBytes.byteLength).toBeGreaterThan(2000);

    const flattenedBytes = await exportAnnotatedPdfBytes(
      sampleBytes,
      DEFAULT_STARTER_MARKUPS,
      { 0: quarterInchScale },
      DEFAULT_VIEWPORTS
    );
    expect(flattenedBytes.byteLength).toBeGreaterThan(sampleBytes.byteLength);

    const combinedBytes = await combinePdfsWithBinder([
      { name: "DocA.pdf", bytes: sampleBytes },
      { name: "DocB.pdf", bytes: sampleBytes },
    ]);
    expect(combinedBytes.byteLength).toBeGreaterThan(sampleBytes.byteLength);
  });
});
