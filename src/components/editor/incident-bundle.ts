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
import { loadSlideLogo, pptxFile } from "@/domain/shared/pptx-slide";
import { svgToPngBlob } from "@/domain/shared/png";

type WritableFile = {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
};

type ExportDirectory = {
  getDirectoryHandle(
    name: string,
    options: { create: true },
  ): Promise<ExportDirectory>;
  getFileHandle(
    name: string,
    options: { create: true },
  ): Promise<{ createWritable(): Promise<WritableFile> }>;
};

function directoryPicker():
  | ((options: {
      mode: "readwrite";
      startIn: "downloads";
    }) => Promise<ExportDirectory>)
  | null {
  const host = window as Window & {
    showDirectoryPicker?: (options: {
      mode: "readwrite";
      startIn: "downloads";
    }) => Promise<ExportDirectory>;
  };
  return host.showDirectoryPicker ?? null;
}

function cancelled(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

async function writeFile(
  directory: ExportDirectory,
  name: string,
  data: Blob,
): Promise<void> {
  const handle = await directory.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
}

/**
 * Пишет PNG, PDF и PowerPoint заполненных слайдов в папку отчёта.
 * null — человек закрыл выбор папки. 0 — заполненных слайдов нет.
 */
export async function saveReadySlidesFolder(
  payload: OkrugPayload,
  reportName: string,
): Promise<number | null> {
  const ready = readyOkrugSlides(payload);
  if (!ready.length) return 0;
  const pick = directoryPicker();
  if (!pick) {
    throw new Error(
      "Этот браузер не сохраняет папку. Откройте отчёт в Chrome или Edge.",
    );
  }
  let root: ExportDirectory;
  try {
    root = await pick({ mode: "readwrite", startIn: "downloads" });
  } catch (error) {
    if (cancelled(error)) return null;
    throw error;
  }
  const report = await root.getDirectoryHandle(exportFolderName(reportName), {
    create: true,
  });
  const logo = await loadSlideLogo();
  const dims = okrugPngDimensions();
  for (const template of ready) {
    const slideName = exportFolderName(template.shortName);
    const slideDir = await report.getDirectoryHandle(slideName, {
      create: true,
    });
    const slide = payloadForOkrugSlide(payload, template);
    const png = readySlideExportPath(reportName, template, "png");
    const pdf = readySlideExportPath(reportName, template, "pdf");
    const pptx = readySlideExportPath(reportName, template, "pptx");
    await writeFile(
      slideDir,
      png.slice(png.lastIndexOf("/") + 1),
      await svgToPngBlob(buildOkrugSvg(slide), dims.width, dims.height),
    );
    await writeFile(
      slideDir,
      pdf.slice(pdf.lastIndexOf("/") + 1),
      buildOkrugPdfBlob(slide),
    );
    await writeFile(
      slideDir,
      pptx.slice(pptx.lastIndexOf("/") + 1),
      pptxFile(await buildOkrugPptx(slide, logo)),
    );
  }
  return ready.length;
}
