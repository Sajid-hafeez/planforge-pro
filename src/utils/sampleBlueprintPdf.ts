import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import { MarkupAnnotation, PageScaleConfig, ScaleViewport } from "../types/planforge";
import { computeAnnotationMeasurements, getBoundingBox } from "./measurementEngine";

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0.9,
    Number.isFinite(g) ? g : 0.2,
    Number.isFinite(b) ? b : 0.2
  );
}

export async function generateSampleBlueprintPdf(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("WESTSIDE TECH CAMPUS - BUILDING A (PLANFORGE AEC SET)");
  pdfDoc.setAuthor("PlanForge Pro Architecture & Engineering");
  pdfDoc.setSubject("Architectural, Structural & MEP Construction Drawings");

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const sheets = [
    {
      code: "A-101",
      title: "LEVEL 1 ARCHITECTURAL FLOOR PLAN",
      scale: '1/4" = 1\'-0"',
      discipline: "ARCHITECTURAL",
      revision: "REV 3 - ISSUED FOR CONSTRUCTION",
    },
    {
      code: "S-201",
      title: "FOUNDATION & STRUCTURAL SLAB FRAMING PLAN",
      scale: '1/4" = 1\'-0"',
      discipline: "STRUCTURAL",
      revision: "REV 3 - STRUCTURAL ADDENDUM",
    },
    {
      code: "M-301",
      title: "LEVEL 1 MECHANICAL HVAC & ELECTRICAL POWER PLAN",
      scale: '1/4" = 1\'-0"',
      discipline: "MEP ENGINEERING",
      revision: "REV 2 - COORDINATION SET",
    },
  ];

  for (let idx = 0; idx < sheets.length; idx++) {
    const sheet = sheets[idx];
    // ARCH D Landscape proportion scaled to 1080 x 720 pts
    const width = 1080;
    const height = 720;
    const page = pdfDoc.addPage([width, height]);

    // Outer Sheet Border
    page.drawRectangle({
      x: 24,
      y: 24,
      width: width - 48,
      height: height - 48,
      borderColor: rgb(0.12, 0.16, 0.22),
      borderWidth: 2,
      color: rgb(0.99, 0.995, 1.0),
    });

    // Right-hand AEC Title Block
    const tbX = width - 190;
    page.drawRectangle({
      x: tbX,
      y: 24,
      width: 166,
      height: height - 48,
      borderColor: rgb(0.12, 0.16, 0.22),
      borderWidth: 1.5,
      color: rgb(0.96, 0.97, 0.99),
    });

    // Title block horizontal dividers
    for (const yLine of [95, 175, 265, 390, 540, 630]) {
      page.drawLine({
        start: { x: tbX, y: yLine },
        end: { x: width - 24, y: yLine },
        thickness: 1,
        color: rgb(0.2, 0.25, 0.35),
      });
    }

    page.drawText("PLANFORGE PRO AEC", {
      x: tbX + 10,
      y: 668,
      size: 9,
      font: fontBold,
      color: rgb(0.0, 0.42, 0.68),
    });
    page.drawText("WESTSIDE TECH CAMPUS", {
      x: tbX + 10,
      y: 650,
      size: 10,
      font: fontBold,
      color: rgb(0.1, 0.12, 0.16),
    });
    page.drawText(sheet.discipline, {
      x: tbX + 10,
      y: 636,
      size: 8,
      font: fontMono,
      color: rgb(0.35, 0.4, 0.48),
    });

    page.drawText("SHEET TITLE:", {
      x: tbX + 10,
      y: 612,
      size: 7,
      font: fontBold,
      color: rgb(0.4, 0.45, 0.52),
    });
    page.drawText(sheet.title.slice(0, 26), {
      x: tbX + 10,
      y: 596,
      size: 8.5,
      font: fontBold,
      color: rgb(0.1, 0.12, 0.16),
    });
    if (sheet.title.length > 26) {
      page.drawText(sheet.title.slice(26), {
        x: tbX + 10,
        y: 583,
        size: 8.5,
        font: fontBold,
        color: rgb(0.1, 0.12, 0.16),
      });
    }
    page.drawText(sheet.revision, {
      x: tbX + 10,
      y: 555,
      size: 7.5,
      font: fontMono,
      color: rgb(0.75, 0.2, 0.15),
    });

    // Scale & metadata
    page.drawText(`SCALE: ${sheet.scale}`, {
      x: tbX + 10,
      y: 235,
      size: 9,
      font: fontBold,
      color: rgb(0.1, 0.15, 0.22),
    });
    page.drawText("DRAWN BY: PLANFORGE CAD", {
      x: tbX + 10,
      y: 215,
      size: 8,
      font: fontRegular,
      color: rgb(0.25, 0.3, 0.38),
    });
    page.drawText("CHECKED: PLANFORGE 1.0", {
      x: tbX + 10,
      y: 198,
      size: 8,
      font: fontRegular,
      color: rgb(0.25, 0.3, 0.38),
    });

    // Big Sheet Number
    page.drawText("SHEET NO.", {
      x: tbX + 10,
      y: 78,
      size: 7.5,
      font: fontBold,
      color: rgb(0.4, 0.45, 0.52),
    });
    page.drawText(sheet.code, {
      x: tbX + 26,
      y: 42,
      size: 28,
      font: fontBold,
      color: rgb(0.05, 0.28, 0.52),
    });

    // Structural Column Grid Lines (A-E vertical, 1-4 horizontal)
    const gridX = [110, 290, 470, 650, 810];
    const gridLabelsX = ["A", "B", "C", "D", "E"];
    const gridY = [590, 440, 290, 140];
    const gridLabelsY = ["1", "2", "3", "4"];

    for (let i = 0; i < gridX.length; i++) {
      const gx = gridX[i];
      page.drawLine({
        start: { x: gx, y: 85 },
        end: { x: gx, y: 645 },
        thickness: 0.5,
        color: rgb(0.68, 0.76, 0.86),
        dashArray: [6, 4],
      });
      page.drawCircle({
        x: gx,
        y: 658,
        size: 11,
        borderColor: rgb(0.15, 0.32, 0.55),
        borderWidth: 1.2,
        color: rgb(1, 1, 1),
      });
      page.drawText(gridLabelsX[i], {
        x: gx - 3.5,
        y: 654,
        size: 9,
        font: fontBold,
        color: rgb(0.15, 0.32, 0.55),
      });
    }

    for (let j = 0; j < gridY.length; j++) {
      const gy = gridY[j];
      page.drawLine({
        start: { x: 75, y: gy },
        end: { x: 850, y: gy },
        thickness: 0.5,
        color: rgb(0.68, 0.76, 0.86),
        dashArray: [6, 4],
      });
      page.drawCircle({
        x: 60,
        y: gy,
        size: 11,
        borderColor: rgb(0.15, 0.32, 0.55),
        borderWidth: 1.2,
        color: rgb(1, 1, 1),
      });
      page.drawText(gridLabelsY[j], {
        x: 57,
        y: gy - 3.5,
        size: 9,
        font: fontBold,
        color: rgb(0.15, 0.32, 0.55),
      });
    }

    // Outer Building Footprint (x: 110..810, y: 140..590 => 700 x 450 pts)
    // At 1/4" = 1'-0" (18 pts = 1 ft), 700 pts = 38'-10 2/3", 450 pts = 25'-0"
    page.drawRectangle({
      x: 110,
      y: 140,
      width: 700,
      height: 450,
      borderColor: rgb(0.1, 0.14, 0.2),
      borderWidth: 3.5,
    });

    if (idx === 0) {
      // Sheet A-101: Architectural Rooms & Partitions
      const rooms = [
        { x: 110, y: 365, w: 250, h: 225, code: "101", name: "MAIN LOBBY & RECEPTION", finish: "POLISHED CONCRETE" },
        { x: 360, y: 365, w: 240, h: 225, code: "102", name: "EXECUTIVE CONFERENCE", finish: "ACOUSTIC CARPET TILE" },
        { x: 600, y: 365, w: 210, h: 225, code: "103", name: "ENGINEERING LAB", finish: "ESD EPOXY FLOORING" },
        { x: 110, y: 140, w: 360, h: 175, code: "104", name: "OPEN WORKSPACE WEST", finish: "MODULAR CARPET" },
        { x: 470, y: 140, w: 170, h: 175, code: "105", name: "MECHANICAL / IDF ROOM", finish: "SEALED CONCRETE" },
        { x: 640, y: 140, w: 170, h: 175, code: "106", name: "BREAKROOM & PANTRY", finish: "PORCELAIN TILE" },
      ];

      // Central Corridor (y: 315..365)
      page.drawRectangle({
        x: 110,
        y: 315,
        width: 700,
        height: 50,
        borderColor: rgb(0.25, 0.3, 0.38),
        borderWidth: 1.5,
        color: rgb(0.95, 0.96, 0.98),
      });
      page.drawText("CORRIDOR C-100 (CLEAR WIDTH 2'-9\")", {
        x: 375,
        y: 336,
        size: 8.5,
        font: fontBold,
        color: rgb(0.3, 0.36, 0.45),
      });

      for (const r of rooms) {
        page.drawRectangle({
          x: r.x,
          y: r.y,
          width: r.w,
          height: r.h,
          borderColor: rgb(0.15, 0.2, 0.28),
          borderWidth: 2,
        });
        // Room Tag Box
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        page.drawRectangle({
          x: cx - 58,
          y: cy - 16,
          width: 116,
          height: 36,
          borderColor: rgb(0.15, 0.35, 0.58),
          borderWidth: 1,
          color: rgb(0.94, 0.97, 1.0),
        });
        page.drawText(`RM ${r.code}`, {
          x: cx - 22,
          y: cy + 7,
          size: 9,
          font: fontBold,
          color: rgb(0.08, 0.28, 0.52),
        });
        page.drawText(r.name, {
          x: cx - 52,
          y: cy - 4,
          size: 6.8,
          font: fontBold,
          color: rgb(0.15, 0.2, 0.28),
        });
        page.drawText(r.finish, {
          x: cx - 48,
          y: cy - 13,
          size: 6,
          font: fontMono,
          color: rgb(0.4, 0.45, 0.52),
        });
      }
    } else if (idx === 1) {
      // Sheet S-201: Structural Footings, Columns & Grade Beams
      for (const gx of gridX) {
        for (const gy of gridY) {
          // Concrete Column Pad 36x36 pts
          page.drawRectangle({
            x: gx - 18,
            y: gy - 18,
            width: 36,
            height: 36,
            borderColor: rgb(0.2, 0.25, 0.32),
            borderWidth: 1.5,
            color: rgb(0.88, 0.91, 0.95),
          });
          // Steel W-Shape Column center
          page.drawRectangle({
            x: gx - 5,
            y: gy - 5,
            width: 10,
            height: 10,
            color: rgb(0.15, 0.2, 0.28),
          });
          page.drawText("F-1 (6'-0\" SQ)", {
            x: gx - 24,
            y: gy - 28,
            size: 6.5,
            font: fontMono,
            color: rgb(0.25, 0.3, 0.4),
          });
        }
      }
      // Structural Core Shear Wall
      page.drawRectangle({
        x: 380,
        y: 250,
        width: 180,
        height: 130,
        borderColor: rgb(0.7, 0.18, 0.18),
        borderWidth: 3,
        color: rgb(0.97, 0.92, 0.92),
      });
      page.drawText("12\" REINFORCED CONCRETE SHEAR CORE", {
        x: 392,
        y: 315,
        size: 8,
        font: fontBold,
        color: rgb(0.65, 0.15, 0.15),
      });
      page.drawText("8\" NORMAL WEIGHT SLAB ON GRADE (f'c = 4,500 PSI)", {
        x: 280,
        y: 510,
        size: 10,
        font: fontBold,
        color: rgb(0.15, 0.25, 0.4),
      });
    } else {
      // Sheet M-301: HVAC & Electrical
      // Main Supply Trunk Duct
      page.drawRectangle({
        x: 150,
        y: 330,
        width: 620,
        height: 22,
        borderColor: rgb(0.05, 0.45, 0.68),
        borderWidth: 1.8,
        color: rgb(0.88, 0.95, 0.99),
      });
      page.drawText("24\"x14\" SUPPLY AIR MAIN TRUNK (2,800 CFM)", {
        x: 340,
        y: 337,
        size: 8,
        font: fontBold,
        color: rgb(0.05, 0.38, 0.58),
      });

      // Branch ducts & diffusers
      for (const bx of [210, 350, 490, 630, 730]) {
        page.drawLine({
          start: { x: bx, y: 352 },
          end: { x: bx, y: 495 },
          thickness: 1.5,
          color: rgb(0.05, 0.45, 0.68),
        });
        page.drawRectangle({
          x: bx - 12,
          y: 495,
          width: 24,
          height: 24,
          borderColor: rgb(0.05, 0.45, 0.68),
          borderWidth: 1.2,
          color: rgb(0.93, 0.98, 1),
        });
        page.drawText("CD-1", {
          x: bx - 10,
          y: 478,
          size: 6.5,
          font: fontMono,
          color: rgb(0.05, 0.38, 0.58),
        });
      }
    }
  }

  return await pdfDoc.save();
}

