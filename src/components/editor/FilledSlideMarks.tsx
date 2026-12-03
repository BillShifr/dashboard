"use client";

import { readyOkrugSlides } from "@/domain/okrug/ready";
import type { OkrugPayload } from "@/domain/presets/schema";
import styles from "./editor.module.css";

export function FilledSlideMarks({ payload }: { payload: OkrugPayload }) {
  const ready = readyOkrugSlides(payload);
  if (!ready.length) return null;
  return (
    <ul className={styles.readyMarks} aria-label="Заполненные слайды">
      {ready.map((template) => (
        <li key={template.id}>
          {template.slide} {template.shortName}
        </li>
      ))}
    </ul>
  );
}
