import PptxGenJS from "pptxgenjs";
import {
  DEFAULT_DENOMINATOR,
  DEFAULT_NUMERATOR,
  SLIDE_LOGO,
  SUMMARY_BOX,
  SUMMARY_COLS,
  summaryPlacements,
  type SlideCell,
} from "@/domain/okrug/slide-chrome";
import type { Shape } from "@/domain/shared/types";

export async function loadSlideLogo(): Promise<string | undefined> {
  if (typeof fetch !== "function") return undefined;
  try {
    const response = await fetch(SLIDE_LOGO.href);
    if (!response.ok) return undefined;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index]!);
    }
    return `data:image/jpeg;base64,${btoa(binary)}`;
  } catch {
    return undefined;
  }
}

const FONT = "Calibri";
const SLIDE_PT = { width: 960, height: 540 };

function inches(pt: number) {
  return pt / 72;
}

function colorOf(value: string | undefined, fallback = "1F2F26") {
  return (value && value !== "none" ? value : fallback).replace("#", "");
}

type PathGeom = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  ring: Array<[number, number]>;
  closed: boolean;
  line: boolean;
};

function pathGeom(d: string): PathGeom | null {
  const points: Array<[number, number]> = [];
  let closed = false;
  let cx = 0;
  let cy = 0;
  let moves = 0;
  let lines = 0;
  for (const match of d.matchAll(/([MLCQZHV])([^MLCQZHV]*)/g)) {
    const command = match[1]!;
    const nums = (match[2]!.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (command === "Z") {
      closed = true;
      continue;
    }
    if (command === "M") moves += 1;
    else lines += 1;
    if (command === "H") {
      cx = nums[0] ?? cx;
      points.push([cx, cy]);
    } else if (command === "V") {
      cy = nums[0] ?? cy;
      points.push([cx, cy]);
    } else if (nums.length >= 2) {
      cx = nums[nums.length - 2] ?? cx;
      cy = nums[nums.length - 1] ?? cy;
      points.push([cx, cy]);
    }
  }
  if (points.length < 2) return null;
  const ring =
    closed &&
    points.length > 2 &&
    points[0]![0] === points.at(-1)![0] &&
    points[0]![1] === points.at(-1)![1]
      ? points.slice(0, -1)
      : points;
  const xs = ring.map((point) => point[0]);
  const ys = ring.map((point) => point[1]);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
    ring,
    closed,
    line: !closed && moves === 1 && lines === 1 && ring.length === 2,
  };
}

/** Заголовок, формула и сводка рисуются отдельными объектами PowerPoint. */
function replacedByNativeBlock(shape: Shape, geom: PathGeom): boolean {
  const cx = (geom.minX + geom.maxX) / 2;
  const cy = (geom.minY + geom.maxY) / 2;
  if (
    cx >= SUMMARY_BOX.x - 4 &&
    cy >= SUMMARY_BOX.y - 4 &&
    cy <= SUMMARY_BOX.y + SUMMARY_BOX.h + 6
  ) {
    return true;
  }
  if (shape.label && cy < 120 && cx < 560) return true;
  return !shape.label && geom.maxX < 28 && cy > 85 && cy < 115;
}

export type PptxSlideCopy = {
  title: string;
  formula: boolean;
  summary: boolean;
  numerator?: string;
  denominator?: string;
  summaryGrid?: SlideCell[][];
  logoData?: string;
};

function addSummaryTable(slide: PptxGenJS.Slide, grid: SlideCell[][]) {
  const places = summaryPlacements(grid);
  const covered = new Set<string>();
  for (const place of places) {
    const colSpan = place.cell.colSpan ?? 1;
    const rowSpan = place.cell.rowSpan ?? 1;
    for (let row = 0; row < rowSpan; row += 1) {
      for (let col = 0; col < colSpan; col += 1) {
        if (row === 0 && col === 0) continue;
        covered.add(`${place.row + row}:${place.col + col}`);
      }
    }
  }
  const rows = grid.map((line, row) =>
    line.flatMap((item, col) => {
      if (covered.has(`${row}:${col}`)) return [];
      const place = places.find(
        (entry) => entry.row === row && entry.col === col,
      );
      const cell = place?.cell ?? item;
      return [
        {
          text: cell.text,
          options: {
            fontFace: FONT,
            lang: "ru-RU",
            fontSize: cell.size,
            bold: cell.bold,
            color: colorOf(cell.color),
            fill: { color: colorOf(cell.fill, "FFFFFF") },
            align: place?.align ?? "center",
            valign: "middle" as const,
            colspan: cell.colSpan ?? 1,
            rowspan: cell.rowSpan ?? 1,
            margin: 0.02,
          },
        },
      ];
    }),
  );
  slide.addTable(rows, {
    x: inches(SUMMARY_BOX.x),
    y: inches(SUMMARY_BOX.y),
    w: inches(SUMMARY_BOX.w),
    h: inches(SUMMARY_BOX.h),
    colW: SUMMARY_COLS.map((width) => inches(width)),
    rowH: inches(SUMMARY_BOX.h / Math.max(grid.length, 1)),
    border: { pt: 0.6, color: "1F2F26" },
    fontFace: FONT,
    lang: "ru-RU",
    valign: "middle",
  });
}

