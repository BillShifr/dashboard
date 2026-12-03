import { describe, expect, it } from "vitest";
import { OKRUG_ORGS } from "@/domain/okrug/catalog";
import { payloadForOkrugSlide, readyOkrugSlides } from "@/domain/okrug/ready";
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
