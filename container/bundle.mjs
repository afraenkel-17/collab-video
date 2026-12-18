// Builds the Remotion bundle once, at image build time.
import { bundle } from "@remotion/bundler";
import { ensureBrowser } from "@remotion/renderer";
import path from "node:path";
const out = await bundle({ entryPoint: path.resolve("src/index.ts"), outDir: path.resolve("build") });
console.log("Bundle written to", out);

if (process.argv.includes("--browser")) {
  // Downloads Chrome Headless Shell into node_modules for the image.
  await ensureBrowser();
  console.log("Browser ready");
}
