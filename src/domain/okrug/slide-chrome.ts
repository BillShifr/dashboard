import type { OkrugPayload } from "@/domain/presets/schema";
import { rectPath } from "@/domain/shared/geometry";
import { glyphAdvanceWidth, textShape } from "@/domain/shared/text";
import type { Shape } from "@/domain/shared/types";

export const SLIDE_LOGO = {
  href: "/tfoms-logo.jpg",
  x: 859,
  y: 2,
  w: 69,
  h: 68,
} as const;

export const DEFAULT_NUMERATOR =
  "средняя фактическая ЗП по категории за 9 месяцев 2026 года";
export const DEFAULT_DENOMINATOR =
  "среднемесячный доход от трудовой деятельности по категории";

export type SlideCell = {
  text: string;
  bold: boolean;
  size: number;
  color: string;
  fill: string;
  colSpan?: number;
  rowSpan?: number;
};

const cell = (text: string, patch: Partial<SlideCell> = {}): SlideCell => ({
  text,
  bold: false,
  size: 9,
  color: "#1F2F26",
  fill: "#FFFFFF",
  ...patch,
});

/** Сетка сводки справа снизу, как объект на слайде 1. */
export const DEFAULT_SUMMARY: SlideCell[][] = [
  [
    cell("Параметр", { bold: true, size: 8 }),
    cell("на 01.01.2026 г.", { bold: true, size: 8 }),
    cell(""),
    cell("на 01.10.2026 г.", { bold: true, size: 8 }),
    cell(""),
  ],
  [
    cell("Целевой показатель", { bold: true, size: 8 }),
    cell("212,89", { bold: true, size: 8 }),
    cell(""),
    cell("220,35", { bold: true, size: 8 }),
    cell("+103,5%", { bold: true, size: 8, color: "#1B7A3A" }),
  ],
  [
    cell("Фактическое значение", { bold: true, size: 8 }),
    cell("218,00", { bold: true, size: 8 }),
    cell("204,8%", { bold: true, size: 8, fill: "#92D050" }),
    cell("216,29", { bold: true, size: 8 }),
    cell("196,3%", { bold: true, size: 8, fill: "#92D050" }),
  ],
  [
    cell("Топ МО ХМАО — Югры, требующих улучшения показателей", {
      bold: true,
      size: 8,
    }),
    cell("1"),
    cell("Сур-я ГКП №2 (150,5%)", { bold: true, color: "#C00000" }),
    cell(""),
    cell(""),
  ],
  [
    cell(""),
    cell("2"),
    cell("Нижн-я ГДСП (151,3%)", { bold: true, color: "#C00000" }),
    cell(""),
    cell(""),
  ],
  [
    cell(""),
    cell("3"),
    cell("Сур-я РП (151,8%)", { bold: true, color: "#C00000" }),
    cell(""),
    cell(""),
  ],
];

export const PERCENT_OVER_FILL = "#92D050";
export const PERCENT_UNDER_FILL = "#E85D5D";

/** Ячейка, где весь текст — процент: >100% зелёная, <100% красная. */
export function percentFillOf(
  text: string,
): { fill: string; color: string } | null {
  const match = text.trim().match(/^[+\-−]?(\d+(?:[.,]\d+)?)\s*%$/);
  if (!match) return null;
  const value = Number(match[1]!.replace(",", "."));
  if (!Number.isFinite(value)) return null;
  if (value >= 100) return { fill: PERCENT_OVER_FILL, color: "#1F2F26" };
  return { fill: PERCENT_UNDER_FILL, color: "#FFFFFF" };
}

export function applyPercentFill(item: SlideCell): SlideCell {
  const painted = percentFillOf(item.text);
  return painted ? { ...item, ...painted } : item;
}

export function slideChromeFlags(templateId: string): {
  formula: boolean;
  summary: boolean;
  spreadHeader: boolean;
} {
  const salary = templateId.startsWith("salary-");
  return {
    formula: salary,
    summary: salary,
    spreadHeader: templateId.startsWith("spread-"),
  };
}

export function summaryFor(payload: OkrugPayload): SlideCell[][] {
  const keyed = payload.extras.summaries?.[payload.templateId];
  if (keyed?.length) return keyed;
  if (payload.templateId === "salary-doctors" && payload.extras.summary?.length)
    return payload.extras.summary;
  return DEFAULT_SUMMARY;
}

