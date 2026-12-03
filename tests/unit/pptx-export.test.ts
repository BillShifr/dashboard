import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildOkrugPptx } from "@/domain/okrug/scene/export";
import {
  defaultOkrugPayload,
  defaultTerritoryPayload,
} from "@/domain/presets/defaults";
import { buildTerritoryPptx } from "@/domain/territory/scene/export";

function texts(xml: string) {
  return [...xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((match) =>
    match[1]!
      .replaceAll("&amp;", "&")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&apos;", "'"),
  );
}

async function slideXml(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files);
  expect(names).toContain("[Content_Types].xml");
  expect(names).toContain("ppt/slides/slide1.xml");
  expect(names.some((name) => name.includes("Apple"))).toBe(false);
  const types = await zip.file("[Content_Types].xml")!.async("string");
  expect(types).toContain(
    "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml",
  );
  const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  expect(xml.includes("\uFFFD")).toBe(false);
  expect(/&(?!amp;|lt;|gt;|quot;|apos;|#)/.test(xml)).toBe(false);
  expect(Buffer.from(xml, "utf8").toString("utf8")).toBe(xml);
  const presentation = await zip.file("ppt/presentation.xml")!.async("string");
  expect(presentation).toContain('cx="12192000"');
  expect(presentation).toContain('cy="6858000"');
  return xml;
}

describe("editable powerpoint export", () => {
  it("writes a windows pptx with hexes, labels and a real table", async () => {
    const payload = defaultOkrugPayload();
    payload.title = "Проверка «ё» №1 — 100% & <кавычки>";
    const xml = await slideXml(await buildOkrugPptx(payload));
    expect(xml).toContain('prst="hexagon"');
    expect(xml.split('prst="hexagon"').length - 1).toBeGreaterThan(71);
    expect(xml).toContain("<a:tbl>");
    expect(xml).toContain("<a:t>=</a:t>");
    expect(xml).toContain("Параметр");
    expect(xml).not.toContain("schemas.apple.com");
    const labels = texts(xml);
    for (const needle of [
      "Проверка «ё» №1 — 100% & <кавычки>",
      "Бел-я",
      "196,3%",
      "средняя фактическая ЗП",
    ]) {
      expect(
        labels.some((label) => label.includes(needle)),
        needle,
      ).toBe(true);
    }
    const columns = xml.match(/<a:gridCol\b/g)?.length ?? 0;
    expect(columns).toBe(5);
    expect(xml).toContain('lang="ru-RU"');
    for (const row of xml.matchAll(/<a:tr[\s\S]*?<\/a:tr>/g)) {
      const cells = [...row[0].matchAll(/<a:tc\b([^>]*)>/g)];
      const width = cells.reduce((sum, cell) => {
        if (cell[1]?.includes("hMerge")) return sum;
        const span = cell[1]?.match(/gridSpan="(\d+)"/);
        return sum + (span ? Number(span[1]) : 1);
      }, 0);
      expect(width).toBe(columns);
    }
  });

  it("uses the salary frame in the PowerPoint file for spread and OMS", async () => {
    for (const id of [
      "spread-doctors",
      "spread-mid",
      "spread-junior",
    ] as const) {
      const xml = await slideXml(await buildOkrugPptx(defaultOkrugPayload(id)));
      expect(xml, id).not.toContain("<a:tbl>");
      expect(xml, id).not.toContain("средняя фактическая ЗП");
      expect(xml, id).toContain('prst="hexagon"');
    }
    {
      const id = "oms-residuals" as const;
      const xml = await slideXml(await buildOkrugPptx(defaultOkrugPayload(id)));
      expect(xml, id).toContain("<a:tbl>");
      expect(xml, id).toContain("средняя фактическая ЗП");
      expect(xml, id).toContain('prst="hexagon"');
    }
    const oms = await slideXml(
      await buildOkrugPptx(defaultOkrugPayload("oms-residuals")),
    );
    expect(oms).toContain("Более 4,6");
    expect(oms).toContain("От 0,01 до 0,5");
  });

  it("keeps the geo map as editable freeform shapes", async () => {
    const xml = await slideXml(
      await buildTerritoryPptx(defaultTerritoryPayload()),
    );
    expect(xml).toContain("<a:custGeom>");
    expect(xml).toContain('prst="hexagon"');
    expect(xml).toContain("<a:tbl>");
    expect(xml).toContain("<a:t>=</a:t>");
    for (const block of xml.matchAll(
      /<a:path w="(\d+)" h="(\d+)">([\s\S]*?)<\/a:path>/g,
    )) {
      const width = Number(block[1]);
      const height = Number(block[2]);
      for (const point of block[3]!.matchAll(
        /<a:pt x="(-?\d+)" y="(-?\d+)"/g,
      )) {
        expect(Number(point[1])).toBeGreaterThanOrEqual(-1);
        expect(Number(point[2])).toBeGreaterThanOrEqual(-1);
        expect(Number(point[1])).toBeLessThanOrEqual(width + 1);
        expect(Number(point[2])).toBeLessThanOrEqual(height + 1);
      }
    }
  });
});
