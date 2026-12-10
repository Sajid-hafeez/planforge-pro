import { MarkupAnnotation, StampConfig } from "../types/planforge";

// PlanForge Pro Batch Automation Script Engine
export interface ScriptExecutionContext {
  annotations: MarkupAnnotation[];
  activePage: number;
  currentUser: string;
  onFlattenAll: () => void;
  onUnflattenAll: () => void;
  onAddAnnotation: (ann: MarkupAnnotation) => void;
  onDeleteMarkupByIdOrAll: (filter?: string) => number;
  onRotatePage: (deg: number) => Promise<void>;
  onInsertBlankPage: () => Promise<void>;
  onColorProcess: (mode: "normal" | "monochrome" | "blueprint" | "night") => void;
  onExportCsvSummary: () => void;
}

export interface ScriptCommandLog {
  line: number;
  command: string;
  status: "ok" | "error";
  output: string;
}

export const SUPPORTED_SCRIPT_COMMANDS = [
  {
    name: "Stamp(title, x, y)",
    commandClass: "PlanForge.Automation.Commands.CmdStamp",
    description: "Places an AEC approval or review stamp at (x, y) on the active page.",
  },
  {
    name: "Flatten()",
    commandClass: "PlanForge.Automation.Commands.CmdFlatten",
    description: "Flattens all markups on the current document.",
  },
  {
    name: "Unflatten()",
    commandClass: "PlanForge.Automation.Commands.CmdUnflatten",
    description: "Unflattens recoverable markups on the current document.",
  },
  {
    name: "MarkupSet(status, subjectFilter)",
    commandClass: "PlanForge.Automation.Commands.CmdMarkupSet",
    description: "Batch-updates status (Accepted, Rejected, Completed, Review) on matching markups.",
  },
  {
    name: "MarkupDelete(subjectFilter)",
    commandClass: "PlanForge.Automation.Commands.CmdMarkupDelete",
    description: "Deletes markups matching subjectFilter (or 'ALL').",
  },
  {
    name: "ColorProcess(mode)",
    commandClass: "PlanForge.Automation.Commands.CmdColorProcess",
    description: "Applies color processing filter ('normal', 'monochrome', 'blueprint', 'night').",
  },
  {
    name: "PageRotation(degrees)",
    commandClass: "PlanForge.Automation.Commands.CmdPageRotation",
    description: "Rotates the active PDF page by 90, 180, or 270 degrees.",
  },
  {
    name: "InsertBlankPages()",
    commandClass: "PlanForge.Automation.Commands.CmdInsertBlankPages",
    description: "Inserts a new blank sheet after the active page.",
  },
  {
    name: "ColumnsExport()",
    commandClass: "PlanForge.Automation.Commands.CmdColumnsExport",
    description: "Exports the Markups List & Custom Columns summary to CSV.",
  },
  {
    name: "HeaderAndFooter(text)",
    commandClass: "PlanForge.Automation.Commands.CmdHeaderAndFooter",
    description: "Places a document header banner markup on the active sheet.",
  },
];

export const DEFAULT_SAMPLE_SCRIPT = `# PlanForge Pro Automation Script Engine v1.0 (.pfscript)
# Supported commands: Stamp, Flatten, Unflatten, MarkupSet, MarkupDelete, ColorProcess, PageRotation, InsertBlankPages, ColumnsExport, HeaderAndFooter

HeaderAndFooter("ISSUED FOR COORDINATION - WESTSIDE TECH CAMPUS")
Stamp("APPROVED FOR CONSTRUCTION", 640, 110)
MarkupSet("Accepted", "Area")
`;

