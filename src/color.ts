/** Colors of the presets: CIE xy to screen colors, and which preset the lights show. */
import type { Preset } from "./types.ts";

type XY = readonly [number, number];

const channel = (v: number): number =>
  Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

export const xyToRgb = (x: number, y: number): [number, number, number] => {
  if (y <= 0) return [255, 255, 255];
  const X = x / y;
  const Z = (1 - x - y) / y;
  const rgb = [
    3.2406 * X - 1.5372 - 0.4986 * Z,
    -0.9689 * X + 1.8758 + 0.0415 * Z,
    0.0557 * X - 0.204 + 1.057 * Z,
  ].map((v) => Math.max(0, v));
  const max = Math.max(...rgb) || 1;
  return rgb.map((v) => channel(v / max)) as [number, number, number];
};

export const css = (c: readonly number[]): string => `rgb(${c.join(",")})`;

/** Whether dark ink reads better than white on a color. */
export const darkInk = (c: readonly number[]): boolean =>
  0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]! > 120;

const nearest = (p: XY, preset: Preset): [number, number] => {
  let best = Infinity;
  let at = -1;
  preset.lights.forEach((l, i) => {
    const d = Math.hypot(p[0] - l.x, p[1] - l.y);
    if (d < best) [best, at] = [d, i];
  });
  return [best, at];
};

/** Share of the colors that belong to the palette of a preset. */
export const belongs = (colors: XY[], preset: Preset, tolerance = 0.045): number =>
  colors.length
    ? colors.filter((c) => nearest(c, preset)[0] <= tolerance).length / colors.length
    : 1;

/**
 * The preset a set of lights shows, or undefined when none is clearly it.
 * Lights round the colors they get, so it compares distances; when two presets
 * share colors, the brightness and how much of the palette is in use decide.
 */
export const matchPreset = (
  colors: XY[],
  brightness: number | undefined,
  presets: Preset[],
): string | undefined => {
  if (!colors.length) return undefined;
  const scored: { id: string; score: number }[] = [];
  for (const preset of presets) {
    let sum = 0;
    const used = new Set<number>();
    let far = false;
    for (const color of colors) {
      const [d, at] = nearest(color, preset);
      if (d > 0.022) {
        far = true;
        break;
      }
      sum += d;
      used.add(at);
    }
    if (far) continue;
    // A single white is what any lamp shows: its brightness has to match too.
    if (
      preset.lights.length === 1 &&
      brightness !== undefined &&
      Math.abs(brightness - (preset.bri ?? 255)) > 12
    )
      continue;
    const expected = Math.min(colors.length, preset.lights.length);
    const dim =
      brightness === undefined ? 0 : Math.min(1, Math.abs(brightness - (preset.bri ?? 255)) / 60);
    scored.push({
      id: preset.id,
      score: sum / colors.length + 0.004 * dim + 0.004 * (1 - used.size / expected),
    });
  }
  scored.sort((a, b) => a.score - b.score);
  const [first, second] = scored;
  if (!first) return undefined;
  // One light alone fits many palettes: only an unmistakable match counts.
  if (second && second.score - first.score < (colors.length === 1 ? 0.004 : 0.0012)) return undefined;
  return first.id;
};
