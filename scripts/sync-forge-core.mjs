#!/usr/bin/env node
/**
 * Mirror src/readiness.js + src/graph.js into forge-app/src/ so the Forge
 * app is self-contained (Forge bundles only files under forge-app/).
 * Usage: node scripts/sync-forge-core.mjs [--check]
 */
import { copyFileSync, readFileSync } from "node:fs";

const files = ["readiness.js", "graph.js"];
let diverged = false;

for (const f of files) {
  const src = new URL(`../src/${f}`, import.meta.url);
  const dst = new URL(`../forge-app/src/${f}`, import.meta.url);
  if (process.argv.includes("--check")) {
    try {
      if (readFileSync(src, "utf8") !== readFileSync(dst, "utf8")) {
        console.error(`DIVERGED: ${f} — run: npm run sync-forge`);
        diverged = true;
      }
    } catch {
      console.error(`MISSING: forge-app/src/${f} — run: npm run sync-forge`);
      diverged = true;
    }
  } else {
    copyFileSync(src, dst);
    console.log(`synced ${f} -> forge-app/src/${f}`);
  }
}
if (diverged) process.exit(1);