function addCopy(slide: PptxGenJS.Slide, copy: PptxSlideCopy) {
  slide.addText(copy.title, {
    x: inches(8),
    y: inches(8),
    w: inches(820),
    h: inches(56),
    fontFace: FONT,
    lang: "ru-RU",
    fontSize: 16,
    color: "2F5496",
    margin: 0,
    valign: "top",
    wrap: true,
  });
  if (copy.formula) {
    slide.addText("=", {
      x: inches(8),
      y: inches(82),
      w: inches(18),
      h: inches(22),
      fontFace: FONT,
      lang: "ru-RU",
      fontSize: 16,
      color: "2F5496",
      margin: 0,
      align: "center",
    });
    slide.addText(copy.numerator?.trim() || DEFAULT_NUMERATOR, {
      x: inches(28),
      y: inches(74),
      w: inches(440),
      h: inches(16),
      fontFace: FONT,
      lang: "ru-RU",
      fontSize: 10,
      color: "2F5496",
      margin: 0,
    });
    slide.addShape("line", {
      x: inches(28),
      y: inches(92),
      w: inches(442),
      h: 0,
      line: { color: "2F5496", width: 0.75 },
    });
    slide.addText(copy.denominator?.trim() || DEFAULT_DENOMINATOR, {
      x: inches(28),
      y: inches(96),
      w: inches(430),
      h: inches(16),
      fontFace: FONT,
      lang: "ru-RU",
      fontSize: 10,
      color: "2F5496",
      margin: 0,
    });
    slide.addText(", %", {
      x: inches(476),
      y: inches(84),
      w: inches(40),
      h: inches(16),
      fontFace: FONT,
      lang: "ru-RU",
      fontSize: 12,
      color: "2F5496",
      margin: 0,
    });
  }
  if (copy.logoData) {
    slide.addImage({
      data: copy.logoData,
      x: inches(SLIDE_LOGO.x),
      y: inches(SLIDE_LOGO.y),
      w: inches(SLIDE_LOGO.w),
      h: inches(SLIDE_LOGO.h),
    });
  }
  if (copy.summary && copy.summaryGrid?.length)
    addSummaryTable(slide, copy.summaryGrid);
}

/** OOXML .pptx: фигуры, подписи и таблица — отдельные объекты PowerPoint (Windows). */
export async function buildEditablePptx(
  shapes: Shape[],
  copy: PptxSlideCopy,
): Promise<Uint8Array> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({
    name: "TF16x9",
    width: inches(SLIDE_PT.width),
    height: inches(SLIDE_PT.height),
  });
  pptx.layout = "TF16x9";
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = copy.title;
  const slide = pptx.addSlide();
  slide.background = { color: "FFFFFF" };

  const seenText = new Set<string>();
  const drawings: Shape[] = [];
  const captions: Shape[] = [];
  for (const shape of shapes) {
    if (shape.image) continue;
    const geom = pathGeom(shape.d);
    if (!geom || replacedByNativeBlock(shape, geom)) continue;
    if (shape.label) captions.push(shape);
    else drawings.push(shape);
  }

  for (const shape of drawings) {
    const geom = pathGeom(shape.d);
    if (!geom) continue;
    const stroke = colorOf(shape.stroke, "FFFFFF");
    const width = shape.width ?? 0.75;
    if (geom.line) {
      const [start, end] = geom.ring;
      if (!start || !end) continue;
      slide.addShape("line", {
        x: inches(Math.min(start[0], end[0])),
        y: inches(Math.min(start[1], end[1])),
        w: inches(Math.abs(end[0] - start[0])),
        h: inches(Math.abs(end[1] - start[1])),
        line: { color: stroke, width },
      });
      continue;
    }
    const boxW = Math.max(geom.maxX - geom.minX, 0.4);
    const boxH = Math.max(geom.maxY - geom.minY, 0.4);
    const fill =
      shape.fill && shape.fill !== "none"
        ? { color: colorOf(shape.fill, "FFFFFF") }
        : undefined;
    if (geom.closed && geom.ring.length === 6) {
      slide.addShape("hexagon", {
        x: inches(geom.minX),
        y: inches(geom.minY),
        w: inches(boxW),
        h: inches(boxH),
        fill,
        line: { color: stroke, width },
      });
      continue;
    }
    slide.addShape("custGeom" as "rect", {
      x: inches(geom.minX),
      y: inches(geom.minY),
      w: inches(boxW),
      h: inches(boxH),
      fill,
      line: { color: stroke, width: Math.max(width, 0.75) },
      points: [
        ...geom.ring.map((point, index) => ({
          x: inches(point[0] - geom.minX),
          y: inches(point[1] - geom.minY),
          moveTo: index === 0,
        })),
        ...(geom.closed ? [{ close: true as const }] : []),
      ],
    });
  }

  for (const shape of captions) {
    if (!shape.label || !shape.bbox) continue;
    const [x0, y0, x1, y1] = shape.bbox;
    const key = `${shape.label}:${Math.round(x0)}:${Math.round(y0)}`;
    if (seenText.has(key)) continue;
    seenText.add(key);
    slide.addText(shape.label, {
      x: inches(x0),
      y: inches(y0),
      w: inches(Math.max(x1 - x0, 8)),
      h: inches(Math.max(y1 - y0, shape.fontSize ?? 8)),
      fontFace: FONT,
      lang: "ru-RU",
      fontSize: shape.fontSize ?? 9,
      color: colorOf(shape.fill),
      align: shape.align ?? "center",
      margin: 0,
      valign: "middle",
      wrap: false,
    });
  }

  addCopy(slide, copy);
  const out = await pptx.write({ outputType: "uint8array" });
  return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
}

export function pptxFile(bytes: Uint8Array): Blob {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return new Blob([copy], {
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
}
