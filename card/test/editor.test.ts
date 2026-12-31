import assert from "node:assert/strict";
import { test } from "node:test";
import { fromForm, toForm } from "../src/editor-form.ts";
import type { CardConfig, HomeAssistant, PresetData } from "../src/types.ts";

const hass = { states: {}, entities: {}, devices: {}, areas: { x1: { area_id: "x1", name: "Salón" }, x2: { area_id: "x2", name: "Cocina" } } } as unknown as HomeAssistant;
const data = {
  categories: [{ id: "c1", name: "Cozy" }, { id: "c2", name: "Dreamy" }],
  presets: [{ id: "p1", name: "Sunset", categoryId: "c1", lights: [] }, { id: "p2", name: "Twin", categoryId: "c1", lights: [] }, { id: "p3", name: "Twin", categoryId: "c2", lights: [] }],
} as PresetData;
const type = "custom:scene-presets-card";
const same = (c: Partial<CardConfig>, back: Partial<CardConfig> = c) =>
  assert.deepEqual(fromForm({ type, ...c }, toForm(hass, { type, ...c }, data), data), { type, ...back });

test("opening and saving changes nothing", () => {
  same({});
  same({ area: "x1" });
  same({ area: ["x1", "x2"], search: ["label"] });
  same({ area: "x1", search: false });
  same({ available: { label_id: ["a"] }, targets: { entity_id: ["light.a"], exclude: { entity_id: ["light.b"] } } });
  same({ entity: "this" });
  same({ area: "x1", add_lights: true });
  same({ area: "x1", add_lights: true, search: ["entity", "label"] });
  same({ area: "x1", add_lights: true, search: false, hide: ["picker"] }, { area: "x1", add_lights: true });
  same({ entity: "light.a" });
  same({ hide: ["power", "copy"], tab: "settings", color: "red", title: "Hola", categories: ["Cozy"], category: "Cozy" });
  same({ settings: { preset: "Sunset", brightness_pct: 40, fade: 0, dynamic: false } });
  same({ settings: { dynamic: true, interval: 30, transition: 10, shuffle: false, turn_on_off_lights: true } });
  same({ plain: true, grid_options: { rows: 8 }, visibility: [] } as never);
});
test("names and ids", () => {
  same({ area: "salon" }, { area: "x1" });
  same({ settings: { preset: "p1" } }, { settings: { preset: "Sunset" } });
  same({ settings: { preset: "p3" } });
});
test("a new kind of card", () => {
  const from = (c: Partial<CardConfig>, change: object) => fromForm({ type, ...c }, { ...toForm(hass, { type, ...c }, data), ...change }, data);
  assert.deepEqual(from({}, { scope: "area", area: ["x1"], search: ["entity", "label"] }), { type, area: "x1" });
  assert.deepEqual(from({ area: "x1" }, { scope: "home", search: ["entity", "device", "area", "label"] }), { type });
  assert.deepEqual(from({ area: "x1", add_lights: true }, { scope: "home" }), { type });
  assert.deepEqual(from({}, { search: [] }), { type, search: false });
});
