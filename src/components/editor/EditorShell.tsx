"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type {
  DispanserizationPayload,
  OkrugPayload,
  TerritoryPayload,
} from "@/domain/presets/schema";

const DispEditor = dynamic(() =>
  import("@/components/editor/DispEditor").then((mod) => mod.DispEditor),
);
const OkrugEditor = dynamic(() =>
  import("@/components/editor/OkrugEditor").then((mod) => mod.OkrugEditor),
);
const TerritoryEditor = dynamic(() =>
  import("@/components/editor/TerritoryEditor").then(
    (mod) => mod.TerritoryEditor,
  ),
);

type Kind = "territory" | "dispanserization" | "okrug";

type Props = {
  presetId: string;
  kind: Kind;
  version: number;
  payload: unknown;
  readOnly: boolean;
  reportName: string;
};

export function EditorShell({
  presetId,
  kind,
  version: initialVersion,
  payload: initialPayload,
  readOnly,
  reportName,
}: Props) {
  const [version, setVersion] = useState(initialVersion);
  const [payload, setPayload] = useState(initialPayload);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const payloadRef = useRef(payload);
  const versionRef = useRef(version);
  useEffect(() => {
    payloadRef.current = payload;
    versionRef.current = version;
  });

  const applyServerPreset = useCallback(
    (preset: { version: number; payload: unknown }) => {
      setVersion(preset.version);
      setPayload(preset.payload);
      setStatus("Сохранено на сервере");
    },
    [],
  );

  const save = useCallback(
    async (nextPayload: unknown = payloadRef.current) => {
      setStatus(null);
      const response = await fetch(`/api/presets/${presetId}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          payload: nextPayload,
          expectedVersion: versionRef.current,
        }),
      });
      if (response.status === 409) {
        setStatus("Конфликт версии — обновите страницу");
        return;
      }
      if (!response.ok) {
        setStatus("Сохранение не удалось");
        return;
      }
      const data = (await response.json()) as {
        preset: { version: number; payload: unknown };
      };
      startTransition(() => {
        setVersion(data.preset.version);
        setPayload(data.preset.payload);
        setStatus("Сохранено на сервере");
      });
    },
    [presetId, startTransition],
  );

  const onSave = useCallback(() => {
    void save();
  }, [save]);

  if (kind === "okrug") {
    return (
      <OkrugEditor
        presetId={presetId}
        payload={payload as OkrugPayload}
        disabled={readOnly || pending}
        version={version}
        pending={pending}
        status={status}
        onChange={setPayload as (next: OkrugPayload) => void}
        onServerPreset={
          applyServerPreset as (preset: {
            version: number;
            payload: OkrugPayload;
          }) => void
        }
        onSave={onSave}
        reportName={reportName}
      />
    );
  }

  if (kind === "territory") {
    return (
      <TerritoryEditor
        presetId={presetId}
        payload={payload as TerritoryPayload}
        disabled={readOnly || pending}
        version={version}
        pending={pending}
        status={status}
        onChange={setPayload as (next: TerritoryPayload) => void}
        onServerPreset={
          applyServerPreset as (preset: {
            version: number;
            payload: TerritoryPayload;
          }) => void
        }
        onSave={onSave}
        reportName={reportName}
      />
    );
  }

  return (
    <DispEditor
      presetId={presetId}
      payload={payload as DispanserizationPayload}
      disabled={readOnly || pending}
      version={version}
      pending={pending}
      status={status}
      onChange={setPayload as (next: DispanserizationPayload) => void}
      onServerPreset={
        applyServerPreset as (preset: {
          version: number;
          payload: DispanserizationPayload;
        }) => void
      }
      onSave={onSave}
    />
  );
}
