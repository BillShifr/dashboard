import { metricValue, templateOf } from "@/domain/okrug/bands";
import { OKRUG_ORGS } from "@/domain/okrug/catalog";
import { OKRUG_TEMPLATES, type OkrugTemplate } from "@/domain/okrug/templates";
import type { OkrugPayload } from "@/domain/presets/schema";

/** Слайд заполнен, если по его показателю есть хотя бы одно число, включая 0. */
export function okrugSlideReady(
  payload: OkrugPayload,
  template: OkrugTemplate = templateOf(payload),
): boolean {
  return OKRUG_ORGS.some(
    (org) => metricValue(payload, org.id, template.metric) !== null,
  );
}

export function readyOkrugSlides(payload: OkrugPayload): OkrugTemplate[] {
  return OKRUG_TEMPLATES.filter((template) =>
    okrugSlideReady(payload, template),
  );
}

/** Чужой заголовок не переносится на остальные слайды пакета. */
export function payloadForOkrugSlide(
  payload: OkrugPayload,
  template: OkrugTemplate,
): OkrugPayload {
  const current = templateOf(payload);
  const title =
    payload.templateId === template.id && payload.title !== current.defaultTitle
      ? payload.title
      : template.defaultTitle;
  return { ...payload, templateId: template.id, title };
}
