import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { matchPreset } from "../src/color.ts";

const data = JSON.parse(readFileSync(new URL("../../hass-scene_presets/custom_components/scene_presets/presets.json", import.meta.url), "utf8"));
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

for (const [n, noise, own] of [[1, 0.002, 0], [3, 0.002, 0], [5, 0.002, 0], [5, 0.006, 0], [5, 0.002, 1], [8, 0.004, 1]] as const) {
  test(`${n} lights, noise ${noise}, ${own ? "own" : "preset"} brightness`, () => {
    let ok = 0, wrong = 0, none = 0;
    for (const p of data.presets.filter((x: any) => !own || x.lights.length > 1)) for (let r = 0; r < 10; r++) {
      const start = Math.floor(rnd() * p.lights.length);
      const colors = Array.from({ length: n }, (_, i) => { const l = p.lights[(start + i) % p.lights.length]; return [l.x + (rnd() - 0.5) * 2 * noise, l.y + (rnd() - 0.5) * 2 * noise] as [number, number]; });
      const got = matchPreset(colors, own ? 40 + rnd() * 200 : p.bri, data.presets);
      if (got === p.id) ok++; else if (got) wrong++; else none++;
    }
    const all = ok + wrong + none;
    console.log(`   n=${n} noise=${noise} own=${own}: right ${(100 * ok / all).toFixed(1)}% wrong ${(100 * wrong / all).toFixed(1)}% unknown ${(100 * none / all).toFixed(1)}%`);
    if (n >= 3 && noise <= 0.004) assert.ok(wrong / all < 0.03, `wrong ${wrong / all}`);
  });
}
test("lights that show no preset", () => {
  let hits = 0;
  for (let i = 0; i < 300; i++) if (matchPreset(Array.from({ length: 4 }, () => [0.2 + rnd() * 0.4, 0.15 + rnd() * 0.4] as [number, number]), 150, data.presets)) hits++;
  assert.ok(hits < 6, `${hits}`);
});
