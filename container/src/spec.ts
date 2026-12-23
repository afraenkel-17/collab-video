/**
 * Video spec "collab-video" v1. The backend validates it (zod) before a render is queued;
 * here it is only typed. Media fields are storage keys (projects/...), resolved to URLs by the server.
 */
export type Motion = "none" | "zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "pan_up" | "pan_down";
export type Caption = { text: string; position?: "bottom" | "top" | "center"; style?: "plain" | "bar" };
import type { Block } from "./blocks";
export type Clip = {
  /** Storage key; blocks have none. */
  src?: string;
  kind: "image" | "video" | "block";
  /** kind block: an explainer block drawn from project data. */
  block?: Block;
  duration_s: number;
  motion?: Motion;
  fit?: "cover" | "contain";
  trim_start_s?: number;
  caption?: Caption;
};
export type Card = { text: string; subtitle?: string; duration_s: number };
export type VideoSpec = {
  format: "16:9" | "9:16" | "1:1" | "4:5";
  resolution: 720 | 1080;
  fps: 24 | 25 | 30;
  background: string;
  /** Colours and language of the explainer blocks. */
  look?: { paper: string; ink: string; accent: string };
  locale?: string;
  text_color: string;
  font: "sans" | "serif";
  clips: Clip[];
  transition: { type: "none" | "fade" | "slide" | "wipe"; duration_s: number };
  title?: Card;
  end?: Card;
  logo?: { src: string; position: "top_left" | "top_right" | "bottom_left" | "bottom_right"; size: number };
  audio?: { src: string; volume: number; fade_out_s: number };
  /** Spoken track; music is turned down to duck_music while it exists. */
  voiceover?: { src: string; volume: number; start_s: number; duck_music: number };
  /** Filled in by the render server: base URL for storage keys. */
  asset_base?: string;
};

const SHORT: Record<VideoSpec["format"], [number, number]> = { "16:9": [16, 9], "9:16": [9, 16], "1:1": [1, 1], "4:5": [4, 5] };

/** Pixel size: the short side equals the resolution, both sides even. */
export function dimensions(spec: Pick<VideoSpec, "format" | "resolution">) {
  const [a, b] = SHORT[spec.format];
  const short = spec.resolution;
  const even = (n: number) => Math.round(n / 2) * 2;
  return a >= b ? { width: even((short * a) / b), height: short } : { width: short, height: even((short * b) / a) };
}

/** Sections in play order: optional title card, clips, optional end card. */
export function sections(spec: VideoSpec) {
  const out: ({ type: "card"; card: Card } | { type: "clip"; clip: Clip })[] = [];
  if (spec.title) out.push({ type: "card", card: spec.title });
  spec.clips.forEach((clip) => out.push({ type: "clip", clip }));
  if (spec.end) out.push({ type: "card", card: spec.end });
  return out;
}

export function frames(s: number, fps: number) {
  return Math.max(1, Math.round(s * fps));
}

/** Total length in frames: sections minus transition overlaps. */
export function totalFrames(spec: VideoSpec) {
  const list = sections(spec);
  const sum = list.reduce((n, x) => n + frames(x.type === "card" ? x.card.duration_s : x.clip.duration_s, spec.fps), 0);
  const t = spec.transition.type === "none" ? 0 : frames(spec.transition.duration_s, spec.fps);
  return Math.max(1, sum - t * Math.max(0, list.length - 1));
}

export function assetUrl(spec: VideoSpec, key = "") {
  if (/^https?:\/\//.test(key)) return key;
  const base = spec.asset_base ?? "";
  // A base with {key} is a URL template (the app preview uses /api/file?key={key}).
  if (base.includes("{key}")) return base.replace("{key}", encodeURIComponent(key));
  return `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
}
