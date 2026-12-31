import assert from "node:assert/strict";
import { test } from "node:test";
import { speedOf, wayOf } from "../src/swipe.ts";

test("a swipe is of the line unless it is clearly vertical", () => {
  const at = (deg: number, far = 20) => wayOf(Math.cos((deg * Math.PI) / 180) * far, Math.sin((deg * Math.PI) / 180) * far);
  for (const deg of [0, 30, 45, 60, -60, 120, 180]) assert.equal(at(deg), "line", String(deg));
  for (const deg of [70, 90, -90, 110]) assert.equal(at(deg), "page", String(deg));
});
test("a finger that settles does not decide", () => {
  assert.equal(wayOf(0, 1), undefined);
  assert.equal(wayOf(0, 0), undefined);
  assert.equal(wayOf(1, 1), "line");
  assert.equal(wayOf(0, 4), "page");
});
test("the line goes on only if the finger was moving when it left", () => {
  const samples = [0, 10, 20, 30].map((at) => ({ x: at * 2, at }));
  assert.equal(speedOf(samples, 35), 2);
  assert.equal(speedOf(samples, 120), 2);
  assert.equal(speedOf(samples, 400), 0);
  assert.equal(speedOf([], 0), 0);
});