export async function executeAutomationScript(
  scriptText: string,
  ctx: ScriptExecutionContext
): Promise<ScriptCommandLog[]> {
  const lines = scriptText.split(/\r?\n/);
  const logs: ScriptCommandLog[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith("#") || raw.startsWith("//")) continue;

    const match = raw.match(/^([A-Za-z0-9_]+)\s*\((.*)\)\s*;?$/);
    if (!match) {
      logs.push({
        line: i + 1,
        command: raw,
        status: "error",
        output: "Syntax error: expected command invocation CommandName(args)",
      });
      continue;
    }

    const cmdName = match[1];
    const argsRaw = match[2]
      .split(",")
      .map((s) => s.trim().replace(/^["']|["']$/g, ""))
      .filter((s) => s.length > 0);

    try {
      switch (cmdName.toLowerCase()) {
        case "flatten": {
          ctx.onFlattenAll();
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: "CmdFlatten: Flattened all markups on document.",
          });
          break;
        }
        case "unflatten": {
          ctx.onUnflattenAll();
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: "CmdUnflatten: Restored flattened markups to editable layer.",
          });
          break;
        }
        case "stamp": {
          const title = argsRaw[0] || "APPROVED";
          const x = Number(argsRaw[1] || 620);
          const y = Number(argsRaw[2] || 120);
          const stampConfig: StampConfig = {
            id: `stamp-${Date.now()}`,
            name: title,
            title,
            subtitle: `BY &[User] • &[Date]`,
            color: "#16a34a",
            borderStyle: "double",
            includeDate: true,
            includeUser: true,
          };
          ctx.onAddAnnotation({
            id: `mk-script-${Date.now()}-${i}`,
            type: "stamp",
            pageIndex: ctx.activePage,
            subject: "Approval Stamp",
            label: title,
            comments: `${title} (${ctx.currentUser})`,
            author: ctx.currentUser,
            createdAt: new Date().toISOString(),
            modifiedAt: new Date().toISOString(),
            status: "Accepted",
            statusHistory: [],
            replies: [],
            checked: true,
            locked: false,
            layerId: "layer-arch",
            points: [
              { x, y },
              { x: x + 210, y: y + 64 },
            ],
            strokeColor: "#16a34a",
            fillColor: "#16a34a",
            strokeOpacity: 1,
            fillOpacity: 0.12,
            lineWidth: 2.5,
            lineStyle: "Solid",
            hatchPattern: "None",
            startEnding: "None",
            endEnding: "None",
            fontSize: 13,
            fontFamily: "Roboto, sans-serif",
            textColor: "#16a34a",
            bold: true,
            stampConfig,
            customValues: {},
          });
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: `CmdStamp: Placed stamp "${title}" at (${x}, ${y}).`,
          });
          break;
        }
        case "headerandfooter": {
          const text = argsRaw[0] || "CONTROLLED CONSTRUCTION DOCUMENT";
          ctx.onAddAnnotation({
            id: `mk-hdr-${Date.now()}-${i}`,
            type: "textBox",
            pageIndex: ctx.activePage,
            subject: "Header & Footer",
            label: "Sheet Header",
            comments: text,
            author: ctx.currentUser,
            createdAt: new Date().toISOString(),
            modifiedAt: new Date().toISOString(),
            status: "None",
            statusHistory: [],
            replies: [],
            checked: false,
            locked: false,
            layerId: "layer-arch",
            points: [
              { x: 110, y: 34 },
              { x: 580, y: 62 },
            ],
            strokeColor: "#00a3e0",
            fillColor: "#0f172a",
            strokeOpacity: 0.9,
            fillOpacity: 0.85,
            lineWidth: 1.5,
            lineStyle: "Solid",
            hatchPattern: "None",
            startEnding: "None",
            endEnding: "None",
            fontSize: 11,
            fontFamily: "monospace",
            textColor: "#38bdf8",
            bold: true,
            customValues: {},
          });
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: `CmdHeaderAndFooter: Added header "${text}".`,
          });
          break;
        }
        case "markupset": {
          const status = (argsRaw[0] || "Accepted") as MarkupAnnotation["status"];
          const filter = (argsRaw[1] || "").toLowerCase();
          let updated = 0;
          ctx.annotations.forEach((a) => {
            if (!filter || a.subject.toLowerCase().includes(filter) || a.type.toLowerCase().includes(filter)) {
              a.status = status;
              updated++;
            }
          });
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: `CmdMarkupSet: Set status="${status}" on ${updated} markup(s).`,
          });
          break;
        }
        case "markupdelete": {
          const filter = argsRaw[0] || "ALL";
          const count = ctx.onDeleteMarkupByIdOrAll(filter);
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: `CmdMarkupDelete: Removed ${count} markup(s) matching "${filter}".`,
          });
          break;
        }
        case "colorprocess": {
          const mode = (argsRaw[0] || "blueprint").toLowerCase() as
            | "normal"
            | "monochrome"
            | "blueprint"
            | "night";
          ctx.onColorProcess(mode);
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: `CmdColorProcess: Set canvas color filter to "${mode}".`,
          });
          break;
        }
        case "pagerotation": {
          const deg = Number(argsRaw[0] || 90);
          await ctx.onRotatePage(deg);
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: `CmdPageRotation: Rotated active page by ${deg}°.`,
          });
          break;
        }
        case "insertblankpages": {
          await ctx.onInsertBlankPage();
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: "CmdInsertBlankPages: Inserted 1 blank sheet after current page.",
          });
          break;
        }
        case "columnsexport": {
          ctx.onExportCsvSummary();
          logs.push({
            line: i + 1,
            command: raw,
            status: "ok",
            output: "CmdColumnsExport: Triggered CSV Markup Summary export.",
          });
          break;
        }
        default: {
          logs.push({
            line: i + 1,
            command: raw,
            status: "error",
            output: `Unknown automation command "${cmdName}".`,
          });
        }
      }
    } catch (err) {
      logs.push({
        line: i + 1,
        command: raw,
        status: "error",
        output: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return logs;
}
