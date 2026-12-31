/** The form of the editor: what it shows for a config, and the config it writes back. */
import { context, KINDS, PARTS, plainText, type Part } from "./config.ts";
import { isEmpty, list, resolve } from "./targets.ts";
import type { CardConfig, HomeAssistant, Preset, PresetData, SearchKind, Target } from "./types.ts";

export type Scope = "home" | "area" | "custom" | "popup";
type Choice = "shared" | "on" | "off";
type Order = "shared" | "in_order" | "random" | "smooth";

const CARD_PARTS: Part[] = ["power", "category", "browse", "brightness", "lights", "settings"];
const LIGHT_PARTS: Part[] = ["picker", "off_lights"];
const SETTING_PARTS: Part[] = ["fade", "auto", "interval", "transition", "order", "reset", "copy"];
export const GROUPS = { show_card: CARD_PARTS, show_lights: LIGHT_PARTS, show_settings: SETTING_PARTS } as const;

/** What the form edits. Some fields join or split options so each one is a clear question. */
export interface FormData {
  scope: Scope;
  area: string[];
  available?: Target;
  targets?: Target;
  add_lights: boolean;
  search: SearchKind[];
  title?: string;
  color?: string;
  tab: "lights" | "settings";
  category?: string;
  categories: string[];
  show_card: Part[];
  show_lights: Part[];
  show_settings: Part[];
  settings: {
    preset?: string;
    brightness_pct?: number;
    fade?: number;
    dynamic: Choice;
    interval?: number;
    transition?: number;
    order: Order;
    turn_on_off_lights: Choice;
  };
}

const choice = (v: boolean | undefined): Choice => (v === undefined || v === null ? "shared" : v ? "on" : "off");
const find = <T extends { id: string; name: string }>(all: T[] | undefined, key: string | undefined): T | undefined =>
  key ? all?.find((x) => x.id === key || plainText(x.name) === plainText(key)) : undefined;

export const toForm = (hass: HomeAssistant, config: CardConfig, data?: PresetData, scope?: Scope): FormData => {
  const s = config.settings ?? {};
  const ctx = context(hass, config);
  const hidden = config.hide ?? [];
  const shown = (parts: Part[]) => parts.filter((p) => !hidden.includes(p));
  const now: Scope =
    scope ??
    (config.entity === "this" ? "popup" : !isEmpty(config.available) ? "custom" : list(config.area).length ? "area" : "home");
  const targets = config.targets ?? (config.entity && config.entity !== "this" ? { entity_id: [config.entity] } : undefined);
  return {
    scope: now,
    area: now === "area" || list(config.area).length ? list(context(hass, { type: "", area: config.area ?? [] }).start.area_id) : [],
    ...(config.available ? { available: config.available } : {}),
    ...(targets ? { targets } : {}),
    add_lights: !!ctx.more,
    search: ctx.search,
    ...(config.title !== undefined ? { title: config.title } : {}),
    ...(config.color !== undefined ? { color: config.color } : {}),
    tab: config.tab ?? "lights",
    ...(config.category ? { category: find(data?.categories, config.category)?.id ?? config.category } : {}),
    categories: list(config.categories).map((c) => find(data?.categories, c)?.id ?? c),
    show_card: shown(CARD_PARTS),
    // The picker is what adds them.
    show_lights: LIGHT_PARTS.filter((p) => !hidden.includes(p) || (p === "picker" && ctx.more)),
    show_settings: shown(SETTING_PARTS),
    settings: {
      ...(s.preset ? { preset: find(data?.presets, s.preset)?.id ?? s.preset } : {}),
      ...(s.brightness_pct !== undefined ? { brightness_pct: s.brightness_pct } : {}),
      ...(s.fade !== undefined ? { fade: s.fade } : {}),
      dynamic: choice(s.dynamic),
      ...(s.interval !== undefined ? { interval: s.interval } : {}),
      ...(s.transition !== undefined ? { transition: s.transition } : {}),
      order: s.smart_shuffle ? "smooth" : s.shuffle === undefined ? "shared" : s.shuffle ? "random" : "in_order",
      turn_on_off_lights: choice(s.turn_on_off_lights),
    },
  };
};

