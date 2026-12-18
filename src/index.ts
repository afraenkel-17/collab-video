import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";

export interface Env {
  DB: D1Database;
  ASSETS: R2Bucket;
  RENDER_JOB: DurableObjectNamespace<RenderJob>;
  INSTANCE: string;
  MAX_CONCURRENT: string;
}

/** Virtual host the container uses to read project files; answered by AssetProxy, never the internet. */
const ASSET_HOST = "assets.internal";
const PORT = 8080;
const POLL_MS = 3000;
const MAX_RENDER_MS = 40 * 60 * 1000;
// Upper bound of the price per second for standard-4 (4 vCPU, 12 GiB, 20 GB): CPU is billed on active use only.
const USD_PER_SECOND: Record<string, number> = { "standard-4": 4 * 0.00002 + 12 * 0.0000025 + 20 * 0.00000007, "standard-3": 2 * 0.00002 + 8 * 0.0000025 + 16 * 0.00000007 };

type Row = { id: string; project_id: string; spec: string; status: string; started_at: string | null };
type Status = { id: string | null; state: "idle" | "rendering" | "done" | "failed"; progress: number; stage: string | null; error: string | null; bytes?: number; poster_bytes?: number; width?: number; height?: number; fps?: number; duration_s?: number; render_ms?: number };

/** Read access for the container to the project files of its own render, with byte ranges for video. */
export class AssetProxy extends WorkerEntrypoint<Env, { project: string }> {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const key = decodeURIComponent(new URL(request.url).pathname.slice(1));
    if (!key.startsWith(`projects/${this.ctx.props.project}/`) || key.includes("..")) return new Response("Forbidden", { status: 403 });
    const range = request.headers.get("range");
    const obj = await this.env.ASSETS.get(key, range ? { range: request.headers } : undefined);
    if (!obj) return new Response("Not found", { status: 404 });
    const headers = new Headers({ "accept-ranges": "bytes", "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream" });
    const r = (obj as R2ObjectBody).range as { offset: number; length: number } | undefined;
    if (range && r) {
      headers.set("content-range", `bytes ${r.offset}-${r.offset + r.length - 1}/${obj.size}`);
      headers.set("content-length", String(r.length));
      return new Response(request.method === "HEAD" ? null : (obj as R2ObjectBody).body, { status: 206, headers });
    }
    headers.set("content-length", String(obj.size));
    return new Response(request.method === "HEAD" ? null : (obj as R2ObjectBody).body, { headers });
  }
}

/** One Durable Object per render: queues, runs the container, saves the result. Driven by alarms. */
export class RenderJob extends DurableObject<Env> {
  private get box() {
    return this.ctx.container!;
  }

  async begin(id: string) {
    await this.ctx.storage.put({ id, phase: "queued" });
    await this.ctx.storage.setAlarm(Date.now());
  }

  async cancel() {
    const id = await this.ctx.storage.get<string>("id");
    if (!id) return;
    try {
      if (this.box.running) await this.box.getTcpPort(PORT).fetch("http://container/cancel", { method: "POST" });
    } catch { /* stopping anyway */ }
    await this.finish(id, "cancelled", { error: null });
  }

  async alarm() {
    const id = await this.ctx.storage.get<string>("id");
    const phase = await this.ctx.storage.get<string>("phase");
    if (!id || !phase || phase === "finished") return;
    const row = await this.env.DB.prepare(`SELECT id, project_id, spec, status, started_at FROM video_renders WHERE id = ?`).bind(id).first<Row>();
    if (!row || row.status === "cancelled") return this.stop();
    try {
      if (phase === "queued") return await this.startRender(row);
      if (phase === "rendering") return await this.poll(row);
    } catch (e) {
      const attempts = ((await this.ctx.storage.get<number>("errors")) ?? 0) + 1;
      await this.ctx.storage.put("errors", attempts);
      if (attempts >= 4) return this.finish(id, "failed", { error: e instanceof Error ? e.message : String(e) });
      await this.ctx.storage.setAlarm(Date.now() + 5000);
    }
  }

