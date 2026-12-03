import {
  OKRUG_LEGEND_EMU,
  OKRUG_ORGS,
  OKRUG_SLIDE_SIZE,
  orgHex,
  type OkrugSlideNo,
} from "@/domain/okrug/catalog";
import {
  legendCounts,
  paintOf,
  templateOf,
  visibleStroke,
} from "@/domain/okrug/bands";
import type { OkrugPayload } from "@/domain/presets/schema";
import { contrast } from "@/domain/shared/color";
import {
  applyFit,
  EMU_PER_PT,
  fitToSlot,
  officeHexagonFromEmu,
  polygonPath,
} from "@/domain/shared/geometry";
import {
  drawSlideChrome,
  formulaOf,
  resolveChrome,
  slideChromeFlags,
  SUMMARY_BOX,
  summaryFor,
} from "@/domain/okrug/slide-chrome";
import { glyphAdvanceWidth, textShape } from "@/domain/shared/text";
import type { Shape } from "@/domain/shared/types";

/** Единая геометрия сот региона — как на слайде 1; легенда остаётся по номеру слайда. */
const OKRUG_MAP_LAYOUT_SLIDE: OkrugSlideNo = 1;

/** Под формулой и над полосой легенды. 1,5× макета шире слайда, поэтому масштаб упирается в этот прямоугольник. */
const HONEYCOMB_SLOT = { x: 12, y: 128, w: 936, h: 350 } as const;

const LEGEND_LEFT = 16;
const LEGEND_SWATCH = 20;
const LEGEND_PITCH = 132;
const LEGEND_FONT = 7.2;
const LEGEND_PAD = 4;
/** Правее этого края легенда заезжает на сводку. */
const LEGEND_RIGHT = SUMMARY_BOX.x - 6;

function legendUnit(label: string): number {
  return glyphAdvanceWidth(label) / 1000;
}

/** Один шаг, пока подписи помещаются левее сводки. Иначе один меньший кегль на весь ряд. */
function legendAnchors(
  labels: readonly string[],
): { x: number; size: number; maxWidth: number }[] {
  const drawn = (label: string) =>
    Math.min(100, legendUnit(label) * LEGEND_FONT);
  const pitchFits = labels.every(
    (label, index) =>
      LEGEND_LEFT +
        index * LEGEND_PITCH +
        LEGEND_SWATCH +
        LEGEND_PAD +
        drawn(label) <=
      LEGEND_RIGHT,
  );
  if (pitchFits) {
    return labels.map((_, index) => ({
      x: LEGEND_LEFT + index * LEGEND_PITCH,
      size: LEGEND_FONT,
      maxWidth: 100,
    }));
  }

  const minGap = 8;
  const count = Math.max(labels.length, 1);
  const available = LEGEND_RIGHT - LEGEND_LEFT;
  const chrome =
    count * (LEGEND_SWATCH + LEGEND_PAD) + Math.max(count - 1, 0) * minGap;
  const share = Math.max((available - chrome) / count, 12);
  const widest = Math.max(...labels.map(legendUnit), 0.01);
  const size = Math.min(LEGEND_FONT, share / widest);
  let cursor = LEGEND_LEFT;
  return labels.map((label, index) => {
    const maxWidth = Math.max(legendUnit(label) * size, 1);
    const anchor = { x: cursor, size, maxWidth };
    cursor +=
      LEGEND_SWATCH +
      LEGEND_PAD +
      maxWidth +
      (index < labels.length - 1 ? minGap : 0);
    return anchor;
  });
}

function honeycombFit() {
  const boxes = OKRUG_ORGS.map((org) => orgHex(org.id, OKRUG_MAP_LAYOUT_SLIDE));
  const minX = Math.min(...boxes.map((box) => box.x));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.x + box.w));
  const maxY = Math.max(...boxes.map((box) => box.y + box.h));
  return fitToSlot(
    { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
    HONEYCOMB_SLOT,
    { maxScale: 1.5 },
  );
}

function pptHex(
  points: readonly (readonly [number, number])[],
  fill: string,
  stroke: string,
  width: number,
  facility?: string,
): Shape {
  return {
    d: polygonPath(points),
    fill,
    stroke,
    width,
    linejoin: "miter",
    facility,
  };
}