export function extrasWithSummary(
  extras: OkrugPayload["extras"],
  templateId: OkrugPayload["templateId"],
  summary: SlideCell[][],
): OkrugPayload["extras"] {
  return {
    ...extras,
    summaries: { ...extras.summaries, [templateId]: summary },
    ...(templateId === "salary-doctors" ? { summary } : {}),
  };
}

export const SLIDE_GREEN_Y = 512;
/** Ниже формулы, левее сводки — слот геокарты. */
export const MAP_FIT_SLOT = { x: 16, y: 128, w: 580, h: 300 } as const;
export const MAP_FIT_SLOT_OPEN = { x: 16, y: 128, w: 900, h: 360 } as const;
export const MAP_FIT_SOURCE = { x: 4, y: 6, w: 490, h: 290 } as const;
/** Соты при нижней таблице: не заезжать на сводку и линию. */
export const HEX_FIT_SLOT_WITH_SUMMARY = {
  x: 22,
  y: 124,
  w: 572,
  h: 218,
} as const;
export const HEX_FIT_SLOT_OPEN = { x: 16, y: 124, w: 920, h: 370 } as const;
/** Над зелёной линией, с зазором. */
export const SUMMARY_BOX = { x: 612, y: 352, w: 328, h: 141 } as const;
/** Верхние три строки сводки на слайдах разброса: цифры правятся, проценты красятся. */
export const SPREAD_HEADER_BOX = { x: 16, y: 66, w: 520, h: 46 } as const;
export const SUMMARY_COLS = [118, 46, 56, 56, 56] as const;

export type SummaryPlacement = {
  row: number;
  col: number;
  cell: SlideCell;
  x: number;
  y: number;
  w: number;
  h: number;
  align: "left" | "center";
};

function columnOffset(col: number) {
  return SUMMARY_COLS.slice(0, col).reduce((sum, width) => sum + width, 0);
}

/** Форма сводки со слайда 1: даты на две колонки, подпись топа на три строки, названия МО до правого края. */
function templateSpan(
  rows: number,
  cols: number,
  row: number,
  col: number,
): { colSpan: number; rowSpan: number } {
  if (rows !== 6 || cols !== 5) return { colSpan: 1, rowSpan: 1 };
  if (row === 0 && (col === 1 || col === 3)) return { colSpan: 2, rowSpan: 1 };
  if (row === 1 && col === 1) return { colSpan: 2, rowSpan: 1 };
  if (row === 3 && col === 0) return { colSpan: 1, rowSpan: 3 };
  if (row >= 3 && col === 2) return { colSpan: 3, rowSpan: 1 };
  return { colSpan: 1, rowSpan: 1 };
}

function cellAlign(
  row: number,
  col: number,
  colSpan: number,
  rowSpan: number,
): "left" | "center" {
  if (row === 0 || (col === 0 && rowSpan > 1)) return "center";
  if (col === 0 || colSpan >= 3) return "left";
  return "center";
}

export function summaryPlacements(
  summary: SlideCell[][],
  box: { x: number; y: number; w: number; h: number } = SUMMARY_BOX,
): SummaryPlacement[] {
  const rowCount = summary.length || 1;
  const colCount = summary[0]?.length ?? 0;
  const rowH = box.h / rowCount;
  const covered = new Set<string>();
  const placements: SummaryPlacement[] = [];

  summary.forEach((row, rowIndex) => {
    row.forEach((item, colIndex) => {
      if (covered.has(`${rowIndex}:${colIndex}`)) return;
      const span = templateSpan(rowCount, colCount, rowIndex, colIndex);
      for (let dr = 0; dr < span.rowSpan; dr += 1) {
        for (let dc = 0; dc < span.colSpan; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          covered.add(`${rowIndex + dr}:${colIndex + dc}`);
        }
      }
      placements.push({
        row: rowIndex,
        col: colIndex,
        cell: applyPercentFill({ ...item, ...span }),
        x: box.x + columnOffset(colIndex),
        y: box.y + rowIndex * rowH,
        w: columnOffset(colIndex + span.colSpan) - columnOffset(colIndex),
        h: rowH * span.rowSpan,
        align: cellAlign(rowIndex, colIndex, span.colSpan, span.rowSpan),
      });
    });
  });

  return placements;
}

/** Строки «Параметр / целевой / факт» — верх сводки, без списка МО. */
export function spreadHeaderPlacements(
  summary: SlideCell[][],
): SummaryPlacement[] {
  return summaryPlacements(summary.slice(0, 3), SPREAD_HEADER_BOX);
}

