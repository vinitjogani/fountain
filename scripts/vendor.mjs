// Refreshes vendor/ (three.js trimmed to what the hero uses, and GSAP) and the UI typeface.
// The results are committed, so the site itself still has no build step.
// Run: npm install && npm run vendor
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const nm = (p) => resolve(root, "node_modules", p);
mkdirSync(resolve(root, "vendor"), { recursive: true });
await build({
  entryPoints: [resolve(root, "scripts/three-entry.js")], outfile: resolve(root, "vendor/three.min.js"),
  bundle: true, minify: true, format: "iife", globalName: "THREE", legalComments: "inline",
});
for (const f of ["gsap", "ScrollTrigger"]) copyFileSync(nm(`gsap/dist/${f}.min.js`), resolve(root, `vendor/${f}.min.js`));
copyFileSync(nm("@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2"), resolve(root, "fonts/familjen-grotesk-latin.woff2"));
console.log("vendored");
