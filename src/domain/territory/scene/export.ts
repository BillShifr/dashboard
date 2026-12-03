import { templateOf } from "@/domain/okrug/bands";
import { OKRUG_SLIDE_SIZE } from "@/domain/okrug/catalog";
import {
  formulaOf,
  resolveChrome,
  slideChromeFlags,
  summaryFor,
} from "@/domain/okrug/slide-chrome";
import type { TerritoryPayload } from "@/domain/presets/schema";
import { shapesPagesToPdfBlob } from "@/domain/shared/pdf";
import { buildEditablePptx } from "@/domain/shared/pptx-slide";
import { shapesToSvg } from "@/domain/shared/svg";
import {
  facilityShortTitle,
  regionName,
  scene,
} from "@/domain/territory/scene/scene";

export { shapesPagesToPdfBlob };

export function territoryExportStem(state: TerritoryPayload): string {
  if (state.mode === "med") return `yugra-medical-${state.medicalBase}`;
  return state.mode === "geo" ? "yugra-map" : "yugra-hexagons";
}

export function territoryExportFilename(
  state: TerritoryPayload,
  ext: "png" | "pdf" | "svg" | "pptx",
): string {
  return `${territoryExportStem(state)}.${ext}`;
}

export async function buildTerritoryPptx(
  state: TerritoryPayload,
  logoData?: string,
): Promise<Uint8Array> {
  const output = scene(state);
  const okrug = state.okrug;
  const flags = okrug ? slideChromeFlags(okrug.templateId) : null;
  const chrome =
    okrug && flags
      ? resolveChrome({
          title: okrug.title || templateOf(okrug).defaultTitle,
          numerator: formulaOf(okrug).numerator,
          denominator: formulaOf(okrug).denominator,
          summary: summaryFor(okrug),
        })
      : null;
  return buildEditablePptx(output.shapes, {
    title: chrome?.title ?? "Инцидент №8",
    formula: flags?.formula ?? false,
    summary: flags?.summary ?? false,
    numerator: chrome?.numerator,
    denominator: chrome?.denominator,
    summaryGrid: chrome?.summary,
    logoData,
  });
}

export function buildTerritorySvg(
  state: TerritoryPayload,
  interactive = false,
  options: {
    selectedGroup?: string | null;
    selectedFacility?: string | null;
  } = {},
): string {
  const { shapes, height, width } = scene(state, !interactive, { interactive });
  const slide = Boolean(width);
  return shapesToSvg(shapes, height, {
    interactive,
    selectedGroup: options.selectedGroup ?? null,
    selectedFacility: options.selectedFacility ?? null,
    groupTitle: (id) => regionName(Number(id)),
    facilityTitle: facilityShortTitle,
    viewBox: slide ? `0 0 ${width} ${height}` : undefined,
    svgWidth: slide ? (width ?? OKRUG_SLIDE_SIZE.width) * 2 : undefined,
    svgHeight: slide ? height * 2 : undefined,
  });
}

/** PNG canvas size matching HTML export (`width=2160`, `height * 4`). */
export function territoryPngDimensions(state: TerritoryPayload): {
  width: number;
  height: number;
  sceneHeight: number;
} {
  const { height: sceneHeight, width } = scene(state, true);
  if (width) {
    return {
      width: width * 2,
      height: sceneHeight * 2,
      sceneHeight,
    };
  }
  return { width: 2160, height: sceneHeight * 4, sceneHeight };
}

export function buildTerritoryPdfBlob(state: TerritoryPayload): Blob {
  const output = scene(state, true);
  return shapesPagesToPdfBlob([
    {
      shapes: output.shapes,
      height: output.height,
      width: output.width,
      originX: output.width ? 0 : undefined,
      originY: output.width ? 0 : undefined,
    },
  ]);
}
