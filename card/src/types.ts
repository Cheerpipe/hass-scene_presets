export interface Preset {
  id: string;
  categoryId: string;
  name: string;
  img?: string;
  bri?: number;
  lights: { x: number; y: number }[];
}
export interface PresetData {
  categories: { id: string; name: string }[];
  presets: Preset[];
}
/** What a target can hold, as the integration and the target picker use it. */
export interface TargetIds {
  entity_id?: string | string[];
  device_id?: string | string[];
  area_id?: string | string[];
  floor_id?: string | string[];
  label_id?: string | string[];
}
export interface Target extends TargetIds {
  exclude?: TargetIds;
}
export interface DynamicScene {
  id: string;
  interval: number;
  running: boolean;
  parameters: {
    preset_id: string;
    light_entity_ids: string[];
    brightness?: number | null;
    transition?: number;
    turn_on_off_lights?: boolean;
  };
}
/** A scene that is on, as the sensor of the integration tells it. */
export interface ActiveScene {
  preset_id: string;
  dynamic: boolean;
  lights: string[];
}
export interface HassEntity {
  entity_id: string;
  state: string;
  last_changed: string;
  attributes: Record<string, any>;
}
export interface RegistryEntity {
  entity_id: string;
  area_id?: string | null;
  device_id?: string | null;
  labels?: string[];
  hidden?: boolean;
  entity_category?: string | null;
  platform?: string;
}
export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  entities: Record<string, RegistryEntity | undefined>;
  devices: Record<string, { id: string; area_id?: string | null; labels?: string[] } | undefined>;
  areas: Record<string, { area_id: string; name: string; floor_id?: string | null; labels?: string[] } | undefined>;
  floors?: Record<string, { floor_id: string; name: string } | undefined>;
  locale?: { language: string };
  language?: string;
  themes?: { darkMode?: boolean };
  localize?(key: string): string;
  hassUrl(path?: string): string;
  callWS<T>(msg: Record<string, unknown>): Promise<T>;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
}
export type SearchKind = "entity" | "device" | "area" | "label";
export interface CardConfig {
  type: string;
  title?: string;
  color?: string;
  grid_options?: { rows?: number | string };
  area?: string | string[];
  entity?: string;
  targets?: Target;
  available?: Target;
  search?: SearchKind[] | false;
  add_lights?: boolean;
  settings?: {
    preset?: string;
    brightness_pct?: number;
    fade?: number;
    dynamic?: boolean;
    interval?: number;
    transition?: number;
    shuffle?: boolean;
    smart_shuffle?: boolean;
    turn_on_off_lights?: boolean;
  };
  hide?: string[];
  category?: string;
  categories?: string[];
  tab?: "lights" | "settings";
  plain?: boolean;
}