// Flatten vector markups into ISO 32000-2 PDF page streams
export async function exportAnnotatedPdfBytes(
  sourcePdfBytes: Uint8Array,
  annotations: MarkupAnnotation[],
  pageScales: Record<number, PageScaleConfig>,
  viewports: ScaleViewport[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(sourcePdfBytes);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  for (const ann of annotations) {
    const page = pages[ann.pageIndex];
    if (!page || ann.points.length === 0) continue;
    const { height } = page.getSize();
    const toPdfY = (y: number) => height - y;

    const stroke = hexToRgb(ann.strokeColor || "#ef4444");
    const fill = hexToRgb(ann.fillColor || "#ef4444");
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
    const box = getBoundingBox(ann.points);

    if (
      ann.type === "rectangle" ||
      ann.type === "redaction" ||
      ann.type === "highlight" ||
      ann.type === "textBox" ||
      ann.type === "typewriter"
    ) {
      page.drawRectangle({
        x: box.x,
        y: toPdfY(box.y + box.height),
        width: Math.max(8, box.width),
        height: Math.max(8, box.height),
        borderColor: stroke,
        borderWidth: ann.type === "typewriter" ? 0 : ann.lineWidth,
        color: ann.fillOpacity > 0 ? fill : undefined,
        opacity: ann.fillOpacity > 0 ? ann.fillOpacity : undefined,
        borderOpacity: ann.strokeOpacity,
      });

      if (ann.comments || ann.label) {
        page.drawText(ann.comments || ann.label, {
          x: box.x + 6,
          y: toPdfY(box.y + Math.min(20, box.height / 2 + 4)),
          size: Math.max(8, ann.fontSize || 12),
          font: ann.bold ? fontBold : fontRegular,
          color: hexToRgb(ann.textColor || ann.strokeColor || "#ef4444"),
        });
      }
    } else if (ann.type === "ellipse") {
      page.drawEllipse({
        x: box.centerX,
        y: toPdfY(box.centerY),
        xScale: Math.max(4, box.width / 2),
        yScale: Math.max(4, box.height / 2),
        borderColor: stroke,
        borderWidth: ann.lineWidth,
        color: ann.fillOpacity > 0 ? fill : undefined,
        opacity: ann.fillOpacity > 0 ? ann.fillOpacity : undefined,
      });
    } else if (ann.type === "stamp" && ann.stampConfig) {
      page.drawRectangle({
        x: box.x,
        y: toPdfY(box.y + box.height),
        width: Math.max(120, box.width),
        height: Math.max(44, box.height),
        borderColor: stroke,
        borderWidth: 2.2,
        color: rgb(1, 0.98, 0.98),
        opacity: 0.9,
      });
      page.drawText(ann.stampConfig.title, {
        x: box.x + 8,
        y: toPdfY(box.y + 18),
        size: 12,
        font: fontBold,
        color: stroke,
      });
      page.drawText(`${ann.author} • ${ann.createdAt.slice(0, 10)}`, {
        x: box.x + 8,
        y: toPdfY(box.y + 32),
        size: 7.5,
        font: fontRegular,
        color: stroke,
      });
    } else if (ann.type === "measureCount") {
      ann.points.forEach((pt, idx) => {
        page.drawCircle({
          x: pt.x,
          y: toPdfY(pt.y),
          size: 9,
          borderColor: stroke,
          borderWidth: 1.5,
          color: fill,
          opacity: 0.85,
        });
        page.drawText(String(idx + 1), {
          x: pt.x - 3,
          y: toPdfY(pt.y + 3),
          size: 8,
          font: fontBold,
          color: rgb(1, 1, 1),
        });
      });
    } else {
      // Lines, Polylines, Polygons, Clouds, Measurements, Callouts
      const isClosed =
        ann.type === "polygon" ||
        ann.type === "cloud" ||
        ann.type === "cloudCallout" ||
        ann.type === "measureArea" ||
        ann.type === "measureVolume" ||
        ann.type === "measureFloodFill";

      const pts = isClosed && ann.points.length > 2 ? [...ann.points, ann.points[0]] : ann.points;
      for (let i = 0; i < pts.length - 1; i++) {
        page.drawLine({
          start: { x: pts[i].x, y: toPdfY(pts[i].y) },
          end: { x: pts[i + 1].x, y: toPdfY(pts[i + 1].y) },
          thickness: Math.max(1, ann.lineWidth),
          color: stroke,
          opacity: ann.strokeOpacity,
        });
      }

      const labelText =
        metrics.displayLabel || ann.comments || ann.label || ann.subject;
      if (labelText && ann.showCaption !== false) {
        page.drawText(labelText, {
          x: box.centerX - Math.min(40, labelText.length * 2.5),
          y: toPdfY(box.centerY),
          size: 9.5,
          font: fontBold,
          color: stroke,
        });
      }
    }
  }

  return await pdfDoc.save();
}

// Multi-Document PDF Binder (Combine PDFs)
export async function combinePdfsWithBinder(
  documents: { name: string; bytes: Uint8Array }[]
): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const doc of documents) {
    const src = await PDFDocument.load(doc.bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const p of copied) {
      merged.addPage(p);
    }
  }
  return await merged.save();
}

export async function insertBlankPageInPdf(
  sourceBytes: Uint8Array,
  afterPageIndex: number
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(sourceBytes);
  const pages = pdfDoc.getPages();
  const refSize = pages[afterPageIndex]?.getSize() || { width: 1080, height: 720 };
  const insertAt = Math.min(pages.length, Math.max(0, afterPageIndex + 1));
  pdfDoc.insertPage(insertAt, [refSize.width, refSize.height]);
  return await pdfDoc.save();
}

export async function rotatePageInPdf(
  sourceBytes: Uint8Array,
  pageIndex: number,
  deltaDegrees = 90
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(sourceBytes);
  const page = pdfDoc.getPages()[pageIndex];
  if (page) {
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + deltaDegrees + 360) % 360));
  }
  return await pdfDoc.save();
}

export async function deletePageInPdf(
  sourceBytes: Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(sourceBytes);
  if (pdfDoc.getPageCount() <= 1) return sourceBytes;
  pdfDoc.removePage(pageIndex);
  return await pdfDoc.save();
}
