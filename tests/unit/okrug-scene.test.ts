import { describe, expect, it } from "vitest";
import { orgHex } from "@/domain/okrug/catalog";
import { legendCounts } from "@/domain/okrug/bands";
import { okrugScene } from "@/domain/okrug/scene/scene";
import { OKRUG_COLORS, OKRUG_TEMPLATES } from "@/domain/okrug/templates";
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
  });

  it("keeps honeycomb and the first legend swatch in the same place on every slide", () => {
    const scenes = OKRUG_TEMPLATES.map((template) =>
      okrugScene(defaultOkrugPayload(template.id)),
    );
    const hex = (index: number) =>
      scenes[index]!.shapes.find(
        (shape) => shape.facility === "810001" && !shape.label,
      )!.d;
    const swatch = (index: number) =>
      scenes[index]!.shapes.find((shape) => shape.role === "legend")!.d;
    for (let index = 1; index < scenes.length; index += 1) {
      expect(hex(index)).toBe(hex(0));
      expect(swatch(index)).toBe(swatch(0));
    }
  });

  it("enlarges every honeycomb toward one and a half, inside the slide", () => {
    const native = orgHex("810001", 1);
    for (const id of [
      "salary-doctors",
      "spread-doctors",
      "oms-residuals",
    ] as const) {
      const { shapes } = okrugScene(defaultOkrugPayload(id));
      const hex = shapes.find(
        (shape) => shape.facility === "810001" && !shape.label,
      );
      const box = pathBoxes([hex!.d]);
      expect(box.maxX - box.minX, id).toBeGreaterThan(native.w * 1.2);
      expect(box.maxY, id).toBeLessThan(SLIDE_GREEN_Y - 28);
      expect(box.minY, id).toBeGreaterThan(100);
    }
  });

  it("keeps the salary summary on the slide and above the green rule", () => {
    const { shapes } = okrugScene(defaultOkrugPayload("salary-doctors"));
    expect(shapes.some((shape) => shape.label === "Параметр")).toBe(true);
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

  it("keeps the salary honeycomb on spread and OMS", () => {
    const canon = okrugScene(defaultOkrugPayload("salary-doctors"));
    const canonHex = canon.shapes.find(
      (shape) => shape.facility === "810001" && !shape.label,
    )!.d;
    for (const id of ["spread-doctors", "oms-residuals"] as const) {
      const { shapes } = okrugScene(defaultOkrugPayload(id));
      expect(
        shapes.find((shape) => shape.facility === "810001" && !shape.label)?.d,
        id,
      ).toBe(canonHex);
    }
  });

  it("drops the formula and the summary on every spread slide", () => {
    for (const id of [
      "spread-doctors",
      "spread-mid",
      "spread-junior",
    ] as const) {
      const { shapes } = okrugScene(defaultOkrugPayload(id));
      expect(
        shapes.some((shape) => shape.role === "formula-line"),
        id,
      ).toBe(false);
      expect(
        shapes.some((shape) => shape.label === DEFAULT_NUMERATOR),
        id,
      ).toBe(false);
      expect(
        shapes.some((shape) => shape.label === "Параметр"),
        id,
      ).toBe(false);
    }
    for (const id of ["salary-mid", "oms-residuals"] as const) {
      const { shapes } = okrugScene(defaultOkrugPayload(id));
      expect(
        shapes.some((shape) => shape.role === "formula-line"),
        id,
      ).toBe(true);
      expect(
        shapes.some((shape) => shape.label === "Параметр"),
        id,
      ).toBe(true);
    }
  });

  it("keeps the top honeycomb below the fraction line", () => {
    const { shapes } = okrugScene(defaultOkrugPayload("salary-doctors"));
    const boxes = pathBoxes(
      shapes.filter((shape) => shape.facility && !shape.label).map((s) => s.d),
    );
    expect(boxes.minY).toBeGreaterThan(120);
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
        exported.shapes.filter((shape) => shape.d === "M28,96 L470,96"),
        id,
      ).toHaveLength(1);
      expect(
        exported.shapes.some((shape) => shape.d === "M10,93 L22,93"),
        id,
      ).toBe(false);
      for (const options of [{}, { interactive: true }]) {
        const { shapes } = okrugScene(defaultOkrugPayload(id), null, options);
        expect(
          shapes.some((shape) => shape.label === "?" || shape.label === "="),
          `${id} ${JSON.stringify(options)}`,
        ).toBe(false);
      }
    }
  });

  it("places legend captions to the right of swatches and on the slide", () => {
    for (const template of OKRUG_TEMPLATES) {
      const { shapes } = okrugScene(defaultOkrugPayload(template.id));
      const legend = legendCounts(defaultOkrugPayload(template.id));
      legend.forEach((entry, index) => {
        const caption = shapes.find(
          (shape) => shape.label === entry.band.label,
        );
        expect(caption?.bbox, `${template.id} ${index}`).toBeDefined();
        expect(caption!.bbox![1]!).toBeLessThan(SLIDE_GREEN_Y);
        expect(caption!.bbox![0]!).toBeGreaterThan(20);
      });
    }
  });

  it("paints an empty honeycomb gray on every slide", () => {
    for (const template of OKRUG_TEMPLATES) {
      const hex = okrugScene(defaultOkrugPayload(template.id)).shapes.find(
        (shape) => shape.facility === "810001" && !shape.label,
      );
      expect(hex?.fill, template.id).toBe(OKRUG_COLORS.empty);
    }
  });

  it("keeps a white band visible on every slide that uses one", () => {
    for (const id of [
      "salary-junior",
      "spread-junior",
      "oms-residuals",
    ] as const) {
      const payload = defaultOkrugPayload(id);
      payload.extras = {
        ...payload.extras,
        slideValues: { [id]: { "810001": 0 } },
      };
      const hex = okrugScene(payload).shapes.find(
        (shape) => shape.facility === "810001" && !shape.label,
      );
      expect(hex?.fill?.toUpperCase(), id).toBe(OKRUG_COLORS.white);
      expect(hex?.stroke?.toUpperCase(), id).not.toBe(OKRUG_COLORS.white);
    }
  });

  it("keeps every legend clear of the summary table", () => {
    for (const template of OKRUG_TEMPLATES) {
      const { shapes } = okrugScene(defaultOkrugPayload(template.id));
      const legend = legendCounts(defaultOkrugPayload(template.id));
      for (const entry of legend) {
        const captions = shapes.filter(
          (shape) => shape.label === entry.band.label,
        );
        expect(captions.length, template.id).toBeGreaterThan(0);
        for (const caption of captions) {
          const [x0, y0, x1, y1] = caption.bbox!;
          expect(x1, `${template.id} ${entry.band.label}`).toBeLessThanOrEqual(
            SUMMARY_BOX.x - 2,
          );
          expect(y1, template.id).toBeLessThan(SLIDE_GREEN_Y);
          const hits =
            x1 > SUMMARY_BOX.x &&
            x0 < SUMMARY_BOX.x + SUMMARY_BOX.w &&
            y1 > SUMMARY_BOX.y &&
            y0 < SUMMARY_BOX.y + SUMMARY_BOX.h;
          expect(hits, `${template.id} ${entry.band.label}`).toBe(false);
        }
      }
      for (const swatch of shapes.filter((shape) => shape.role === "legend")) {
        const bounds = pathBoxes([swatch.d]);
        expect(bounds.maxX, template.id).toBeLessThanOrEqual(SUMMARY_BOX.x - 2);
        if (swatch.fill?.toUpperCase() === OKRUG_COLORS.white) {
          expect(swatch.stroke?.toUpperCase(), template.id).not.toBe(
            OKRUG_COLORS.white,
          );
        }
      }
    }
  });
});
