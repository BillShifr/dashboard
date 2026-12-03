"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ExportMenu } from "@/components/editor/ExportMenu";
import { FilledSlideMarks } from "@/components/editor/FilledSlideMarks";
import {
  buildReadySlidesZip,
  readySlidesZipName,
} from "@/components/editor/incident-bundle";
import { ImportFileButton } from "@/components/editor/ImportFileButton";
import { MapCanvas } from "@/components/editor/MapCanvas";
import { OrgPaintFields } from "@/components/editor/OrgPaintFields";
import {
  SlideCellTools,
  SlideChromeFields,
} from "@/components/editor/SlideChromeFields";
import { ZoomControl } from "@/components/editor/ZoomControl";
import styles from "@/components/editor/editor.module.css";
import { useConstructor } from "@/components/shell/constructor-context";
import { Button } from "@/components/ui/button";
import { OKRUG_ORGS } from "@/domain/okrug/catalog";
import { readyOkrugSlides } from "@/domain/okrug/ready";
import { metricValue, okrugKpis, templateOf } from "@/domain/okrug/bands";
import {
  buildOkrugPdfBlob,
  buildOkrugPptx,
  buildOkrugSvg,
  okrugExportFilename,
  okrugPngDimensions,
} from "@/domain/okrug/scene/export";
import { okrugSlideSections } from "@/components/editor/okrug-slide-sections";
import type { OkrugPayload } from "@/domain/presets/schema";
import { loadSlideLogo, pptxFile } from "@/domain/shared/pptx-slide";
import { downloadBlob, svgToPngBlob } from "@/domain/shared/png";

type Props = {
  presetId: string;
  payload: OkrugPayload;
  disabled: boolean;
  onChange: (next: OkrugPayload) => void;
  onServerPreset: (preset: { version: number; payload: OkrugPayload }) => void;
  onSave: () => void;
  pending: boolean;
  status: string | null;
  version: number;
  reportName?: string;
  /** Если true — родитель сам рисует сайдбар (Инцидент №8: 9 районов / соты / 63 БУ). */
  manageSections?: boolean;
  /** Инцидент №8: кнопки экспорта держит родитель, они не зависят от вида карты. */
  ownToolbar?: boolean;
  inspectorExtra?: React.ReactNode;
};

function formatValue(value: number | null, unit: "%" | "мес."): string {
  if (value === null) return "—";
  const n = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: unit === "%" ? 2 : 3,
  }).format(value);
  return unit === "%" ? `${n}%` : n;
}

