import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { legendCounts, slideValue } from "@/domain/okrug/bands";
import { OKRUG_TEMPLATES } from "@/domain/okrug/templates";
import {
  parseOkrugWorkbook,
  mergeOkrugImport,
  templateAfterImport,
} from "@/domain/okrug/import/excel";
import { defaultOkrugPayload } from "@/domain/presets/defaults";
import { parsePresetPayload } from "@/domain/presets/schema";

const fixtures = path.join(process.cwd(), "tests/fixtures/okrug");

async function load(name: string) {
  return readFile(path.join(fixtures, name));
}

describe("okrug excel import", () => {
  it("accepts default okrug payload", () => {
    expect(() =>
      parsePresetPayload("okrug", defaultOkrugPayload()),
    ).not.toThrow();
  });

  it("keeps a manual fill and stroke when excel replaces the metric", async () => {
    const imported = await parseOkrugWorkbook(
      await load("salary-doctors.xlsx"),
    );
    const painted = defaultOkrugPayload();
    painted.extras.appearance = {
      "810001": { fill: "#112233", stroke: "#445566" },
    };
    const payload = mergeOkrugImport(painted, imported);
    expect(payload.extras.appearance?.["810001"]).toEqual({
      fill: "#112233",
      stroke: "#445566",
    });
    expect(slideValue(payload, "810001")).not.toBeNull();
  });

  it("colors doctors achievement as on slide 1", async () => {
    const imported = await parseOkrugWorkbook(
      await load("salary-doctors.xlsx"),
    );
    expect(imported.metric).toBe("doctors");
    expect(Object.keys(imported.values)).toHaveLength(71);
    const payload = mergeOkrugImport(defaultOkrugPayload(), imported);
    const counts = Object.fromEntries(
      legendCounts(payload).map((item) => [item.band.id, item.count]),
    );
    expect(counts).toMatchObject({ ok: 25, y190: 10, y180: 9, low: 27 });
  });

  it("colors mid-level staff as on slide 2", async () => {
    const imported = await parseOkrugWorkbook(await load("salary-mid.xlsx"));
    expect(imported.metric).toBe("mid");
    const payload = mergeOkrugImport(
      defaultOkrugPayload("salary-mid"),
      imported,
    );
    const counts = Object.fromEntries(
      legendCounts(payload).map((item) => [item.band.id, item.count]),
    );
    expect(counts).toMatchObject({ ok: 38, y90: 23, y80: 10, low: 0 });
  });

  it("treats junior zeros as not participating", async () => {
    const imported = await parseOkrugWorkbook(await load("salary-junior.xlsx"));
    expect(imported.metric).toBe("junior");
    const payload = mergeOkrugImport(
      defaultOkrugPayload("salary-junior"),
      imported,
    );
    const counts = Object.fromEntries(
      legendCounts(payload).map((item) => [item.band.id, item.count]),
    );
    expect(counts).toMatchObject({ ok: 11, y90: 8, y80: 12, low: 2, none: 38 });
  });

  it("picks the slide after import without jumping out of the group", () => {
    expect(templateAfterImport("spread-doctors", "doctors")).toBe(
      "spread-doctors",
    );
    expect(templateAfterImport("spread-doctors", "mid")).toBe("spread-mid");
    expect(templateAfterImport("spread-junior", "doctors")).toBe(
      "spread-doctors",
    );
    expect(templateAfterImport("salary-doctors", "mid")).toBe("salary-mid");
    expect(templateAfterImport("salary-junior", "doctors")).toBe(
      "salary-doctors",
    );
    expect(templateAfterImport("spread-mid", "oms")).toBe("oms-residuals");
    expect(templateAfterImport("oms-residuals", "doctors")).toBe(
      "salary-doctors",
    );
    expect(templateAfterImport("oms-residuals", "oms")).toBe("oms-residuals");
  });

  it("stays on the open slide when the file is that slide's metric", async () => {
    const fileByMetric = {
      doctors: "salary-doctors.xlsx",
      mid: "salary-mid.xlsx",
      junior: "salary-junior.xlsx",
      oms: "oms.xlsx",
    } as const;
    for (const template of OKRUG_TEMPLATES) {
      const imported = await parseOkrugWorkbook(
        await load(fileByMetric[template.metric]),
      );
      const payload = mergeOkrugImport(
        defaultOkrugPayload(template.id),
        imported,
      );
      expect(payload.templateId, template.id).toBe(template.id);
    }
  });

  it("keeps every spread slide inside the spread group", async () => {
    const files = [
      await parseOkrugWorkbook(await load("salary-doctors.xlsx")),
      await parseOkrugWorkbook(await load("salary-mid.xlsx")),
      await parseOkrugWorkbook(await load("salary-junior.xlsx")),
    ];
    for (const id of [
      "spread-doctors",
      "spread-mid",
      "spread-junior",
    ] as const) {
      for (const imported of files) {
        const payload = mergeOkrugImport(defaultOkrugPayload(id), imported);
        expect(payload.templateId, `${id} ${imported.metric}`).toMatch(
          /^spread-/,
        );
      }
    }
  });

  it("keeps a spread slide when the file is a salary metric", async () => {
    const imported = await parseOkrugWorkbook(
      await load("salary-doctors.xlsx"),
    );
    const payload = mergeOkrugImport(
      defaultOkrugPayload("spread-doctors"),
      imported,
    );
    expect(payload.templateId).toBe("spread-doctors");
    expect(slideValue(payload, "810001")).not.toBeNull();
    const counts = Object.fromEntries(
      legendCounts(payload).map((item) => [item.band.id, item.count]),
    );
    expect(counts.in + counts.below + counts.above).toBe(71);
  });

  it("moves between spread slides instead of falling back to salary-doctors", async () => {
    const imported = await parseOkrugWorkbook(await load("salary-mid.xlsx"));
    const current = defaultOkrugPayload("spread-doctors");
    current.records["810001"] = {
      ...current.records["810001"]!,
      doctors: 201,
    };
    current.title = "Свой заголовок разброса";
    const payload = mergeOkrugImport(current, imported);
    expect(payload.templateId).toBe("spread-mid");
    expect(payload.title).toBe("Свой заголовок разброса");
    expect(payload.records["810001"]?.doctors).toBe(201);
    expect(slideValue(payload, "810001")).not.toBeNull();
    expect(
      slideValue({ ...payload, templateId: "salary-mid" }, "810001"),
    ).toBeNull();
  });

  it("keeps a custom salary title when the imported metric switches the slide", async () => {
    const imported = await parseOkrugWorkbook(await load("salary-junior.xlsx"));
    const current = defaultOkrugPayload("salary-doctors");
    current.title = "Подпись с экрана";
    const payload = mergeOkrugImport(current, imported);
    expect(payload.templateId).toBe("salary-junior");
    expect(payload.title).toBe("Подпись с экрана");
  });

  it("parses OMS residuals workbook", async () => {
    const imported = await parseOkrugWorkbook(await load("oms.xlsx"));
    expect(imported.metric).toBe("oms");
    const payload = mergeOkrugImport(
      defaultOkrugPayload("oms-residuals"),
      imported,
    );
    const counts = Object.fromEntries(
      legendCounts(payload).map((item) => [item.band.id, item.count]),
    );
    expect(counts.a).toBe(34);
    expect(counts.zero).toBe(1);
    expect(counts.f).toBe(1);
  });
});
