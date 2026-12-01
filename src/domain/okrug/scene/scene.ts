import {
  OKRUG_LEGEND_EMU,
  OKRUG_ORGS,
  OKRUG_SLIDE_SIZE,
  orgHex,
  type OkrugSlideNo,
} from "@/domain/okrug/catalog";
import { legendCounts, paintOf, templateOf } from "@/domain/okrug/bands";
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
  HEX_FIT_SLOT_OPEN,
  HEX_FIT_SLOT_WITH_SUMMARY,
  resolveChrome,
  slideChromeFlags,
  summaryFor,
} from "@/domain/okrug/slide-chrome";
import { textShape } from "@/domain/shared/text";
import type { Shape } from "@/domain/shared/types";

/** Единая геометрия сот региона — как на слайде 1; легенда остаётся по номеру слайда. */
const OKRUG_MAP_LAYOUT_SLIDE: OkrugSlideNo = 1;

function honeycombFit(showSummary: boolean) {
  const boxes = OKRUG_ORGS.map((org) => orgHex(org.id, OKRUG_MAP_LAYOUT_SLIDE));
  const minX = Math.min(...boxes.map((box) => box.x));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.x + box.w));
  const maxY = Math.max(...boxes.map((box) => box.y + box.h));
  const slot = showSummary ? HEX_FIT_SLOT_WITH_SUMMARY : HEX_FIT_SLOT_OPEN;
  const transform = fitToSlot(
    { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
    slot,
    { maxScale: 1 },
  );
  if (
    transform.scale === 1 &&
    minX >= slot.x &&
    minY >= slot.y &&
    maxX <= slot.x + slot.w &&
    maxY <= slot.y + slot.h
  ) {
    return { scale: 1, dx: 0, dy: 0 };
  }
  return transform;
}

function legendLabelX(
  slotX: number,
  slotW: number,
): { x: number; align: "left" | "center" } {
  const mid = slotX + slotW / 2;
  const slideMid = OKRUG_SLIDE_SIZE.width / 2;
  if (mid <= slideMid) {
    return { x: slotX + slotW + 8, align: "left" };
  }
  return { x: slotX + slotW + 8, align: "left" };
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
  const hexFit = honeycombFit(chrome.summary);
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
        numerator: payload.extras.numerator,
        denominator: payload.extras.denominator,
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
  slots.forEach((slot, index) => {
    const entry = legend[index];
    const fill = entry?.band.color ?? slot.color;
    const count = entry?.count ?? 0;
    const label = entry?.band.label ?? "";
    const x = slot.x / EMU_PER_PT;
    const y = slot.y / EMU_PER_PT;
    const w = slot.w / EMU_PER_PT;
    const h = slot.h / EMU_PER_PT;
    shapes.push(
      pptHex(
        officeHexagonFromEmu(slot.x, slot.y, slot.w, slot.h),
        fill,
        "#FFFFFF",
        0.75,
      ),
    );
    const lx = x + w / 2;
    const ly = y + h / 2 + 1.4;
    shapes.push(textShape(String(count), lx, ly, 9, w * 0.7, contrast(fill)));
    const { x: labelX, align: labelAlign } = legendLabelX(x, w);
    shapes.push(textShape(label, labelX, ly, 7.2, 220, "#1F2F26", labelAlign));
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
