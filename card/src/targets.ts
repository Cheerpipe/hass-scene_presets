/** Which lights a target reaches, with the rules of Home Assistant and of the integration. */
import type { HassEntity, HomeAssistant, RegistryEntity, Target, TargetIds } from "./types.ts";

export const KEYS = ["entity_id", "device_id", "area_id", "floor_id", "label_id"] as const;
export type TargetKey = (typeof KEYS)[number];

export const list = (v: string | string[] | undefined | null): string[] =>
  v === undefined || v === null || v === "" ? [] : Array.isArray(v) ? v : [v];

export const isEmpty = (t: TargetIds | undefined): boolean =>
  !t || KEYS.every((k) => !list(t[k]).length);

/** Scenes set colors, white or brightness: a light that only switches is left out. */
const dimmable = (s: HassEntity): boolean => {
  const modes = s.attributes.supported_color_modes as string[] | undefined;
  return !modes || modes.some((m) => m !== "onoff" && m !== "unknown");
};

/** Platforms whose lights are only a way to name several lights. */
const GROUPS = new Set(["group", "relative_light_group"]);

const expand = (hass: HomeAssistant, id: string, out: Set<string>, depth = 0): void => {
  if (depth > 4 || !/^(light|group)\./.test(id)) return;
  const state = hass.states[id];
  if (!state) return;
  const members = list(state.attributes.entity_id);
  // A light with members that is not a group (Lightener, Hue room…) is one light, and so
  // is a group that hides its members: that is how one lamp with many bulbs is made.
  const platform = hass.entities[id]?.platform;
  const single =
    id.startsWith("light.") &&
    ((platform && !GROUPS.has(platform)) ||
      (members.length > 0 && members.every((m) => hass.entities[m]?.hidden)));
  if (!members.length || single) {
    if (id.startsWith("light.") && dimmable(state)) out.add(id);
    return;
  }
  for (const m of members) expand(hass, m, out, depth + 1);
};

/** A light that does not answer (no power, no network) cannot take a scene. */
export const answers = (hass: HomeAssistant, id: string): boolean =>
  ![undefined, "unavailable", "unknown"].includes(hass.states[id]?.state);

const usable = (e: RegistryEntity): boolean => !e.hidden && !e.entity_category;

/** Entity ids a target names, directly or through a device, an area, a floor or a label. */
const reach = (hass: HomeAssistant, target: TargetIds): Set<string> => {
  const ids = new Set(list(target.entity_id));
  const devices = new Set(list(target.device_id));
  const areas = new Set(list(target.area_id));
  const floors = new Set(list(target.floor_id));
  const labels = new Set(list(target.label_id));
  if (!devices.size && !areas.size && !floors.size && !labels.size) return ids;
  const tagged = (l: string[] | undefined) => !!labels.size && !!l?.some((x) => labels.has(x));
  for (const a of Object.values(hass.areas))
    if (a && ((a.floor_id && floors.has(a.floor_id)) || tagged(a.labels))) areas.add(a.area_id);
  if (labels.size)
    for (const d of Object.values(hass.devices)) if (d && tagged(d.labels)) devices.add(d.id);
  for (const e of Object.values(hass.entities)) {
    if (!e || !/^(light|group)\./.test(e.entity_id) || !usable(e)) continue;
    const area = e.area_id ?? (e.device_id ? hass.devices[e.device_id]?.area_id : undefined);
    if (tagged(e.labels) || (area && areas.has(area)) || (e.device_id && devices.has(e.device_id)))
      ids.add(e.entity_id);
  }
  return ids;
};

export const resolve = (hass: HomeAssistant, target: TargetIds | undefined): string[] => {
  if (isEmpty(target)) return [];
  const out = new Set<string>();
  for (const id of reach(hass, target!)) expand(hass, id, out);
  const name = (id: string) => String(hass.states[id]?.attributes.friendly_name ?? id);
  return [...out].sort((a, b) => name(a).localeCompare(name(b), undefined, { numeric: true }));
};

const without = (t: TargetIds, drop: Set<string>, hass: HomeAssistant): TargetIds => {
  const out: TargetIds = {};
  for (const k of KEYS) {
    const keep = list(t[k]).filter((v) => !resolve(hass, { [k]: v }).some((id) => drop.has(id)));
    if (keep.length) out[k] = keep;
  }
  return out;
};

/** Leaves a light out, or takes it back, writing the exclusion the target picker writes. */
export const toggleLight = (hass: HomeAssistant, target: Target, id: string): Target => {
  const cut = new Set(resolve(hass, target.exclude));
  const next: Target = { ...target };
  if (!resolve(hass, { ...target, exclude: undefined } as TargetIds).includes(id)) {
    // Not in the target yet: one of the other lights the card offers.
    next.entity_id = [...list(target.entity_id), id];
    if (!cut.has(id)) return next;
  } else if (!cut.has(id)) {
    next.exclude = { ...target.exclude, entity_id: [...list(target.exclude?.entity_id), id] };
    return next;
  }
  // It may be out because of an area or a label: the other lights of it stay out.
  const kept = without(target.exclude!, new Set([id]), hass);
  const still = new Set(resolve(hass, kept));
  const pool = resolve(hass, { ...target, exclude: undefined } as TargetIds);
  const rest = pool.filter((x) => x !== id && cut.has(x) && !still.has(x));
  if (rest.length) kept.entity_id = [...list(kept.entity_id), ...rest];
  if (isEmpty(kept)) delete next.exclude;
  else next.exclude = kept;
  return next;
};
