import fs from "node:fs";
import path from "node:path";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

const SAMPLES_DIR = path.resolve(process.cwd(), "public/samples");
fs.mkdirSync(SAMPLES_DIR, { recursive: true });

async function buildCleanArchitecturalSheet({
  sheetCode,
  sheetTitle,
  discipline,
  accentR,
  accentG,
  accentB,
}) {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${sheetCode} - ${sheetTitle}`);
  pdfDoc.setAuthor("PlanForge Pro Open-Source CAD Generator (MIT License)");
  pdfDoc.setSubject("Clean-Room Open-Source Architectural Blueprint Sample");
  pdfDoc.setCreator("PlanForge Pro v1.0.0");

  // 1080 x 720 pt (15" x 10" architectural sheet matching viewport defaults)
  const page = pdfDoc.addPage([1080, 720]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const black = rgb(0.08, 0.08, 0.08);
  const darkGray = rgb(0.28, 0.28, 0.3);
  const midGray = rgb(0.55, 0.55, 0.58);
  const lightGray = rgb(0.84, 0.85, 0.87);
  const accent = rgb(accentR, accentG, accentB);

  // Outer Sheet Border & Titleblock Frame
  page.drawRectangle({
    x: 24,
    y: 24,
    width: 1032,
    height: 672,
    borderColor: black,
    borderWidth: 2,
  });
  page.drawRectangle({
    x: 30,
    y: 30,
    width: 1020,
    height: 660,
    borderColor: darkGray,
    borderWidth: 0.75,
  });

  // Right-hand Architectural Titleblock (x: 890..1050)
  page.drawLine({
    start: { x: 890, y: 30 },
    end: { x: 890, y: 690 },
    color: black,
    thickness: 1.5,
  });

  const tbDividers = [110, 190, 290, 410, 540, 620];
  for (const dy of tbDividers) {
    page.drawLine({
      start: { x: 890, y: dy },
      end: { x: 1050, y: dy },
      color: darkGray,
      thickness: 0.8,
    });
  }

  page.drawText("PLANFORGE PRO", {
    x: 902,
    y: 662,
    size: 13,
    font: fontBold,
    color: accent,
  });
  page.drawText("OPEN-SOURCE AEC SUITE", {
    x: 902,
    y: 646,
    size: 8.5,
    font: fontBold,
    color: darkGray,
  });
  page.drawText("MIT LICENSED SAMPLE", {
    x: 902,
    y: 632,
    size: 7.5,
    font: fontReg,
    color: midGray,
  });

  page.drawText("PROJECT:", {
    x: 902,
    y: 598,
    size: 8,
    font: fontBold,
    color: midGray,
  });
  page.drawText("WESTSIDE INNOVATION", {
    x: 902,
    y: 582,
    size: 9.5,
    font: fontBold,
    color: black,
  });
  page.drawText("CAMPUS - BUILDING A", {
    x: 902,
    y: 568,
    size: 9,
    font: fontReg,
    color: darkGray,
  });

  page.drawText("DISCIPLINE:", {
    x: 902,
    y: 518,
    size: 8,
    font: fontBold,
    color: midGray,
  });
  page.drawText(discipline, {
    x: 902,
    y: 500,
    size: 10,
    font: fontBold,
    color: accent,
  });

  page.drawText("SCALE:", {
    x: 902,
    y: 388,
    size: 8,
    font: fontBold,
    color: midGray,
  });
  page.drawText('1/4" = 1\'-0"', {
    x: 902,
    y: 370,
    size: 11,
    font: fontBold,
    color: black,
  });

  page.drawText("SHEET TITLE:", {
    x: 902,
    y: 268,
    size: 8,
    font: fontBold,
    color: midGray,
  });
  page.drawText(sheetTitle, {
    x: 902,
    y: 248,
    size: 9.5,
    font: fontBold,
    color: black,
  });

  page.drawText("SHEET NUMBER:", {
    x: 902,
    y: 92,
    size: 8,
    font: fontBold,
    color: midGray,
  });
  page.drawText(sheetCode, {
    x: 902,
    y: 55,
    size: 26,
    font: fontBold,
    color: black,
  });

  // Structural Column Grid Lines (A-E vertical, 1-4 horizontal)
  const vGrids = [
    { label: "A", x: 110 },
    { label: "B", x: 360 },
    { label: "C", x: 600 },
    { label: "D", x: 810 },
  ];
  const hGrids = [
    { label: "1", y: 590 },
    { label: "2", y: 365 },
    { label: "3", y: 140 },
  ];

  for (const vg of vGrids) {
    page.drawLine({
      start: { x: vg.x, y: 75 },
      end: { x: vg.x, y: 645 },
      color: lightGray,
      thickness: 0.6,
      dashArray: [6, 4],
    });
    page.drawCircle({
      x: vg.x,
      y: 658,
      size: 11,
      borderColor: darkGray,
      borderWidth: 1,
    });
    page.drawText(vg.label, {
      x: vg.x - 3.5,
      y: 654,
      size: 9.5,
      font: fontBold,
      color: black,
    });
  }

  for (const hg of hGrids) {
    page.drawLine({
      start: { x: 75, y: hg.y },
      end: { x: 855, y: hg.y },
      color: lightGray,
      thickness: 0.6,
      dashArray: [6, 4],
    });
    page.drawCircle({
      x: 60,
      y: hg.y,
      size: 11,
      borderColor: darkGray,
      borderWidth: 1,
    });
    page.drawText(hg.label, {
      x: 57,
      y: hg.y - 3.5,
      size: 9.5,
      font: fontBold,
      color: black,
    });
  }

  // Exterior Building Perimeter Walls (x: 110..810, y: 140..590)
  page.drawRectangle({
    x: 110,
    y: 140,
    width: 700,
    height: 450,
    borderColor: black,
    borderWidth: 3.2,
  });
  page.drawRectangle({
    x: 114,
    y: 144,
    width: 692,
    height: 442,
    borderColor: black,
    borderWidth: 1.0,
  });

  // Interior Partition Walls
  // Horizontal corridor walls at y=365 and y=315
  page.drawLine({
    start: { x: 110, y: 365 },
    end: { x: 810, y: 365 },
    color: black,
    thickness: 2.2,
  });
  page.drawLine({
    start: { x: 110, y: 315 },
    end: { x: 810, y: 315 },
    color: black,
    thickness: 2.2,
  });

  // North Wing Room Partitions (y: 365..590)
  page.drawLine({
    start: { x: 360, y: 365 },
    end: { x: 360, y: 590 },
    color: black,
    thickness: 2.0,
  });
  page.drawLine({
    start: { x: 600, y: 365 },
    end: { x: 600, y: 590 },
    color: black,
    thickness: 2.0,
  });

  // South Wing Room Partitions (y: 140..315)
  page.drawLine({
    start: { x: 470, y: 140 },
    end: { x: 470, y: 315 },
    color: black,
    thickness: 2.0,
  });
  page.drawLine({
    start: { x: 640, y: 140 },
    end: { x: 640, y: 315 },
    color: black,
    thickness: 2.0,
  });

  // Structural Steel Columns at Grid Intersections
  for (const vg of vGrids) {
    for (const hg of hGrids) {
      page.drawRectangle({
        x: vg.x - 5,
        y: hg.y - 5,
        width: 10,
        height: 10,
        color: black,
      });
    }
  }

  // Room Tags & Labels
  const rooms = [
    { code: "RM 101", name: "MAIN LOBBY & RECEPTION", x: 175, y: 485, area: "312 SF" },
    { code: "RM 102", name: "EXECUTIVE CONFERENCE", x: 425, y: 485, area: "298 SF" },
    { code: "RM 103", name: "ENGINEERING R&D LAB", x: 645, y: 485, area: "260 SF" },
    { code: "CORR 100", name: "MAIN CIRCULATION CORRIDOR", x: 390, y: 336, area: "8'-4\" CLEAR" },
    { code: "RM 104", name: "OPEN WORKSPACE WEST", x: 225, y: 225, area: "440 SF" },
    { code: "RM 105", name: "IDF / SERVER ROOM", x: 510, y: 225, area: "148 SF" },
    { code: "RM 106", name: "MEP MECHANICAL BAY", x: 675, y: 225, area: "148 SF" },
  ];

  for (const rm of rooms) {
    page.drawRectangle({
      x: rm.x - 6,
      y: rm.y - 6,
      width: 56,
      height: 18,
      borderColor: darkGray,
      borderWidth: 0.9,
    });
    page.drawText(rm.code, {
      x: rm.x,
      y: rm.y,
      size: 8.5,
      font: fontBold,
      color: black,
    });
    page.drawText(rm.name, {
      x: rm.x - 16,
      y: rm.y - 18,
      size: 8,
      font: fontBold,
      color: darkGray,
    });
    page.drawText(rm.area, {
      x: rm.x,
      y: rm.y - 30,
      size: 7.5,
      font: fontReg,
      color: midGray,
    });
  }

  // Architectural Dimension Strings on Drawing
  page.drawText("13'-10\"", {
    x: 222,
    y: 604,
    size: 8.5,
    font: fontBold,
    color: darkGray,
  });
  page.drawText("13'-4\"", {
    x: 468,
    y: 604,
    size: 8.5,
    font: fontBold,
    color: darkGray,
  });
  page.drawText("11'-8\"", {
    x: 692,
    y: 604,
    size: 8.5,
    font: fontBold,
    color: darkGray,
  });
  page.drawText("38'-10\" OVERALL BUILDING LENGTH", {
    x: 390,
    y: 626,
    size: 9,
    font: fontBold,
    color: black,
  });

  // General Notes Block at bottom left
  page.drawText("GENERAL ARCHITECTURAL NOTES:", {
    x: 52,
    y: 105,
    size: 8.5,
    font: fontBold,
    color: black,
  });
  page.drawText(
    "1. ALL DIMENSIONS SHALL BE VERIFIED ON SITE PRIOR TO FABRICATION OR ROUGH-IN.",
    { x: 52, y: 91, size: 7.5, font: fontReg, color: darkGray }
  );
  page.drawText(
    "2. PARTITION ASSEMBLIES AROUND RM 102 & RM 105 SHALL ACHIEVE MINIMUM STC-55 ACOUSTIC RATING.",
    { x: 52, y: 79, size: 7.5, font: fontReg, color: darkGray }
  );
  page.drawText(
    "3. COORDINATE SLAB PENETRATIONS AND SLEEVES WITH STRUCTURAL AND MEP DRAWINGS.",
    { x: 52, y: 67, size: 7.5, font: fontReg, color: darkGray }
  );

  return await pdfDoc.save();
}

async function main() {
  const sheets = [
    {
      file: "Floor_Plan.pdf",
      sheetCode: "A-101",
      sheetTitle: "LEVEL 1 ARCHITECTURAL PLAN",
      discipline: "ARCHITECTURAL",
      accentR: 0.0,
      accentG: 0.45,
      accentB: 0.78,
    },
    {
      file: "Takeoff.pdf",
      sheetCode: "S-201",
      sheetTitle: "SLAB & QUANTITY TAKEOFF PLAN",
      discipline: "STRUCTURAL ESTIMATING",
      accentR: 0.05,
      accentG: 0.55,
      accentB: 0.38,
    },
    {
      file: "Markups.pdf",
      sheetCode: "A-102",
      sheetTitle: "DESIGN COORDINATION & MARKUPS",
      discipline: "COORDINATION REVIEW",
      accentR: 0.78,
      accentG: 0.18,
      accentB: 0.18,
    },
    {
      file: "Issues.pdf",
      sheetCode: "M-301",
      sheetTitle: "MEP FIELD INSPECTION & PUNCHLIST",
      discipline: "MEP ENGINEERING",
      accentR: 0.82,
      accentG: 0.45,
      accentB: 0.05,
    },
  ];

  for (const s of sheets) {
    const bytes = await buildCleanArchitecturalSheet(s);
    const outPath = path.join(SAMPLES_DIR, s.file);
    fs.writeFileSync(outPath, bytes);
    console.log(`Generated clean-room MIT sample PDF: ${outPath} (${bytes.byteLength} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