/** Names read better in YAML; an id is only needed when two share the name. */
const readable = <T extends { id: string; name: string }>(all: T[] | undefined, id: string): string => {
  const it = all?.find((x) => x.id === id);
  return it && all!.filter((x) => plainText(x.name) === plainText(it.name)).length === 1 ? it.name : id;
};

const ORDER = [
  "type", "title", "color", "area", "entity", "available", "targets", "add_lights", "search", "settings", "categories", "category", "tab", "hide", "plain",
];
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Only a card with its own lights can add others to them. */
export const canAdd = (scope: Scope): boolean => scope === "area" || scope === "custom";
/** What the search offers when nobody says it. */
export const usualSearch = (scope: Scope, more: boolean): SearchKind[] => (scope === "area" && !more ? ["entity", "label"] : KINDS);

/** Only what differs from the defaults is written, and what the form does not know is kept. */
export const fromForm = (config: CardConfig, form: FormData, data?: PresetData): CardConfig => {
  const out: Record<string, unknown> = { ...config };
  const put = (k: string, v: unknown) => {
    if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) delete out[k];
    else out[k] = v;
  };
  const { scope } = form;
  put("area", scope === "area" ? (form.area.length === 1 ? form.area[0] : form.area) : undefined);
  put("available", scope === "custom" && !isEmpty(form.available) ? form.available : undefined);
  if (scope === "popup") {
    put("entity", "this");
    put("targets", undefined);
  } else {
    const target = form.targets && (!isEmpty(form.targets) || !isEmpty(form.targets.exclude)) ? form.targets : undefined;
    const kept = config.entity && config.entity !== "this" && target && same(list(target.entity_id), [config.entity]) && Object.keys(target).length === 1;
    put("entity", kept ? config.entity : undefined);
    put("targets", kept ? undefined : target);
  }
  const kinds = KINDS.filter((k) => form.search.includes(k));
  const more = canAdd(scope) && form.add_lights;
  put("add_lights", more ? true : undefined);
  const usual = usualSearch(scope, more);
  put("search", same(kinds, usual) ? undefined : kinds);
  if (!kinds.length) out.search = false;
  put("title", form.title);
  put("color", form.color);
  put("tab", form.tab === "lights" ? undefined : form.tab);
  put("category", form.category && readable(data?.categories, form.category));
  put("categories", form.categories.map((c) => readable(data?.categories, c)));
  const shown = [...form.show_card, ...form.show_lights, ...form.show_settings];
  put("hide", PARTS.filter((p) => !shown.includes(p)));

  const s = form.settings;
  const flag = (c: Choice) => (c === "shared" ? undefined : c === "on");
  const settings = Object.fromEntries(
    Object.entries({
      preset: s.preset && readable(data?.presets, s.preset),
      brightness_pct: s.brightness_pct,
      fade: s.fade,
      dynamic: flag(s.dynamic),
      interval: s.interval,
      transition: s.transition,
      shuffle: s.order === "shared" || s.order === "smooth" ? undefined : s.order === "random",
      smart_shuffle: s.order === "smooth" ? true : undefined,
      turn_on_off_lights: flag(s.turn_on_off_lights),
    }).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
  put("settings", Object.keys(settings).length ? settings : undefined);
  const rest = Object.keys(out).filter((k) => !ORDER.includes(k));
  return Object.fromEntries([...ORDER, ...rest].filter((k) => k in out).map((k) => [k, out[k]])) as unknown as CardConfig;
};

/** How many lights the card would offer, for the editor to tell. */
export const offered = (hass: HomeAssistant, config: CardConfig): number | undefined => {
  const { available, start } = context(hass, config);
  const from = available ?? (isEmpty(start) ? undefined : start);
  if (!from) return undefined;
  const cut = new Set(resolve(hass, from.exclude));
  return resolve(hass, from).filter((id) => !cut.has(id)).length;
};

export const presetsOf = (data: PresetData | undefined, categories: string[]): Preset[] =>
  (data?.presets ?? []).filter((p) => !categories.length || categories.includes(p.categoryId));
