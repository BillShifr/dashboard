import type { OkrugPayload } from "@/domain/presets/schema";
import { okrugScene, orgTitle } from "@/domain/okrug/scene/scene";
import { templateOf } from "@/domain/okrug/bands";
import {
  formulaOf,
  resolveChrome,
  slideChromeFlags,
  summaryFor,
} from "@/domain/okrug/slide-chrome";
import { shapesPagesToPdfBlob } from "@/domain/shared/pdf";
import { buildEditablePptx } from "@/domain/shared/pptx-slide";
import { shapesToSvg } from "@/domain/shared/svg";

export function buildOkrugSvg(
  payload: OkrugPayload,
  interactive = false,
  selectedId: string | null = null,
): string {
  const { shapes, width, height } = okrugScene(payload, selectedId, {
    interactive,
  });
  return shapesToSvg(shapes, height, {
    interactive,
    selectedFacility: selectedId,
    facilityTitle: orgTitle,
    viewBox: `0 0 ${width} ${height}`,
    svgWidth: width * 2,
    svgHeight: height * 2,
    ariaLabel: payload.title || templateOf(payload).defaultTitle,
  });
}

export function okrugPngDimensions(): { width: number; height: number } {
  return { width: 1920, height: 1080 };
}

export function okrugExportFilename(
  payload: OkrugPayload,
  ext: "png" | "pdf" | "pptx",
): string {
  const name = templateOf(payload)
    .shortName.replace(/[\\/:*?"<>|]/g, " ")
    .trim();
  return `${name || payload.templateId}.${ext}`;
}

export async function buildOkrugPptx(
  payload: OkrugPayload,
  logoData?: string,
): Promise<Uint8Array> {
  const template = templateOf(payload);
  const flags = slideChromeFlags(payload.templateId);
  const chrome = resolveChrome({
    title: payload.title || template.defaultTitle,
    numerator: formulaOf(payload).numerator,
    denominator: formulaOf(payload).denominator,
    summary: summaryFor(payload),
  });
  return buildEditablePptx(okrugScene(payload).shapes, {
    title: chrome.title,
    formula: flags.formula,
    summary: flags.summary,
    numerator: chrome.numerator,
    denominator: chrome.denominator,
    summaryGrid: chrome.summary,
    logoData,
  });
}

export function buildOkrugPdfBlob(payload: OkrugPayload): Blob {
  const { shapes, width, height } = okrugScene(payload);
  return shapesPagesToPdfBlob([
    { shapes, height, width, originX: 0, originY: 0 },
  ]);
}
