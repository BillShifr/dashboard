import { describe, expect, it } from "vitest";
import { OKRUG_LEGEND_EMU, orgHex } from "@/domain/okrug/catalog";
import { legendCounts, templateOf } from "@/domain/okrug/bands";
import { okrugScene } from "@/domain/okrug/scene/scene";
import { OKRUG_TEMPLATES } from "@/domain/okrug/templates";
import { defaultOkrugPayload } from "@/domain/presets/defaults";
import {
  DEFAULT_NUMERATOR,
  DEFAULT_SUMMARY,
  PERCENT_OVER_FILL,
  PERCENT_UNDER_FILL,
  SLIDE_GREEN_Y,
  SUMMARY_BOX,
  extrasWithSummary,
  percentFillOf,
  summaryFor,
  summaryPlacements,
} from "@/domain/okrug/slide-chrome";
import { EMU_PER_PT, polygonPath } from "@/domain/shared/geometry";

function pathBoxes(paths: string[]) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const d of paths) {
    for (const match of d.matchAll(/([MLCQZHV])([^MLCQZHV]*)/g)) {
      const command = match[1]!;
      const nums = (match[2]!.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      if (command === "Z") continue;
      if (command === "H") xs.push(...nums);
      else if (command === "V") ys.push(...nums);
      else {
        nums.forEach((value, index) => {
          if (index % 2 === 0) xs.push(value);
          else ys.push(value);
        });
      }
    }
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

describe("okrug scene", () => {
  it("uses slide-1 MO geometry on every template", () => {
    for (const template of OKRUG_TEMPLATES) {
      const payload = defaultOkrugPayload(template.id);
      const { shapes } = okrugScene(payload);
      const ids = new Set(
        shapes.map((shape) => shape.facility).filter(Boolean),
      );
      expect(ids.size, template.id).toBe(71);
      expect(
        shapes.some((shape) => shape.facility === "810001"),
        template.id,
      ).toBe(true);
    }
    const openPath = polygonPath(orgHex("810001", 1).points);
    expect(
      okrugScene(defaultOkrugPayload("spread-doctors")).shapes.some(
        (shape) => shape.facility === "810001" && shape.d === openPath,
      ),
    ).toBe(true);
  });

  it("keeps salary honeycomb clear of the summary and the green rule", () => {
    const { shapes } = okrugScene(defaultOkrugPayload("salary-doctors"));
    const boxes = pathBoxes(
      shapes.filter((shape) => shape.facility && !shape.label).map((s) => s.d),
    );
    expect(boxes.maxX).toBeLessThan(SUMMARY_BOX.x - 4);
    expect(boxes.maxY).toBeLessThan(SUMMARY_BOX.y + 2);
    expect(boxes.minY).toBeGreaterThan(114);
    expect(SUMMARY_BOX.y + SUMMARY_BOX.h).toBeLessThan(SLIDE_GREEN_Y - 8);
  });

  it("merges the summary title and the date headers", () => {
    const places = summaryPlacements(DEFAULT_SUMMARY);
    const title = places.find((place) => place.cell.text.startsWith("Топ МО"));
    expect(title?.h).toBeCloseTo(SUMMARY_BOX.h / 2);
    expect(places.some((place) => place.row === 4 && place.col === 0)).toBe(
      false,
    );
    const date = places.find((place) => place.row === 0 && place.col === 1);
    expect(date?.w).toBe(46 + 56);
    expect(places.some((place) => place.row === 0 && place.col === 2)).toBe(
      false,
    );
    const name = places.find((place) => place.row === 3 && place.col === 2);
    expect(name?.w).toBe(56 + 56 + 56);
    const fact = places.find((place) => place.cell.text === "196,3%");
    expect(fact?.cell.fill).toBe(PERCENT_OVER_FILL);
  });

  it("keeps a separate summary table per salary slide", () => {
    const doctors = defaultOkrugPayload("salary-doctors");
    const midGrid = summaryFor(doctors).map((row) =>
      row.map((cell) => ({ ...cell })),
    );
    midGrid[0]![0] = { ...midGrid[0]![0]!, text: "Средний персонал" };
    const mid = {
      ...doctors,
      templateId: "salary-mid" as const,
      extras: extrasWithSummary(doctors.extras, "salary-mid", midGrid),
    };
    expect(summaryFor(mid)[0]![0]!.text).toBe("Средний персонал");
    expect(summaryFor(doctors)[0]![0]!.text).toBe("Параметр");
  });

  it("fills a percent cell from its value", () => {
    expect(percentFillOf("204,8%")?.fill).toBe(PERCENT_OVER_FILL);
    expect(percentFillOf("100%")?.fill).toBe(PERCENT_OVER_FILL);
    expect(percentFillOf("100,0%")?.fill).toBe(PERCENT_OVER_FILL);
    expect(percentFillOf("+103,5%")?.fill).toBe(PERCENT_OVER_FILL);
    expect(percentFillOf("99,9%")?.fill).toBe(PERCENT_UNDER_FILL);
    expect(percentFillOf("0%")?.fill).toBe(PERCENT_UNDER_FILL);
    expect(percentFillOf("  87 %")?.fill).toBe(PERCENT_UNDER_FILL);
    expect(percentFillOf("Сур-я ГКП №2 (150,5%)")).toBeNull();
    expect(percentFillOf("Параметр")).toBeNull();
    expect(percentFillOf("")).toBeNull();
  });

  it("does not reuse the doctors summary on mid and junior slides", () => {
    const doctors = defaultOkrugPayload("salary-doctors");
    const grid = summaryFor(doctors).map((row) =>
      row.map((cell) => ({ ...cell })),
    );
    grid[0]![0] = { ...grid[0]![0]!, text: "Только врачи" };
    const extras = extrasWithSummary(doctors.extras, "salary-doctors", grid);
    expect(extras.summary?.[0]?.[0]?.text).toBe("Только врачи");
    expect(
      summaryFor({
        ...doctors,
        extras,
      })[0]![0]!.text,
    ).toBe("Только врачи");
    expect(
      summaryFor({
        ...doctors,
        templateId: "salary-mid",
        extras,
      })[0]![0]!.text,
    ).toBe("Параметр");
    expect(
      summaryFor({
        ...doctors,
        templateId: "salary-junior",
        extras,
      })[0]![0]!.text,
    ).toBe("Параметр");
    expect(
      summaryFor({
        ...doctors,
        templateId: "salary-mid",
        extras: { ...extras, summaries: { "salary-mid": [] } },
      })[0]![0]!.text,
    ).toBe("Параметр");
  });

  it("prints the formula numerator on the exported slide", () => {
    const { shapes } = okrugScene(defaultOkrugPayload());
    expect(shapes.some((shape) => shape.label === DEFAULT_NUMERATOR)).toBe(
      true,
    );
    expect(
      shapes.some((shape) => shape.label === "?" || shape.label === "="),
    ).toBe(false);
    expect(
      shapes.some((shape) => shape.image?.href === "/tfoms-logo.jpg"),
    ).toBe(true);
  });

  it("hides formula and summary on spread and OMS slides", () => {
    for (const id of [
      "spread-doctors",
      "spread-mid",
      "spread-junior",
      "oms-residuals",
    ] as const) {
      const exported = okrugScene(defaultOkrugPayload(id));
      const live = okrugScene(defaultOkrugPayload(id), null, {
        interactive: true,
      });
      for (const { shapes } of [exported, live]) {
        expect(
          shapes.some((shape) => shape.label === DEFAULT_NUMERATOR),
          id,
        ).toBe(false);
        expect(
          shapes.some((shape) => shape.label === "Параметр"),
          id,
        ).toBe(false);
        expect(
          shapes.some((shape) => shape.label === "?" || shape.label === "="),
          id,
        ).toBe(false);
      }
    }
  });

  it("keeps formula and summary on every salary slide and never prints ?", () => {
    for (const id of [
      "salary-doctors",
      "salary-mid",
      "salary-junior",
    ] as const) {
      const exported = okrugScene(defaultOkrugPayload(id));
      expect(
        exported.shapes.some((shape) => shape.label === DEFAULT_NUMERATOR),
        id,
      ).toBe(true);
      expect(
        exported.shapes.some((shape) => shape.label === "Параметр"),
        id,
      ).toBe(true);
      expect(
        exported.shapes.some((shape) => shape.d === "M10,93 L22,93"),
        id,
      ).toBe(true);
      for (const options of [{}, { interactive: true }]) {
        const { shapes } = okrugScene(defaultOkrugPayload(id), null, options);
        expect(
          shapes.some((shape) => shape.label === "?" || shape.label === "="),
          `${id} ${JSON.stringify(options)}`,
        ).toBe(false);
      }
    }
  });

  it("places legend captions to the right of swatches", () => {
    for (const template of OKRUG_TEMPLATES) {
      const payload = defaultOkrugPayload(template.id);
      const legendSlide = templateOf(payload).slide;
      const { shapes } = okrugScene(payload);
      const slots = OKRUG_LEGEND_EMU[legendSlide as 1 | 2 | 3 | 4 | 5 | 6 | 7];
      const legend = legendCounts(payload);
      slots.forEach((slot, index) => {
        const x = slot.x / EMU_PER_PT;
        const w = slot.w / EMU_PER_PT;
        const slotRight = x + w;
        const caption = legend[index]?.band.label;
        if (!caption) return;
        const captions = shapes.filter(
          (s) => s.label === caption && s.bbox && s.bbox[0]! > slotRight + 2,
        );
        expect(
          captions.length,
          `${template.id} legend ${index} «${caption}»`,
        ).toBeGreaterThan(0);
      });
    }
  });
});
