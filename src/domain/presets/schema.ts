import { z } from "zod";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const okrugTemplateIdSchema = z.enum([
  "salary-doctors",
  "salary-mid",
  "salary-junior",
  "spread-doctors",
  "spread-mid",
  "spread-junior",
  "oms-residuals",
]);

const slideSummarySchema = z
  .array(
    z
      .array(
        z.object({
          text: z.string().max(160),
          bold: z.boolean(),
          size: z.number().min(8).max(28),
          color: hexColor,
          fill: hexColor,
        }),
      )
      .max(6),
  )
  .max(8);

export const okrugPayloadSchema = z.object({
  version: z.literal(1),
  templateId: okrugTemplateIdSchema,
  title: z.string().trim().min(1).max(240),
  outline: hexColor,
  records: z.record(
    z.string(),
    z.object({
      doctors: z.number().min(0).max(1_000_000).nullable(),
      mid: z.number().min(0).max(1_000_000).nullable(),
      junior: z.number().min(0).max(1_000_000).nullable(),
      oms: z.number().min(0).max(1_000_000).nullable(),
    }),
  ),
  extras: z.object({
    period: z.string().max(200),
    targetSalary: z.string().max(40),
    factSalary: z.string().max(40),
    numerator: z.string().max(300).optional(),
    denominator: z.string().max(300).optional(),
    titles: z
      .partialRecord(okrugTemplateIdSchema, z.string().max(240))
      .optional(),
    formulas: z
      .partialRecord(
        okrugTemplateIdSchema,
        z.object({
          numerator: z.string().max(300),
          denominator: z.string().max(300),
        }),
      )
      .optional(),
    appearance: z
      .record(
        z.string(),
        z.object({
          fill: hexColor.nullable(),
          stroke: hexColor.nullable(),
        }),
      )
      .optional(),
    summary: slideSummarySchema.optional(),
    summaries: z
      .partialRecord(okrugTemplateIdSchema, slideSummarySchema)
      .optional(),
    /** Числа показателя отдельно для каждого слайда. Нет ключа — читаются общие records. */
    slideValues: z
      .partialRecord(
        okrugTemplateIdSchema,
        z.record(z.string(), z.number().min(0).max(1_000_000).nullable()),
      )
      .optional(),
    /** Ручная заливка отдельно для каждого слайда. */
    appearances: z
      .partialRecord(
        okrugTemplateIdSchema,
        z.record(
          z.string(),
          z.object({
            fill: hexColor.nullable(),
            stroke: hexColor.nullable(),
          }),
        ),
      )
      .optional(),
  }),
});

export const territoryPayloadSchema = z.object({
  version: z.literal(1),
  mode: z.enum(["geo", "hex", "med"]),
  medicalBase: z.enum(["geo", "hex"]),
  scale: z.enum(["traffic", "green", "blue"]),
  districts: z.boolean(),
  cities: z.boolean(),
  outline: hexColor,
  items: z
    .array(
      z.object({
        number: z.string().regex(/^\d{1,4}$/),
        color: hexColor,
        value: z.number().min(0).max(1_000_000).nullable(),
        manual: hexColor.nullable(),
      }),
    )
    .length(9),
  records: z.record(
    z.string(),
    z.object({
      value: z.number().min(0).max(1_000_000).nullable(),
      manual: hexColor.nullable(),
    }),
  ),
  /** Соты МО — вид hex в сайдбаре; движок okrug, kind не меняется. */
  okrug: okrugPayloadSchema.optional(),
});

export const dispanserizationPayloadSchema = z.object({
  version: z.literal(5),
  project: z.string().min(1).max(120),
  view: z.enum(["geo", "hex", "med"]),
  medicalBase: z.enum(["geo", "hex"]),
  palette: z.enum(["traffic", "green", "blue"]),
  labels: z.boolean(),
  cityLabels: z.boolean(),
  outline: hexColor,
  showDetails: z.boolean(),
  onlyPlanned: z.boolean(),
  records: z.record(
    z.string(),
    z.object({
      plan: z.number().min(0).max(1_000_000_000).nullable(),
      fact: z.number().min(0).max(1_000_000_000).nullable(),
      color: hexColor.nullable(),
    }),
  ),
  groupColors: z.record(z.string(), hexColor),
});

export const presetKindSchema = z.enum([
  "territory",
  "dispanserization",
  "okrug",
]);

export const createPresetSchema = z.object({
  kind: presetKindSchema,
  name: z.string().trim().min(1).max(120),
  payload: z.unknown(),
});

export const updatePresetSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  payload: z.unknown().optional(),
  expectedVersion: z.number().int().positive(),
});

export function parsePresetPayload(
  kind: "territory" | "dispanserization" | "okrug",
  payload: unknown,
) {
  if (kind === "territory") return territoryPayloadSchema.parse(payload);
  if (kind === "okrug") return okrugPayloadSchema.parse(payload);
  return dispanserizationPayloadSchema.parse(payload);
}

export type TerritoryPayload = z.infer<typeof territoryPayloadSchema>;
export type DispanserizationPayload = z.infer<
  typeof dispanserizationPayloadSchema
>;
export type OkrugPayload = z.infer<typeof okrugPayloadSchema>;
