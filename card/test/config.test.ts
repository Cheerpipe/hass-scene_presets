import assert from "node:assert/strict";
import { test } from "node:test";
import { context, preload, validate } from "../src/config.ts";
import { answers, resolve, toggleLight } from "../src/targets.ts";
import type { CardConfig, HomeAssistant } from "../src/types.ts";

const color = { supported_color_modes: ["xy"] };
const light = (id: string, extra = {}) => [`light.${id}`, { entity_id: `light.${id}`, state: "on", last_changed: "", attributes: { friendly_name: id, ...color, ...extra } }];
const reg = (id: string, area: string | null, extra = {}) => [`light.${id}`, { entity_id: `light.${id}`, area_id: area, platform: "hue", labels: [], ...extra }];
const hass = {
  states: Object.fromEntries([light("a"), light("b"), light("c"), light("group", { entity_id: ["light.a", "light.b"] }), light("lamp", { entity_id: ["light.a", "light.b"] })]),
  entities: Object.fromEntries([reg("a", "x1"), reg("b", "x1", { labels: ["read"] }), reg("c", "x2", { labels: ["read"] }), reg("group", null, { platform: "relative_light_group" }), reg("lamp", null, { platform: "lightener" })]),
  devices: {},
  areas: { x1: { area_id: "x1", name: "Salón" }, x2: { area_id: "x2", name: "Cocina" } },
} as unknown as HomeAssistant;
const card = (c: Partial<CardConfig>) => context(hass, { type: "x", ...c });

test("no options: the whole home", () => {
  assert.deepEqual(card({}), { start: {}, search: ["entity", "device", "area", "label"] });
});
test("an area, by name or by id, limits lights and search", () => {
  for (const area of ["x1", "salon", ["Salón"]])
    assert.deepEqual(card({ area }), { start: { area_id: ["x1"] }, available: { area_id: ["x1"] }, search: ["entity", "label"] });
});
test("available lights are chosen unless targets says which", () => {
  const available = { entity_id: ["light.a", "light.b"] };
  assert.deepEqual(card({ available }).start, available);
  assert.deepEqual(card({ available, targets: { entity_id: "light.a" } }).start, { entity_id: "light.a" });
  assert.deepEqual(card({ area: "x1", search: false }).search, []);
});
test("add_lights: the search offers the whole home to a card with its own lights", () => {
  const all = ["entity", "device", "area", "label"];
  assert.deepEqual(card({ area: "x1", add_lights: true }), { start: { area_id: ["x1"] }, available: { area_id: ["x1"] }, more: true, search: all });
  assert.deepEqual(card({ available: { entity_id: ["light.a"] }, search: false, add_lights: true }).search, all);
  assert.deepEqual(card({ area: "x1", search: ["entity"], add_lights: true }).search, ["entity"]);
  assert.deepEqual(card({ add_lights: true }), card({}));
  assert.throws(() => validate({ type: "x", add_lights: "yes" as never }), /add_lights/);
});
test("preloaded values", () => {
  assert.deepEqual(preload(undefined), {});
  assert.deepEqual(preload({ brightness_pct: 60, fade: 2, dynamic: true, interval: 999, transition: 30, smart_shuffle: true }), {
    customBrightness: true, brightness: 153, customFade: true, fade: 2, every: 300, mix: 30, dynamic: true, smart: true, shuffle: true,
  });
});
test("wrong options say what is wrong", () => {
  assert.throws(() => validate({ type: "x", hide: ["foo"] }), /"foo"/);
  assert.throws(() => validate({ type: "x", search: ["rooms"] as never }), /"rooms"/);
  validate({ type: "x", search: false, hide: ["picker"] });
});
test("groups are their lights, a composed lamp is one", () => {
  assert.deepEqual(resolve(hass, { entity_id: "light.group" }), ["light.a", "light.b"]);
  assert.deepEqual(resolve(hass, { entity_id: "light.lamp" }), ["light.lamp"]);
});
test("tapping a light", () => {
  assert.deepEqual(toggleLight(hass, { area_id: ["x1"] }, "light.a"), { area_id: ["x1"], exclude: { entity_id: ["light.a"] } });
  assert.deepEqual(toggleLight(hass, { entity_id: ["light.a"] }, "light.b"), { entity_id: ["light.a", "light.b"] });
});
test("a light answers unless it is unavailable, unknown or missing", () => {
  const states = Object.fromEntries(["on", "off", "unavailable", "unknown"].map((s) => [`light.${s}`, { state: s }]));
  const h = { ...hass, states } as unknown as HomeAssistant;
  assert.deepEqual(["on", "off", "unavailable", "unknown", "gone"].filter((s) => answers(h, `light.${s}`)), ["on", "off"]);
});
