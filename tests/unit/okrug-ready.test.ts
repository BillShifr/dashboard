import { describe, expect, it } from "vitest";
import { paintOf } from "@/domain/okrug/bands";
import { OKRUG_ORGS } from "@/domain/okrug/catalog";
import {
  payloadForOkrugSlide,
  readyOkrugSlides,
  readySlideExportPath,
} from "@/domain/okrug/ready";
import { OKRUG_TEMPLATE_BY_ID } from "@/domain/okrug/templates";
import { defaultOkrugPayload } from "@/domain/presets/defaults";

describe("ready okrug slides", () => {
  it("marks a slide once its metric has a number, including zero", () => {
    const payload = defaultOkrugPayload();
    expect(readyOkrugSlides(payload)).toHaveLength(0);
    payload.records[OKRUG_ORGS[0]!.id]!.doctors = 0;
    expect(readyOkrugSlides(payload).map((template) => template.id)).toEqual([
      "salary-doctors",
      "spread-doctors",
    ]);
    payload.records[OKRUG_ORGS[1]!.id]!.oms = 1.2;
    expect(readyOkrugSlides(payload).map((template) => template.group)).toEqual(
      ["achievement", "spread", "oms"],
    );
  });

  it("does not carry a manual fill onto another slide", () => {
    const payload = defaultOkrugPayload("salary-doctors");
    payload.extras.appearances = {
      "salary-doctors": { "810001": { fill: "#112233", stroke: null } },
    };
    expect(paintOf(payload, "810001").fill).toBe("#112233");
    expect(
      paintOf({ ...payload, templateId: "spread-doctors" }, "810001").fill,
    ).not.toBe("#112233");
  });

  it("puts every format of a slide into a folder named after the report", () => {
    const path = readySlideExportPath(
      "тест1",
      OKRUG_TEMPLATE_BY_ID["spread-junior"],
      "pptx",
    );
    expect(path).toBe(
      "тест1/Разброс ЗП младший персонал/Разброс ЗП младший персонал.pptx",
    );
  });

  it("keeps a custom title on its own slide", () => {
    const payload = defaultOkrugPayload();
    payload.title = "Свой заголовок";
    const spread = payloadForOkrugSlide(
      payload,
      OKRUG_TEMPLATE_BY_ID["spread-doctors"],
    );
    expect(spread.title).toBe(
      OKRUG_TEMPLATE_BY_ID["spread-doctors"].defaultTitle,
    );
    expect(
      payloadForOkrugSlide(payload, OKRUG_TEMPLATE_BY_ID["salary-doctors"])
        .title,
    ).toBe("Свой заголовок");
  });
});
