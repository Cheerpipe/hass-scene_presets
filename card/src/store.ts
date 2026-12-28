/** What every card of the page shares: presets, running scenes, favorites and last use. */
import type { DynamicScene, HomeAssistant, PresetData, Target } from "./types.ts";

export const ASSETS = "/assets/scene_presets/";
/** The copy of this browser, also used by the panel: it shows them before Home Assistant answers. */
const FAVORITES = "scene_presets_apply_page_favorite_presets";
/** Set once the favorites this browser had are in Home Assistant. */
const SHARED = "scene_presets_favorites_shared";
const USER_DATA = "scene_presets_card";

/** The last preset a card applied, shared by the devices of a user. */
export interface Last {
  preset: string;
  target: Target;
  at: number;
  /** Until when its fade lasts: the lights do not show its colors before. */
  until: number;
}

let presets: Promise<PresetData> | undefined;
export const loadPresets = (hass: HomeAssistant): Promise<PresetData> => {
  presets ??= fetch(hass.hassUrl(`${ASSETS}scene_presets.json`))
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<PresetData>;
    })
    .catch((err) => {
      presets = undefined;
      throw err;
    });
  return presets;
};

let running: Promise<DynamicScene[]> | undefined;
/** Running scenes. Cards that ask at the same time share one request. */
export const loadScenes = (hass: HomeAssistant): Promise<DynamicScene[]> => {
  running ??= hass
    .callWS<{ dynamic_scenes: DynamicScene[] }>({ type: "scene_presets/get_dynamic_scenes" })
    .then((r) => r.dynamic_scenes)
    .finally(() => (running = undefined));
  return running;
};

export const readFavorites = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(FAVORITES) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
export const writeFavorites = (ids: string[]): void => {
  try {
    localStorage.setItem(FAVORITES, JSON.stringify(ids));
  } catch {
    // Private mode: they last until the page is reloaded.
  }
};

/** The favorites of the home. The first time, it adds the ones this browser had on its own. */
export const loadFavorites = async (hass: HomeAssistant): Promise<string[]> => {
  const own = readFavorites();
  try {
    const first = !localStorage.getItem(SHARED);
    if (first && own.length) return await changeFavorites(hass, { add: own });
    const { preset_ids } = await hass.callWS<{ preset_ids: string[] }>({ type: "scene_presets/get_favorites" });
    writeFavorites(preset_ids);
    localStorage.setItem(SHARED, "1");
    return preset_ids;
  } catch {
    return own;
  }
};
export const changeFavorites = async (hass: HomeAssistant, change: { add?: string[]; remove?: string[] }): Promise<string[]> => {
  const { preset_ids } = await hass.callWS<{ preset_ids: string[] }>({ type: "scene_presets/change_favorites", ...change });
  writeFavorites(preset_ids);
  localStorage.setItem(SHARED, "1");
  return preset_ids;
};

type Saved = Record<string, Last>;
const readSaved = async (hass: HomeAssistant): Promise<Saved> =>
  (await hass.callWS<{ value: Saved | null }>({ type: "frontend/get_user_data", key: USER_DATA }))
    .value ?? {};

export const readLast = async (hass: HomeAssistant, key: string): Promise<Last | undefined> => {
  try {
    return (await readSaved(hass))[key];
  } catch {
    return undefined;
  }
};
export const writeLast = async (hass: HomeAssistant, key: string, last: Last): Promise<void> => {
  try {
    const all = Object.entries({ ...(await readSaved(hass)), [key]: last });
    all.sort((a, b) => b[1].at - a[1].at);
    await hass.callWS({
      type: "frontend/set_user_data",
      key: USER_DATA,
      value: Object.fromEntries(all.slice(0, 40)),
    });
  } catch {
    // Only the memory between openings is lost.
  }
};
