/** Builds dist/chrome and dist/firefox. */
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { manifest, type Browser } from "./manifest.ts";

const { version } = JSON.parse(await readFile("package.json", "utf8")) as { version: string };

for (const browser of ["chrome", "firefox"] satisfies Browser[]) {
  const outdir = `dist/${browser}`;
  await rm(outdir, { recursive: true, force: true });
  await build({
    entryPoints: {
      background: "src/background.ts",
      "page-hook": "src/google-messages/page-hook.ts",
      relay: "src/google-messages/relay.ts",
      otp: "src/otp/content.ts",
      popup: "src/popup.ts",
      ...(browser === "chrome" && { offscreen: "src/offscreen.ts" }),
    },
    outdir,
    bundle: true,
    format: "iife",
    target: browser === "chrome" ? "chrome120" : "firefox128",
    logLevel: "warning",
  });
  await cp("static", outdir, { recursive: true, filter: (f) => browser === "chrome" || !f.endsWith("offscreen.html") });
  await writeFile(`${outdir}/manifest.json`, JSON.stringify(manifest(browser, version), null, 2));
  console.log(`built ${outdir}`);
}
