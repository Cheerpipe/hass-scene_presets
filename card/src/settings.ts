/**
 * The settings of the integration. They are entities, so the panel, the
 * automations and every card of the house show and change the same values.
 */
import type { HomeAssistant } from "./types.ts";

export const SENSOR = "sensor.scene_presets_dynamic_scene";
export const ENTITIES = {
  customBrightness: "switch.scene_presets_custom_brightness",
  brightness: "number.scene_presets_custom_brightness_value",
  customFade: "switch.scene_presets_custom_transition",
  fade: "number.scene_presets_custom_transition",
  shuffle: "switch.scene_presets_shuffle",
  smart: "switch.scene_presets_smart_shuffle",
  dynamic: "switch.scene_presets_dynamic",
  every: "number.scene_presets_dynamic_interval",
  mix: "number.scene_presets_dynamic_transition",
  offLights: "switch.scene_presets_turn_on_off_lights",
} as const;
export type Setting = keyof typeof ENTITIES;
export type Values = Record<Setting, number | boolean>;

/** Tells every scene that is on, also the ones that stay still. */
export const ACTIVE = "sensor.scene_presets_active_scene";

export const DEFAULTS: Record<Setting, number | boolean> = {
  customBrightness: false,
  brightness: 128,
  customFade: false,
  fade: 60,
  shuffle: false,
  smart: false,
  dynamic: false,
  every: 60,
  mix: 45,
  offLights: false,
};

/** Shows a change at once, until Home Assistant confirms it. */
export class Settings {
  private pending = new Map<Setting, { value: number | boolean; until: number }>();
  /** Values of this card only: changing them does not touch the entities. */
  private own: Partial<Values> = {};
  constructor(private changed: () => void) {}

  preload(values: Partial<Values>): void {
    this.own = { ...values };
  }
  get isOwn(): boolean {
    return Object.keys(this.own).length > 0;
  }

  get<T extends number | boolean>(hass: HomeAssistant, key: Setting): T {
    if (this.own[key] !== undefined) return this.own[key] as T;
    const state = hass.states[ENTITIES[key]]?.state;
    const def = DEFAULTS[key];
    const known = state !== undefined && state !== "unavailable" && state !== "unknown";
    const now = !known ? def : typeof def === "boolean" ? state === "on" : Number(state);
    const wait = this.pending.get(key);
    if (wait && (wait.value === now || Date.now() > wait.until)) this.pending.delete(key);
    return (this.pending.get(key)?.value ?? now) as T;
  }

  async set(hass: HomeAssistant, values: Partial<Values>): Promise<void> {
    const calls: Promise<unknown>[] = [];
    for (const [k, value] of Object.entries(values) as [Setting, number | boolean][]) {
      if (this.get(hass, k) === value) continue;
      if (this.own[k] !== undefined) {
        this.own[k] = value;
        this.changed();
        continue;
      }
      this.pending.set(k, { value, until: Date.now() + 4000 });
      calls.push(
        typeof value === "boolean"
          ? hass.callService("switch", value ? "turn_on" : "turn_off", { entity_id: ENTITIES[k] })
          : hass.callService("number", "set_value", { entity_id: ENTITIES[k], value }),
      );
    }
    if (!calls.length) return;
    this.changed();
    setTimeout(this.changed, 4100);
    await Promise.all(calls);
  }
}
