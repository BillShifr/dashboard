import { describe, expect, it } from "vitest";
import { extrasWithSummary } from "@/domain/okrug/slide-chrome";
import {
  defaultDispanserizationPayload,
  defaultOkrugPayload,
  defaultTerritoryPayload,
} from "@/domain/presets/defaults";
import { parsePresetPayload } from "@/domain/presets/schema";

describe("preset payload schemas", () => {
  it("accepts default territory payload", () => {
    expect(() =>
      parsePresetPayload("territory", defaultTerritoryPayload()),
    ).not.toThrow();
  });

  it("keeps okrug honeycomb payload on incident-8 territory", () => {
    const parsed = parsePresetPayload("territory", defaultTerritoryPayload());
    expect(parsed).toMatchObject({ mode: "geo" });
    expect("okrug" in parsed && parsed.okrug?.templateId).toBe(
      "salary-doctors",
    );
  });

  it("rejects an unknown slide key in summaries", () => {
    const payload = defaultTerritoryPayload();
    payload.okrug = {
      ...payload.okrug!,
      extras: {
        ...payload.okrug!.extras,
        summaries: {
          "not-a-slide": payload.okrug!.extras.summary ?? [],
        } as never,
      },
    };
    expect(() => parsePresetPayload("territory", payload)).toThrow();
  });

  it("accepts per-slide summaries on the okrug extras", () => {
    const payload = defaultTerritoryPayload();
    payload.okrug = {
      ...payload.okrug!,
      extras: {
        ...payload.okrug!.extras,
        summaries: {
          "salary-mid": payload.okrug!.extras.summary ?? [],
        },
      },
    };
    const parsed = parsePresetPayload("territory", payload);
    expect(
      "okrug" in parsed && parsed.okrug?.extras.summaries?.["salary-mid"],
    ).toBeTruthy();
    const okrug = defaultOkrugPayload("salary-mid");
    const saved = {
      ...okrug,
      extras: extrasWithSummary(
        okrug.extras,
        "salary-mid",
        okrug.extras.summary ?? [],
      ),
    };
    expect(() => parsePresetPayload("okrug", saved)).not.toThrow();
  });

  it("does not treat a standalone okrug draft as a territory payload", () => {
    expect(() =>
      parsePresetPayload("territory", defaultOkrugPayload()),
    ).toThrow();
  });

  it("accepts an older okrug extras object without slide chrome", () => {
    const legacy = defaultTerritoryPayload();
    legacy.okrug = {
      ...legacy.okrug!,
      extras: { period: "", targetSalary: "", factSalary: "" },
    };
    expect(() => parsePresetPayload("territory", legacy)).not.toThrow();
  });

  it("accepts legacy territory payload without okrug", () => {
    const legacy = { ...defaultTerritoryPayload() };
    delete legacy.okrug;
    expect(() => parsePresetPayload("territory", legacy)).not.toThrow();
  });

  it("accepts default dispanserization payload", () => {
    expect(() =>
      parsePresetPayload("dispanserization", defaultDispanserizationPayload()),
    ).not.toThrow();
  });

  it("rejects wrong territory version", () => {
    expect(() =>
      parsePresetPayload("territory", {
        ...defaultTerritoryPayload(),
        version: 2,
      }),
    ).toThrow();
  });
});