export function okrugScene(
  payload: OkrugPayload,
  selectedId: string | null = null,
  options: { interactive?: boolean } = {},
): { shapes: Shape[]; width: number; height: number } {
  const template = templateOf(payload);
  const legendSlide = template.slide as OkrugSlideNo;
  const chrome = slideChromeFlags(payload.templateId);
  const hexFit = honeycombFit();
  const shapes: Shape[] = [
    {
      d: `M0,0L${OKRUG_SLIDE_SIZE.width},0L${OKRUG_SLIDE_SIZE.width},${OKRUG_SLIDE_SIZE.height}L0,${OKRUG_SLIDE_SIZE.height}Z`,
      fill: "#FFFFFF",
    },
  ];

  shapes.push(
    ...drawSlideChrome(
      resolveChrome({
        title: payload.title || template.defaultTitle,
        numerator: formulaOf(payload).numerator,
        denominator: formulaOf(payload).denominator,
        summary: summaryFor(payload),
      }),
      { text: !options.interactive, ...chrome },
    ),
  );

  for (const org of OKRUG_ORGS) {
    const box = orgHex(org.id, OKRUG_MAP_LAYOUT_SLIDE);
    const paint = paintOf(payload, org.id);
    const fill = paint.fill;
    const ink = contrast(fill);
    const stroke = selectedId === org.id ? "#1F2F26" : paint.stroke;
    const fittedPoints = box.points.map(([x, y]) => applyFit(x, y, hexFit));
    shapes.push(
      pptHex(
        fittedPoints,
        fill,
        stroke,
        selectedId === org.id ? 1.8 : 0.75 * hexFit.scale,
        org.id,
      ),
    );
    const cx = box.x * hexFit.scale + hexFit.dx + (box.w * hexFit.scale) / 2;
    const cy = box.y * hexFit.scale + hexFit.dy + (box.h * hexFit.scale) / 2;
    const lines = org.lines.length ? org.lines : [org.label];
    const size =
      (lines.length > 2 ? 6.2 : lines.length === 2 ? 7.4 : 8.2) * hexFit.scale;
    lines.forEach((line, i) => {
      shapes.push({
        ...textShape(
          line,
          cx,
          cy + (i - (lines.length - 1) / 2) * (size + 1.1) + 1.4,
          size,
          box.w * 0.72 * hexFit.scale,
          ink,
        ),
        facility: org.id,
      });
    });
  }

  const legend = legendCounts(payload);
  const slots = OKRUG_LEGEND_EMU[legendSlide];
  const labels = slots.map((_, index) => legend[index]?.band.label ?? "");
  const anchors = legendAnchors(labels);
  const legendY = HONEYCOMB_SLOT.y + HONEYCOMB_SLOT.h + 6;
  slots.forEach((slot, index) => {
    const entry = legend[index];
    const fill = entry?.band.color ?? slot.color;
    const count = entry?.count ?? 0;
    const label = labels[index] ?? "";
    const anchor = anchors[index] ?? {
      x: LEGEND_LEFT,
      size: LEGEND_FONT,
      maxWidth: 100,
    };
    const x = anchor.x;
    const y = legendY;
    shapes.push({
      ...pptHex(
        officeHexagonFromEmu(
          x * EMU_PER_PT,
          y * EMU_PER_PT,
          LEGEND_SWATCH * EMU_PER_PT,
          LEGEND_SWATCH * EMU_PER_PT,
        ),
        fill,
        visibleStroke(fill, "#FFFFFF"),
        0.75,
      ),
      role: "legend",
    });
    shapes.push(
      textShape(
        String(count),
        x + LEGEND_SWATCH / 2,
        y + LEGEND_SWATCH / 2 + 1.2,
        8,
        LEGEND_SWATCH * 0.7,
        contrast(fill),
      ),
    );
    shapes.push(
      textShape(
        label,
        x + LEGEND_SWATCH + LEGEND_PAD,
        y + LEGEND_SWATCH / 2 + 1.2,
        anchor.size,
        anchor.maxWidth,
        "#1F2F26",
        "left",
      ),
    );
  });

  return {
    shapes,
    width: OKRUG_SLIDE_SIZE.width,
    height: OKRUG_SLIDE_SIZE.height,
  };
}

export function orgTitle(id: string): string {
  const org = OKRUG_ORGS.find((o) => o.id === id);
  return org ? `${org.label} · ${org.name}` : id;
}
