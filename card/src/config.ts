/** What the options of the card mean. */
import { isEmpty, KEYS, list } from "./targets.ts";
import type { Values } from "./settings.ts";
import type { CardConfig, HomeAssistant, SearchKind, Target, TargetIds } from "./types.ts";

export const KINDS: SearchKind[] = ["entity", "device", "area", "label"];
export const PARTS = [
  "power", "category", "browse", "brightness", "lights", "picker", "off_lights",
  "settings", "fade", "auto", "interval", "transition", "order", "reset", "copy",
] as const;
export type Part = (typeof PARTS)[number];

export const plainText = (s: string): string =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** Areas by id or by name: the ids of old areas are not readable. */
const areaIds = (hass: HomeAssistant, area: CardConfig["area"]): string[] =>
  list(area).map(
    (a) =>
      (hass.areas[a] ?? Object.values(hass.areas).find((x) => x && plainText(x.name) === plainText(a)))?.area_id ?? a,
  );

export interface Context {
  /** Lights chosen when it opens. */
  start: Target;
  /** The only lights that can be chosen, or undefined for the whole home. */
  available?: Target;
  /** The search can add lights that are not among the available ones. */
  more?: boolean;
  /** What the search offers. Empty: no search. */
  search: SearchKind[];
}
export const context = (hass: HomeAssistant, config: CardConfig): Context => {
  const area: TargetIds | undefined = list(config.area).length ? { area_id: areaIds(hass, config.area) } : undefined;
  const available = isEmpty(config.available) ? area : config.available;
  const start = config.targets ?? (config.entity ? { entity_id: [config.entity] } : (area ?? available ?? {}));
  // Without limits, the search offers every light anyway.
  const more = !!config.add_lights && !!available;
  const asked = list((config.search || []) as string[]);
  const search = asked.length ? asked : more ? KINDS : config.search !== undefined ? [] : area ? ["entity", "label"] : KINDS;
  return {
    start: structuredClone(start),
    ...(available ? { available: structuredClone(available) } : {}),
    ...(more ? { more } : {}),
    search: KINDS.filter((k) => search.includes(k)),
  };
};

/** The values the card starts with. They stay in the card: the panel keeps its own. */
export const preload = (s: CardConfig["settings"]): Partial<Values> => {
  if (!s) return {};
  const num = (v: unknown, lo: number, hi: number) =>
    v === undefined || v === null || !Number.isFinite(Number(v)) ? undefined : Math.min(hi, Math.max(lo, Math.round(Number(v))));
  const bri = num(s.brightness_pct, 1, 100);
  const fade = num(s.fade, 0, 300);
  const every = num(s.interval, 0, 300);
  const mix = num(s.transition, 0, 300);
  const out: Partial<Values> = {
    ...(bri !== undefined ? { customBrightness: true, brightness: Math.max(1, Math.round(bri * 2.55)) } : {}),
    ...(fade !== undefined ? { customFade: true, fade } : {}),
    ...(every !== undefined ? { every } : {}),
    ...(mix !== undefined ? { mix } : {}),
  };
  if (typeof s.dynamic === "boolean") out.dynamic = s.dynamic;
  if (typeof s.shuffle === "boolean") out.shuffle = s.shuffle;
  if (typeof s.smart_shuffle === "boolean") {
    out.smart = s.smart_shuffle;
    if (s.smart_shuffle) out.shuffle = true;
  }
  if (typeof s.turn_on_off_lights === "boolean") out.offLights = s.turn_on_off_lights;
  return out;
};

export const validate = (config: CardConfig): void => {
  if (!config || typeof config !== "object") throw new Error("Invalid configuration");
  const obj = (k: "targets" | "available" | "settings") => {
    const v = config[k] as unknown;
    if (v !== undefined && v !== null && (typeof v !== "object" || Array.isArray(v))) throw new Error(`${k} must be a map`);
  };
  if (config.add_lights !== undefined && typeof config.add_lights !== "boolean") throw new Error("add_lights must be true or false");
  obj("targets");
  obj("available");
  obj("settings");
  const known = (k: string, v: unknown, all: readonly string[]) => {
    const bad = list(v as string[]).find((x) => !all.includes(x));
    if (bad) throw new Error(`${k}: "${bad}" is not one of ${all.join(", ")}`);
  };
  if (config.search !== false) known("search", config.search, KINDS);
  known("hide", config.hide, PARTS);
};

export const sameIds = (a: TargetIds, b: TargetIds): boolean =>
  KEYS.every((k) => [...list(a[k])].sort().join() === [...list(b[k])].sort().join());