export function OkrugEditor({
  presetId,
  payload,
  disabled,
  onChange,
  onServerPreset,
  onSave,
  pending,
  status,
  version,
  reportName = "Инцидент №8",
  manageSections = true,
  ownToolbar = true,
  inspectorExtra,
}: Props) {
  const [selected, setSelected] = useState(OKRUG_ORGS[0]!.id);
  const [summaryCell, setSummaryCell] = useState<{
    row: number;
    col: number;
  } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [exportBusy, setExportBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const template = templateOf(payload);
  const readyCount = readyOkrugSlides(payload).length;
  const { setSections, setToolbar } = useConstructor();
  const onSaveRef = useRef(onSave);
  const onChangeRef = useRef(onChange);
  const importExcelRef = useRef<(file: File) => Promise<void>>(async () => {});
  const exportPngRef = useRef<() => Promise<void>>(async () => {});
  const exportPdfRef = useRef<() => void>(() => {});
  const exportPptxRef = useRef<() => Promise<void>>(async () => {});
  const exportReadyRef = useRef<() => Promise<void>>(async () => {});
  const kpi = useMemo(() => okrugKpis(payload), [payload]);
  const svg = useMemo(
    () => buildOkrugSvg(payload, true, selected),
    [payload, selected],
  );
  const selectedOrg =
    OKRUG_ORGS.find((o) => o.id === selected) ?? OKRUG_ORGS[0]!;
  const selectedValue = metricValue(payload, selectedOrg.id);

  async function importExcel(file: File) {
    setImportBusy(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("expectedVersion", String(version));
      form.append("draft", JSON.stringify(payload));
      const response = await fetch(`/api/presets/${presetId}/import-excel`, {
        method: "POST",
        body: form,
      });
      if (response.status === 409) {
        setNotice("Конфликт версии — обновите страницу");
        return;
      }
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setNotice(data?.error ?? "Импорт не удался");
        return;
      }
      const data = (await response.json()) as {
        preset: {
          version: number;
          payload: OkrugPayload | { okrug?: OkrugPayload };
        };
        imported: number;
        metric?: string;
      };
      const raw = data.preset.payload;
      const okrugPayload =
        raw && typeof raw === "object" && "okrug" in raw && raw.okrug
          ? raw.okrug
          : (raw as OkrugPayload);
      onServerPreset({ version: data.preset.version, payload: okrugPayload });
      setNotice(`Импортировано МО: ${data.imported}`);
    } finally {
      setImportBusy(false);
    }
  }

  async function exportPng() {
    setExportBusy(true);
    setNotice(null);
    try {
      const dims = okrugPngDimensions();
      const blob = await svgToPngBlob(
        buildOkrugSvg(payload, false),
        dims.width,
        dims.height,
      );
      downloadBlob(blob, okrugExportFilename(payload, "png"));
      setNotice("PNG готов");
    } catch {
      setNotice("Не удалось создать PNG");
    } finally {
      setExportBusy(false);
    }
  }

  async function exportReady() {
    setExportBusy(true);
    setNotice(null);
    try {
      const archive = await buildReadySlidesZip(payload, reportName);
      if (!archive) {
        setNotice("Нет заполненных слайдов");
        return;
      }
      downloadBlob(archive, readySlidesZipName(reportName));
      setNotice(`Архив: ${readyOkrugSlides(payload).length} слайдов`);
    } catch {
      setNotice("Не удалось собрать архив");
    } finally {
      setExportBusy(false);
    }
  }

  async function exportPptx() {
    setExportBusy(true);
    setNotice(null);
    try {
      const bytes = await buildOkrugPptx(payload, await loadSlideLogo());
      downloadBlob(pptxFile(bytes), okrugExportFilename(payload, "pptx"));
      setNotice("PowerPoint готов");
    } catch {
      setNotice("Не удалось создать PowerPoint");
    } finally {
      setExportBusy(false);
    }
  }

  function exportPdf() {
    setExportBusy(true);
    setNotice(null);
    try {
      downloadBlob(
        buildOkrugPdfBlob(payload),
        okrugExportFilename(payload, "pdf"),
      );
      setNotice("PDF готов");
    } catch {
      setNotice("Не удалось создать PDF");
    } finally {
      setExportBusy(false);
    }
  }

  useLayoutEffect(() => {
    if (!manageSections) return;
    setSections([
      {
        title: "Отображение",
        items: [
          {
            id: "hex",
            label: "Соты",
            active: true,
            onSelect: () => {},
          },
        ],
      },
      ...okrugSlideSections(
        payload,
        (next) => onChangeRef.current(next),
        disabled,
      ),
    ]);
  }, [payload, disabled, setSections, manageSections]);

  useEffect(() => {
    onSaveRef.current = onSave;
    onChangeRef.current = onChange;
    importExcelRef.current = importExcel;
    exportPngRef.current = exportPng;
    exportPdfRef.current = exportPdf;
    exportPptxRef.current = exportPptx;
    exportReadyRef.current = exportReady;
  });

  useLayoutEffect(() => {
    if (!ownToolbar) return;
    setToolbar(
      <>
        <ImportFileButton
          disabled={disabled || importBusy}
          onFile={(file) => void importExcelRef.current(file)}
        />
        <ExportMenu
          busy={exportBusy}
          onPng={() => void exportPngRef.current()}
          onPdf={() => exportPdfRef.current()}
          onPptx={() => void exportPptxRef.current()}
        />
        <FilledSlideMarks payload={payload} />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || exportBusy || readyCount === 0}
          onClick={() => void exportReadyRef.current()}
        >
          Выгрузить готовые
        </Button>
        <Button
          type="button"
          size="sm"
          data-testid="save-preset"
          disabled={disabled || pending}
          onClick={() => onSaveRef.current()}
        >
          {pending ? "Сохранение…" : "Сохранить отчёт"}
        </Button>
      </>,
    );
    // Метки зависят от readyCount, обработчики читают payload через ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    disabled,
    importBusy,
    exportBusy,
    pending,
    readyCount,
    setToolbar,
    ownToolbar,
  ]);

  return (
    <div className={styles.shell}>
      <section className={styles.canvas}>
        <div className={styles.canvasHeader}>
          <ZoomControl
            zoom={zoom}
            min={0.6}
            max={1.8}
            step={0.1}
            onChange={setZoom}
          />
        </div>
        <MapCanvas
          svg={svg}
          zoom={zoom}
          onSelectFacility={setSelected}
          overlay={
            <SlideChromeFields
              payload={payload}
              disabled={disabled}
              onChange={onChange}
              picked={summaryCell}
              onPick={setSummaryCell}
            />
          }
        />
      </section>

      <aside className={styles.side}>
        <p className={styles.inspectorTitle}>Инспектор</p>
        <SlideCellTools
          payload={payload}
          disabled={disabled}
          onChange={onChange}
          picked={summaryCell}
        />
        <p className={styles.muted}>
          Значения из Excel «приложение к 1,4 / 2,5 / 3,6 / 7».
        </p>
        {template.showKpi && (
          <div className={styles.kpis}>
            <p>
              В диапазоне {kpi.inRange} · ниже {kpi.below} · выше {kpi.above}
            </p>
            <p>Доля МО вне диапазона: {kpi.outShare}%</p>
            <p>
              Среднее:{" "}
              {kpi.average === null ? "—" : `${kpi.average}${template.unit}`} по{" "}
              {kpi.filled} МО
            </p>
          </div>
        )}
        <p className={styles.muted}>
          {selectedOrg.label}: {formatValue(selectedValue, template.unit)}
        </p>
        <OrgPaintFields
          payload={payload}
          orgId={selected}
          disabled={disabled}
          onChange={onChange}
        />
        {inspectorExtra}
        {(status || notice) && (
          <p className={styles.status} role="status">
            {notice ?? status}
          </p>
        )}
      </aside>
    </div>
  );
}
