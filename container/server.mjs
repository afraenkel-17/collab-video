// Render server inside the container. One render at a time; the Worker polls /status.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { makeCancelSignal, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const PORT = Number(process.env.PORT ?? 8080);
const SERVE_URL = path.resolve(process.env.BUNDLE_DIR ?? "build");
const OUT = process.env.OUT_DIR ?? "/tmp/renders";
const BROWSER = process.env.BROWSER_EXECUTABLE || undefined;
fs.mkdirSync(OUT, { recursive: true });

let job = { id: null, state: "idle", progress: 0, stage: null, error: null };
let cancel = null;

const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "content-type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const readJson = (req) =>
  new Promise((ok, fail) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch (e) { fail(e); } });
  });

async function run({ id, spec, asset_base }) {
  const started = Date.now();
  const inputProps = { ...spec, asset_base };
  const { cancelSignal, cancel: c } = makeCancelSignal();
  cancel = c;
  const file = path.join(OUT, `${id}.mp4`);
  const poster = path.join(OUT, `${id}.jpg`);
  try {
    job = { id, state: "rendering", progress: 0, stage: "preparing", error: null };
    const composition = await selectComposition({ serveUrl: SERVE_URL, id: "Montage", inputProps, browserExecutable: BROWSER, timeoutInMilliseconds: 60000 });
    job.stage = "rendering";
    await renderMedia({
      serveUrl: SERVE_URL,
      composition,
      inputProps,
      codec: "h264",
      crf: 20,
      pixelFormat: "yuv420p",
      outputLocation: file,
      browserExecutable: BROWSER,
      cancelSignal,
      timeoutInMilliseconds: 120000,
      onProgress: ({ progress, stitchStage }) => { job.progress = Math.round(progress * 1000) / 1000; job.stage = stitchStage === "muxing" ? "finishing" : "rendering"; },
    });
    job.stage = "poster";
    await renderStill({
      serveUrl: SERVE_URL, composition, inputProps, output: poster, imageFormat: "jpeg", jpegQuality: 85,
      frame: Math.min(composition.durationInFrames - 1, Math.round(composition.durationInFrames * 0.35)),
      browserExecutable: BROWSER,
    });
    job = {
      id, state: "done", progress: 1, stage: null, error: null,
      bytes: fs.statSync(file).size, poster_bytes: fs.statSync(poster).size,
      width: composition.width, height: composition.height, fps: composition.fps,
      duration_s: composition.durationInFrames / composition.fps, render_ms: Date.now() - started,
    };
  } catch (e) {
    job = { id, state: "failed", progress: job.progress, stage: null, error: String(e?.message ?? e).slice(0, 2000), render_ms: Date.now() - started };
  } finally {
    cancel = null;
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname === "/health") return send(res, 200, { ok: true, state: job.state });
      if (url.pathname === "/status") return send(res, 200, job);
      if (url.pathname === "/render" && req.method === "POST") {
        if (job.state === "rendering") return send(res, 409, { error: "busy", id: job.id });
        const body = await readJson(req);
        if (!body.id || !body.spec) return send(res, 400, { error: "id and spec required" });
        for (const f of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, f), { force: true });
        run(body);
        return send(res, 202, { started: body.id });
      }
      if (url.pathname === "/cancel" && req.method === "POST") {
        cancel?.();
        return send(res, 200, { cancelled: !!cancel });
      }
      if (url.pathname === "/output" || url.pathname === "/poster") {
        const id = url.searchParams.get("id");
        if (id !== job.id || job.state !== "done") return send(res, 404, { error: "not ready" });
        const file = path.join(OUT, `${id}.${url.pathname === "/output" ? "mp4" : "jpg"}`);
        const size = fs.statSync(file).size;
        res.writeHead(200, { "content-type": url.pathname === "/output" ? "video/mp4" : "image/jpeg", "content-length": size });
        return fs.createReadStream(file).pipe(res);
      }
      send(res, 404, { error: "not found" });
    } catch (e) {
      send(res, 500, { error: String(e?.message ?? e) });
    }
  })
  .listen(PORT, () => console.log(`render server on ${PORT}`));
