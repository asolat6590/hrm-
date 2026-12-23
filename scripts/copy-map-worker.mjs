// MapLibre 6 loads its web worker from a separate file, which the bundler
// does not serve. Copy it into public/ so it is available at /maplibre/.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("maplibre-gl/dist/maplibre-gl.css"));
mkdirSync("public/maplibre", { recursive: true });
copyFileSync(
  join(dist, "maplibre-gl-worker.mjs"),
  "public/maplibre/maplibre-gl-worker.mjs",
);
console.log("maplibre worker → public/maplibre/");
