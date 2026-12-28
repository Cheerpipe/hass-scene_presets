import assert from "node:assert/strict";
import { test } from "node:test";
import { entryAt, measure, nearest, reading, shift, toEntries } from "../src/strip.ts";

const size = { closed: 40, open: 160, name: 20, gap: 10 };
const letters = (from: string, n: number) => Array.from({ length: n }, (_, i) => `${from}${i}`);
const line = (favorites: string[], active?: string) =>
  measure(toEntries([{ id: "fav", presets: favorites }, { id: "a", presets: letters("a", 10) }, { id: "b", presets: letters("b", 3) }]), active, size);

test("favorites are also in their category", () => {
  const s = line(["a1"]);
  assert.deepEqual(s.entries.filter((e) => e.preset === "a1").map((e) => e.section), ["fav", "a"]);
  assert.deepEqual(s.at.slice(0, 3), [0, 80, 160]);
  assert.equal(nearest(s, 0, "a1"), 0);
  assert.equal(nearest(s, 200, "a1"), 2);
});
test("what is on screen does not move when presets before it change", () => {
  const before = line(["a1"], "a1");
  const x = before.at[8]!;
  const now = line(["a1", "a2"], "b0");
  assert.equal(before.entries[entryAt(before, x)]!.key, now.entries[entryAt(now, x + shift(before, now, x))]!.key);
});
test("the category is the one of the first preset on screen, and the last ones are reached", () => {
  const s = line(["a1"]);
  const at = (x: number) => s.entries[reading(s, x, 300, 30)]!.section;
  assert.equal(at(0), "fav");
  assert.equal(at(80), "a");
  assert.equal(at(s.width - 300), "b");
});
