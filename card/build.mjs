import { readFileSync } from "node:fs";
import * as esbuild from "esbuild";

const pkg = JSON.parse(readFileSync(new URL("../custom_components/scene_presets/manifest.json", import.meta.url)));
await esbuild.build({
  entryPoints: ["src/ha-scene-presets-card.ts"],
  outfile: "../custom_components/scene_presets/frontend/scene_presets_card.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  legalComments: "none",
  define: { __VERSION__: JSON.stringify(pkg.version) },
  logLevel: "info",
});