export function wrapSlideText(text: string, size: number, maxWidth: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const widthOf = (line: string) => (glyphAdvanceWidth(line) * size) / 1000;
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (current && widthOf(trial) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = trial;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function resolveChrome(input: {
  title: string;
  numerator?: string;
  denominator?: string;
  summary?: SlideCell[][];
}) {
  return {
    title: input.title,
    numerator: input.numerator?.trim() ? input.numerator : DEFAULT_NUMERATOR,
    denominator: input.denominator?.trim()
      ? input.denominator
      : DEFAULT_DENOMINATOR,
    summary: input.summary?.length ? input.summary : DEFAULT_SUMMARY,
  };
}

function formulaLine(): Shape {
  return {
    d: "M28,96 L470,96",
    fill: "none",
    stroke: "#2F5496",
    width: 1.15,
    role: "formula-line",
  };
}

export function drawSlideChrome(
  chrome: ReturnType<typeof resolveChrome>,
  options: {
    text: boolean;
    formula?: boolean;
    summary?: boolean;
    spreadHeader?: boolean;
  },
): Shape[] {
  const formula = options.formula !== false;
  const summary = options.summary !== false;
  const shapes: Shape[] = [];
  shapes.push({
    d: `M15,71 L930,71`,
    fill: "none",
    stroke: "#2F5496",
    width: 1.4,
  });
  shapes.push({
    d: `M12,${SLIDE_GREEN_Y} L940,${SLIDE_GREEN_Y}`,
    fill: "none",
    stroke: "#70AD47",
    width: 3,
  });
  if (options.text) {
    shapes.push({
      d: "M0,0",
      fill: "none",
      image: { ...SLIDE_LOGO },
    });
  }

  if (formula) {
    shapes.push(formulaLine());
    shapes.push({
      ...textShape(", %", 476, 96, 11, 40, "#2F5496", "left"),
      role: "chrome-text",
    });
  }
  if (options.text) {
    shapes.push({
      ...textShape(chrome.title, 8, 36, 13, 790, "#2F5496", "left"),
      role: "chrome-text",
    });
    if (formula) {
      shapes.push({
        ...textShape(chrome.numerator, 28, 88, 9, 470, "#2F5496", "left"),
        role: "chrome-text",
      });
      shapes.push({
        ...textShape(chrome.denominator, 28, 108, 9, 430, "#2F5496", "left"),
        role: "chrome-text",
      });
    }
  }

  if (!summary) {
    if (options.spreadHeader) {
      shapes.push(
        ...summaryShapes(
          spreadHeaderPlacements(chrome.summary),
          options.text,
          "summary",
        ),
      );
    }
    if (options.text) {
      shapes.push(textShape("1", 900, 528, 10, 20, "#1F2F26"));
    }
    return shapes;
  }

  shapes.push(
    ...summaryShapes(
      summaryPlacements(chrome.summary),
      options.text,
      "summary",
    ),
  );

  if (options.text) {
    shapes.push(textShape("1", 900, 528, 10, 20, "#1F2F26"));
  }
  return shapes;
}

function summaryShapes(
  places: SummaryPlacement[],
  text: boolean,
  role: Shape["role"],
): Shape[] {
  const shapes: Shape[] = [];
  for (const place of places) {
    const { cell: item, x, y, w, h, align } = place;
    shapes.push({
      d: rectPath(x, y, w, h),
      fill: item.fill,
      stroke: "#1F2F26",
      width: 0.6,
      role,
    });
    if (!text || !item.text) continue;
    const pad = 4;
    const lines = wrapSlideText(item.text, item.size, w - pad * 2);
    const lineH = item.size * 1.2;
    let baseline = y + (h - lines.length * lineH) / 2 + item.size * 0.82;
    for (const line of lines) {
      const tx = align === "center" ? x + w / 2 : x + pad;
      const glyph = {
        ...textShape(
          line,
          tx,
          baseline,
          item.size,
          w - pad * 2,
          item.color,
          align,
        ),
        role,
      };
      shapes.push(glyph);
      if (item.bold) {
        shapes.push({
          ...textShape(
            line,
            tx + 0.35,
            baseline,
            item.size,
            w - pad * 2,
            item.color,
            align,
          ),
          role,
        });
      }
      baseline += lineH;
    }
  }
  return shapes;
}
