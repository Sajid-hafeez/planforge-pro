export interface ArchitectureModuleSpec {
  id: string;
  name: string;
  modulePath: string;
  version: string;
  status: "stable" | "verified";
  subsystem: string;
  standard: string;
  summary: string;
  keyExports: string[];
  capabilities: string[];
}

export const ARCHITECTURE_SPEC: ArchitectureModuleSpec[] = [
  {
    id: "core-workspace",
    name: "PlanForge Desktop Shell",
    modulePath: "src/App.tsx",
    version: "1.0.0",
    status: "stable",
    subsystem: "Cross-Platform Desktop Shell & Multi-Document Workspace",
    standard: "Electron 33 + React 18 + TypeScript",
    summary:
      "Hardware-accelerated multi-tab CAD PDF workspace supporting Windows 11 and Linux with customizable dark/light themes, split views, rulers, and docked panels.",
    keyExports: [
      "App",
      "PdfCanvasViewport",
      "DynamicPropertiesBar",
      "MarkupsListPanel",
      "CadIcon",
    ],
    capabilities: [
      "120fps pan/zoom viewport with focal-point mouse-wheel scaling",
      "Cross-platform native Windows (.exe) and Linux (.deb) packaging",
      "100% original inline SVG icon engine with zero proprietary icon binaries",
    ],
  },
  {
    id: "core-domain",
    name: "PlanForge Domain Model",
    modulePath: "src/types/planforge.ts",
    version: "1.0.0",
    status: "stable",
    subsystem: "CAD Annotations, Scale Calibration & Custom Columns",
    standard: "ISO 32000-2 (PDF 2.0) Compatible Schema",
    summary:
      "Strongly typed TypeScript domain model for architectural markups, calibrated takeoffs, detail viewports, OCG layers, spatial zones, and formula columns.",
    keyExports: [
      "ToolMode",
      "MarkupAnnotation",
      "PageScaleConfig",
      "ScaleViewport",
      "CustomColumnDefinition",
      "PdfLayer",
      "PdfSpace",
    ],
    capabilities: [
      "Full Imperial (ft-in, ft, in, yd) and Metric (mm, cm, m) calibration units",
      "Structured review statuses, threaded replies, and layer visibility flags",
      "Reusable Tool Library templates and portable JSON markup exchange",
    ],
  },
  {
    id: "core-pdf",
    name: "PlanForge PDF Engine",
    modulePath: "src/utils/sampleBlueprintPdf.ts",
    version: "1.0.0",
    status: "stable",
    subsystem: "PDF Rendering, Vector Flattening & Document Binder",
    standard: "PDF.js + pdf-lib",
    summary:
      "Client-side PDF rendering, annotation flattening into vector PDF streams, page manipulation (rotate/insert/delete), multi-PDF binding, and revision overlays.",
    keyExports: [
      "generateSampleBlueprintPdf",
      "exportAnnotatedPdfBytes",
      "combinePdfsWithBinder",
      "insertBlankPageInPdf",
      "rotatePageInPdf",
      "deletePageInPdf",
    ],
    capabilities: [
      "Multi-resolution tile/viewport rendering via PDF.js worker",
      "Flattening markups and takeoff labels directly onto PDF pages",
      "Color-coded revision comparison and sheet overlay blending",
    ],
  },
  {
    id: "core-takeoff",
    name: "PlanForge Takeoff Math Engine",
    modulePath: "src/utils/measurementEngine.ts",
    version: "1.0.0",
    status: "stable",
    subsystem: "Quantity Takeoff Geometry, Scale Parsing & Formulas",
    standard: "Deterministic 2D Computational Geometry",
    summary:
      "High-precision computational geometry engine for length, polylength, perimeter, polygon area with subtractive cutouts, volume, wall area, angle, radius, and diameter.",
    keyExports: [
      "parseScaleInput",
      "computeCustomScaleConfig",
      "convertScaleToLengthUnit",
      "computeAnnotationMeasurements",
      "evaluateCustomColumnFormula",
      "alignAnnotations",
    ],
    capabilities: [
      "Fraction ('1/4'), mixed ('1-1/2'), decimal ('0.25'), and ft-in scale parsing",
      "Automatic detail viewport scale override by centroid containment",
      "Safe arithmetic expression evaluator for cost & material takeoff formulas",
    ],
  },
  {
    id: "core-automation",
    name: "PlanForge Automation Engine",
    modulePath: "src/utils/scriptEngine.ts",
    version: "1.0.0",
    status: "stable",
    subsystem: "Batch Command Scripting & Workflow Automation",
    standard: "PlanForge Command DSL (.pfscript)",
    summary:
      "Line-oriented batch script parser and executor for automated stamping, flattening, status updates, color processing, page rotation, and CSV takeoff exports.",
    keyExports: [
      "executeAutomationScript",
      "SUPPORTED_SCRIPT_COMMANDS",
      "DEFAULT_SAMPLE_SCRIPT",
      "ScriptExecutionContext",
    ],
    capabilities: [
      "10 built-in batch commands with structured per-line execution logging",
      "Interactive script editor with click-to-insert command catalog",
      "Safe sandboxed execution against active document state",
    ],
  },
];
