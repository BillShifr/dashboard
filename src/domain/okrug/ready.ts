import { slideValue } from "@/domain/okrug/bands";
import { OKRUG_ORGS } from "@/domain/okrug/catalog";
import { OKRUG_TEMPLATES, type OkrugTemplate } from "@/domain/okrug/templates";
import type { OkrugPayload } from "@/domain/presets/schema";

/** Слайд заполнен, если по его показателю есть хотя бы одно число, включая 0. */
export function okrugSlideReady(
  payload: OkrugPayload,
  template: OkrugTemplate,
): boolean {
  return OKRUG_ORGS.some(
    (org) => slideValue(payload, org.id, template.id) !== null,
  );
}

export function readyOkrugSlides(payload: OkrugPayload): OkrugTemplate[] {
  return OKRUG_TEMPLATES.filter((template) =>
    okrugSlideReady(payload, template),
  );
}

export function exportFolderName(name: string): string {
  const clean = name
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.slice(0, 80) || "отчёт";
}

/** Папка отчёта, внутри неё папка слайда и файлы всех форматов. */
export function readySlideExportPath(
  reportName: string,
  template: OkrugTemplate,
  ext: string,
): string {
  const root = exportFolderName(reportName);
  const slide = exportFolderName(template.shortName);
  return `${root}/${slide}/${slide}.${ext}`;
}

/** Чужой заголовок не переносится на остальные слайды пакета. */
export function payloadForOkrugSlide(
  payload: OkrugPayload,
  template: OkrugTemplate,
): OkrugPayload {
  const title =
    payload.templateId === template.id
      ? payload.title
      : (payload.extras.titles?.[template.id] ?? template.defaultTitle);
  return { ...payload, templateId: template.id, title };
}
