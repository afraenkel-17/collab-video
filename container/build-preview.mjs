// Builds the Player preview into a folder (default: the collab-3d repo next to this one).
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
const out = path.resolve(process.argv[2] ?? "../../collab-3d/public/viewer/video");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
await build({
  entryPoints: ["preview/preview.tsx"],
  bundle: true,
  minify: true,
  format: "iife",
  outfile: path.join(out, "preview.js"),
  loader: { ".woff2": "file", ".woff": "file" },
  assetNames: "fonts/[name]-[hash]",
  define: { "process.env.NODE_ENV": '"production"' },
  jsx: "automatic",
  logLevel: "warning",
});
fs.copyFileSync("preview/index.html", path.join(out, "index.html"));
console.log("Preview built in", out);
