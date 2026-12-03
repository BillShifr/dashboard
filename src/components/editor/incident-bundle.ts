import JSZip from "jszip";
import { payloadForOkrugSlide, readyOkrugSlides } from "@/domain/okrug/ready";
import {
  buildOkrugPdfBlob,
  buildOkrugPptx,
  buildOkrugSvg,
  okrugExportFilename,
  okrugPngDimensions,
} from "@/domain/okrug/scene/export";
import type { OkrugPayload } from "@/domain/presets/schema";
import { loadSlideLogo } from "@/domain/shared/pptx-slide";
import { svgToPngBlob } from "@/domain/shared/png";

/** PNG, PDF и PowerPoint каждого заполненного слайда зарплаты, разброса и ОМС. */
export async function buildReadySlidesZip(
  payload: OkrugPayload,
): Promise<Blob | null> {
  const ready = readyOkrugSlides(payload);
  if (!ready.length) return null;
  const zip = new JSZip();
  const logo = await loadSlideLogo();
  const dims = okrugPngDimensions();
  for (const template of ready) {
    const slide = payloadForOkrugSlide(payload, template);
    const folder = zip.folder(`${template.slide}-${template.id}`);
    if (!folder) continue;
    const stem = okrugExportFilename(slide, "png").replace(/\.png$/, "");
    folder.file(
      `${stem}.png`,
      await svgToPngBlob(buildOkrugSvg(slide), dims.width, dims.height),
    );
    folder.file(`${stem}.pdf`, buildOkrugPdfBlob(slide));
    folder.file(`${stem}.pptx`, await buildOkrugPptx(slide, logo));
  }
  return zip.generateAsync({ type: "blob" });
}