  private async startRender(row: Row) {
    const running = await this.env.DB.prepare(`SELECT count(*) AS n FROM video_renders WHERE status IN ('starting','rendering','saving') AND id != ?`).bind(row.id).first<{ n: number }>();
    if ((running?.n ?? 0) >= Number(this.env.MAX_CONCURRENT || 2)) {
      await this.env.DB.prepare(`UPDATE video_renders SET stage = 'waiting for a free renderer' WHERE id = ?`).bind(row.id).run();
      return this.ctx.storage.setAlarm(Date.now() + 15000);
    }
    await this.env.DB.prepare(`UPDATE video_renders SET status = 'starting', stage = 'starting renderer', started_at = datetime('now') WHERE id = ?`).bind(row.id).run();
    await this.ctx.storage.put("container_started", Date.now());
    if (!this.box.running) {
      await this.box.interceptOutboundHttp(ASSET_HOST, (this.ctx as any).exports.AssetProxy({ props: { project: row.project_id } }));
      this.box.start({ image: this.box.images.render, instance: (this.env.INSTANCE || "standard-4") as any, enableInternet: false } as any);
    }
    await this.box.setInactivityTimeout(5 * 60 * 1000);
    await this.waitReady();
    const res = await this.box.getTcpPort(PORT).fetch("http://container/render", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: row.id, spec: JSON.parse(row.spec), asset_base: `http://${ASSET_HOST}` }),
    });
    if (res.status !== 202 && res.status !== 409) throw new Error(`Renderer refused the job: ${res.status} ${await res.text()}`);
    await this.env.DB.prepare(`UPDATE video_renders SET status = 'rendering', stage = 'preparing' WHERE id = ?`).bind(row.id).run();
    await this.ctx.storage.put({ phase: "rendering", errors: 0 });
    await this.ctx.storage.setAlarm(Date.now() + POLL_MS);
  }

  private async waitReady() {
    let last: unknown;
    for (let i = 0; i < 120; i++) {
      try {
        const r = await this.box.getTcpPort(PORT).fetch("http://container/health", { signal: AbortSignal.timeout(1500) });
        await r.body?.cancel();
        if (r.ok) return;
      } catch (e) {
        last = e;
      }
      await scheduler.wait(500);
    }
    throw new Error(`Renderer did not start: ${last instanceof Error ? last.message : String(last)}`);
  }

  private async poll(row: Row) {
    if (!this.box.running) throw new Error("Renderer stopped unexpectedly");
    const s = (await (await this.box.getTcpPort(PORT).fetch("http://container/status")).json()) as Status;
    const started = (await this.ctx.storage.get<number>("container_started")) ?? Date.now();
    if (s.id !== row.id) throw new Error("Renderer lost the job");
    if (s.state === "rendering") {
      if (Date.now() - started > MAX_RENDER_MS) return this.finish(row.id, "failed", { error: "Render took longer than 40 minutes" });
      await this.env.DB.prepare(`UPDATE video_renders SET progress = ?, stage = ? WHERE id = ?`).bind(s.progress, s.stage, row.id).run();
      await this.ctx.storage.put("errors", 0);
      return this.ctx.storage.setAlarm(Date.now() + POLL_MS);
    }
    if (s.state === "failed") return this.finish(row.id, "failed", { error: s.error ?? "Render failed" });
    if (s.state !== "done") throw new Error(`Unexpected renderer state ${s.state}`);

    await this.env.DB.prepare(`UPDATE video_renders SET status = 'saving', progress = 1, stage = 'saving' WHERE id = ?`).bind(row.id).run();
    const base = `projects/${row.project_id}/videos/${row.id}`;
    await this.copy(`http://container/output?id=${row.id}`, `${base}.mp4`, "video/mp4", s.bytes!);
    await this.copy(`http://container/poster?id=${row.id}`, `${base}.jpg`, "image/jpeg", s.poster_bytes!);
    await this.finish(row.id, "done", {
      video_key: `${base}.mp4`, poster_key: `${base}.jpg`, width: s.width, height: s.height, duration_s: s.duration_s, bytes: s.bytes, render_ms: s.render_ms,
    });
  }

  private async copy(url: string, key: string, type: string, bytes: number) {
    const res = await this.box.getTcpPort(PORT).fetch(url);
    if (!res.ok || !res.body) throw new Error(`Could not read the result (${res.status})`);
    const { readable, writable } = new FixedLengthStream(bytes);
    const piped = res.body.pipeTo(writable);
    await Promise.all([this.env.ASSETS.put(key, readable, { httpMetadata: { contentType: type } }), piped]);
  }

  private async finish(id: string, status: "done" | "failed" | "cancelled", fields: Record<string, unknown>) {
    const started = await this.ctx.storage.get<number>("container_started");
    const seconds = started ? (Date.now() - started) / 1000 : 0;
    const cost = +(seconds * (USD_PER_SECOND[this.env.INSTANCE] ?? USD_PER_SECOND["standard-4"])).toFixed(4);
    const all: Record<string, unknown> = { ...fields, status, container_s: Math.round(seconds), cost_usd: cost };
    const cols = Object.keys(all);
    await this.env.DB.prepare(`UPDATE video_renders SET ${cols.map((c) => `${c} = ?`).join(", ")}, finished_at = datetime('now') WHERE id = ?`)
      .bind(...cols.map((c) => (all[c] === undefined ? null : all[c])), id)
      .run();
    if (cost > 0) {
      const user = await this.env.DB.prepare(`SELECT user_id FROM video_renders WHERE id = ?`).bind(id).first<{ user_id: string }>();
      if (user)
        await this.env.DB.prepare(
          `INSERT INTO usage_daily (day, user_id, jobs, cost_usd) VALUES (date('now'), ?, 1, ?)
           ON CONFLICT(day, user_id) DO UPDATE SET jobs = jobs + 1, cost_usd = cost_usd + excluded.cost_usd`,
        ).bind(user.user_id, cost).run();
    }
    await this.ctx.storage.put("phase", "finished");
    await this.stop();
  }

  private async stop() {
    await this.ctx.storage.deleteAlarm();
    try {
      if (this.box.running) await this.box.destroy();
    } catch { /* already stopped */ }
  }
}

/** Called by collab-tool (service binding to this entrypoint). */
export class VideoApi extends WorkerEntrypoint<Env> {
  async start(id: string) {
    await this.env.RENDER_JOB.getByName(id).begin(id);
    return { queued: id };
  }
  async cancel(id: string) {
    await this.env.RENDER_JOB.getByName(id).cancel();
    return { cancelled: id };
  }
}

export default {
  async fetch() {
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
