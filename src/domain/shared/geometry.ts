/** Flat-top hexagon vertices and SVG polygon path helpers. */

export function flatTopHex(
  x: number,
  y: number,
  r: number,
): [number, number][] {
  return Array.from({ length: 6 }, (_, i) => [
    x + r * Math.cos((i * Math.PI) / 3),
    y + r * Math.sin((i * Math.PI) / 3),
  ]);
}

export function polygonPath(
  points: ReadonlyArray<ReadonlyArray<number>>,
): string {
  return (
    "M" +
    points.map((p) => p.map((v) => v.toFixed(6)).join(",")).join("L") +
    "Z"
  );
}

export function rectPath(x: number, y: number, w: number, h: number): string {
  return `M${x},${y}L${x + w},${y}L${x + w},${y + h}L${x},${y + h}Z`;
}

export const EMU_PER_PT = 12700;

export type FitRect = { x: number; y: number; w: number; h: number };

export type FitTransform = { scale: number; dx: number; dy: number };

/** Scale a source box into a slot, left-top aligned. `maxScale` 1 keeps original size. */
export function fitToSlot(
  source: FitRect,
  slot: FitRect,
  options: { maxScale?: number } = {},
): FitTransform {
  const maxScale = options.maxScale ?? Number.POSITIVE_INFINITY;
  const scale = Math.min(
    maxScale,
    slot.w / Math.max(source.w, 1),
    slot.h / Math.max(source.h, 1),
  );
  return {
    scale,
    dx: slot.x - source.x * scale,
    dy: slot.y - source.y * scale,
  };
}

export function applyFit(
  x: number,
  y: number,
  transform: FitTransform,
): [number, number] {
  return [
    x * transform.scale + transform.dx,
    y * transform.scale + transform.dy,
  ];
}

export function transformPath(d: string, transform: FitTransform): string {
  const { scale, dx, dy } = transform;
  let out = "";
  for (const match of d.matchAll(/([MLCQZHV])([^MLCQZHV]*)/g)) {
    const command = match[1]!;
    const nums = (match[2]!.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (command === "Z") {
      out += "Z";
      continue;
    }
    const mapped = nums.map((value, index) => {
      if (command === "H") return value * scale + dx;
      if (command === "V") return value * scale + dy;
      return index % 2 === 0 ? value * scale + dx : value * scale + dy;
    });
    out += command + mapped.map((value) => Number(value.toFixed(3))).join(",");
  }
  return out || d;
}

/**
 * PowerPoint `prstGeom="hexagon"` (ECMA-376): flat-top, adj=25000.
 * Inset is `min(w,h)*adj`, not `w*adj`.
 */
export function officeHexagon(
  x: number,
  y: number,
  w: number,
  h: number,
  adj = 0.25,
): [number, number][] {
  const inset = Math.min(w, h) * adj;
  return [
    [x + inset, y],
    [x + w - inset, y],
    [x + w, y + h / 2],
    [x + w - inset, y + h],
    [x + inset, y + h],
    [x, y + h / 2],
  ];
}

/** Same hexagon from PowerPoint EMU box (`a:off` + `a:ext`, default adj 25000). */
export function officeHexagonFromEmu(
  x: number,
  y: number,
  w: number,
  h: number,
  adj = 25000,
): [number, number][] {
  return officeHexagon(
    x / EMU_PER_PT,
    y / EMU_PER_PT,
    w / EMU_PER_PT,
    h / EMU_PER_PT,
    adj / 100000,
  );
}
