// Core Domain Model for PlanForge Pro CAD & Quantity Takeoff Engine
// Supports ISO 32000-2 PDF vector annotations, spatial calibration, and custom formula columns

export type ToolMode =
  | "select"
  | "selectText"
  | "pan"
  | "zoom"
  | "textBox"
  | "typewriter"
  | "callout"
  | "note"
  | "cloud"
  | "cloudCallout"
  | "rectangle"
  | "ellipse"
  | "polygon"
  | "polyline"
  | "line"
  | "arrow"
  | "pen"
  | "highlight"
  | "underline"
  | "strikeout"
  | "squiggly"
  | "redaction"
  | "stamp"
  | "snapshot"
  | "calibrate"
  | "measureLength"
  | "measurePolylength"
  | "measurePerimeter"
  | "measureArea"
  | "measureVolume"
  | "measureCount"
  | "measureAngle"
  | "measureRadius"
  | "measureDiameter"
  | "measureFloodFill"
  | "measureCutout"
  | "defineSpace"
  | "addViewport";

export type MarkupStatus =
  | "None"
  | "Accepted"
  | "Rejected"
  | "Cancelled"
  | "Completed"
  | "Review";

export type LineStyleType = "Solid" | "Dashed" | "DashDot" | "Dotted" | "Cloud";

export type HatchPatternType =
  | "None"
  | "Diagonal"
  | "Crosshatch"
  | "Horizontal"
  | "Vertical"
  | "Dots"
  | "Brick"
  | "Concrete";

export type LineEndingStyle =
  | "None"
  | "OpenArrow"
  | "ClosedArrow"
  | "Circle"
  | "Square"
  | "Slash"
  | "Diamond";

export type NoteIconType =
  | "Comment"
  | "Checkmark"
  | "Circle"
  | "Cross"
  | "Help"
  | "Key"
  | "Note"
  | "Star"
  | "UpArrow";

export type CountSymbolStyle =
  | "Circle"
  | "Square"
  | "Triangle"
  | "Checkmark"
  | "Diamond"
  | "Cross";

export type LengthUnit = "ft-in" | "ft" | "in" | "yd" | "m" | "cm" | "mm";
export type AreaUnit = "sq ft" | "sq in" | "sq yd" | "sq m" | "sq cm";
export type VolumeUnit = "cu yd" | "cu ft" | "cu in" | "cu m";

export interface Point2D {
  x: number;
  y: number;
}

export interface PageScaleConfig {
  presetName: string;
  /** PDF points (72 dpi base) per 1 real-world unit */
  pixelsPerUnit: number;
  unit: LengthUnit;
  areaUnit: AreaUnit;
  volumeUnit: VolumeUnit;
  precision: number;
  calibrated: boolean;
}

export interface ScaleViewport {
  id: string;
  name: string;
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: PageScaleConfig;
  locked?: boolean;
}

export interface PdfLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  printable: boolean;
  color: string;
}

export interface PdfSpace {
  id: string;
  name: string;
  pageIndex: number;
  points: Point2D[];
  color: string;
  opacity: number;
}

export interface MarkupReply {
  id: string;
  author: string;
  date: string;
  text: string;
}

export interface StatusHistoryEntry {
  status: MarkupStatus;
  author: string;
  date: string;
}

export interface StampConfig {
  id: string;
  name: string;
  title: string;
  subtitle: string;
  color: string;
  borderStyle: "rounded" | "double" | "box" | "badge";
  includeDate: boolean;
  includeUser: boolean;
  includeCheckboxes?: boolean;
  selectedOption?: string;
}

export interface MarkupAnnotation {
  id: string;
  type: ToolMode;
  pageIndex: number;
  subject: string;
  label: string;
  comments: string;
  author: string;
  createdAt: string;
  modifiedAt: string;
  status: MarkupStatus;
  statusHistory: StatusHistoryEntry[];
  replies: MarkupReply[];
  checked: boolean;
  locked: boolean;
  flattened?: boolean;
  layerId: string;
  /** Coordinates in normalized PDF page space (at scale=1.0) */
  points: Point2D[];
  /** Optional subtractive cutout polygons for Area / Volume measurements */
  cutouts?: Point2D[][];
  /** Optional knee & text box anchor for Callout / Cloud Callout */
  leaderPoint?: Point2D;
  kneePoint?: Point2D;
  /** Visual styling properties */
  strokeColor: string;
  fillColor: string;
  strokeOpacity: number;
  fillOpacity: number;
  lineWidth: number;
  lineStyle: LineStyleType;
  hatchPattern: HatchPatternType;
  startEnding: LineEndingStyle;
  endEnding: LineEndingStyle;
  fontSize: number;
  fontFamily: string;
  textColor: string;
  bold?: boolean;
  italic?: boolean;
  cloudArcSize?: number;
  cloudInverted?: boolean;
  noteIcon?: NoteIconType;
  countStyle?: CountSymbolStyle;
  stampConfig?: StampConfig;
  showCaption?: boolean;
  showSegments?: boolean;
  showCentroid?: boolean;
  /** Measurement & Takeoff fields */
  depth?: number;
  depthUnit?: LengthUnit;
  slopeDegrees?: number;
  riseDrop?: number;
  lengthUnit?: LengthUnit;
  areaUnit?: AreaUnit;
  volumeUnit?: VolumeUnit;
  /** Custom column values keyed by custom column id */
  customValues: Record<string, string | number | boolean>;
}

export type CustomColumnType =
  | "Text"
  | "Number"
  | "Currency"
  | "Choice"
  | "Checkmark"
  | "Date"
  | "Formula";

export interface CustomColumnChoiceOption {
  label: string;
  subjectFilter?: string;
  numericValue: number;
}

export interface CustomColumnDefinition {
  id: string;
  name: string;
  type: CustomColumnType;
  includeInTotals: boolean;
  precision: number;
  currencySymbol?: string;
  formulaExpression?: string; // e.g., "Area * UnitCost" or "Length * 14.5"
  choiceOptions?: CustomColumnChoiceOption[];
  defaultValue?: string | number | boolean;
}

export type MarkupFilterOperator =
  | "Equals"
  | "NotEquals"
  | "Contains"
  | "NotContains"
  | "BeginsWith"
  | "EndsWith"
  | "GreaterThan"
  | "LessThan"
  | "GreaterThanOrEqual"
  | "LessThanOrEqual";

export interface MarkupFilterCondition {
  id: string;
  column: string;
  operator: MarkupFilterOperator;
  value: string;
}

export interface ToolLibraryItem {
  id: string;
  name: string;
  toolSetId: string;
  mode: "drawing" | "properties";
  template: Partial<MarkupAnnotation> & { type: ToolMode; subject: string };
}

export interface ToolLibrarySet {
  id: string;
  name: string;
  category: string;
  items: ToolLibraryItem[];
}

export interface DocumentBookmark {
  id: string;
  title: string;
  pageIndex: number;
  zoom?: number;
}

export interface SessionActivityEntry {
  id: string;
  author: string;
  color: string;
  timestamp: string;
  action: string;
  pageIndex?: number;
  markupId?: string;
}
