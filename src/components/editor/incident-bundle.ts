import JSZip from "jszip";
import {
  exportFolderName,
  payloadForOkrugSlide,
  readyOkrugSlides,
  readySlideExportPath,
} from "@/domain/okrug/ready";
import {
  buildOkrugPdfBlob,
  buildOkrugPptx,
  buildOkrugSvg,
  okrugPngDimensions,
} from "@/domain/okrug/scene/export";
import type { OkrugPayload } from "@/domain/presets/schema";
import { loadSlideLogo } from "@/domain/shared/pptx-slide";
import { svgToPngBlob } from "@/domain/shared/png";

/** PNG, PDF и PowerPoint каждого заполненного слайда зарплаты, разброса и ОМС. */
export async function buildReadySlidesZip(
  payload: OkrugPayload,
  reportName: string,
): Promise<Blob | null> {
  const ready = readyOkrugSlides(payload);
  if (!ready.length) return null;
  const zip = new JSZip();
  const logo = await loadSlideLogo();
  const dims = okrugPngDimensions();
  for (const template of ready) {
    const slide = payloadForOkrugSlide(payload, template);
    for (const ext of ["png", "pdf", "pptx"] as const) {
      const path = readySlideExportPath(reportName, template, ext);
      if (ext === "png") {
        zip.file(
          path,
          await svgToPngBlob(buildOkrugSvg(slide), dims.width, dims.height),
        );
      } else if (ext === "pdf") {
        zip.file(path, buildOkrugPdfBlob(slide));
      } else {
        zip.file(path, await buildOkrugPptx(slide, logo));
      }
    }
  }
  return zip.generateAsync({ type: "blob" });
}

export function readySlidesZipName(reportName: string): string {
  return `${exportFolderName(reportName)}.zip`;
}
