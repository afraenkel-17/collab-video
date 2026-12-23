/**
 * Explainer blocks: drawn from project data instead of pictures. The same block moves in a video and stands still
 * on a study page (still = true shows the finished state with sources).
 */
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type Pt = [number, number];
export type Look = { paper: string; ink: string; accent: string; font: string; locale: string };
export type Figure = { label: string; value: number; decimals?: number; unit?: string; /** part of the plot area, 0 to 1, drawn as a bar */ share?: number; note?: string; source?: string; assumed?: boolean };
export type FiguresBlock = { kind: "figures"; heading: string; items: Figure[]; scale_label?: string };
export type PlanRule = { text: string; /** distance to keep, on all edges or only the given ones */ setback_m: number; edges?: number[]; source?: string; assumed?: boolean };
export type SitePlanBlock = {
  kind: "siteplan"; heading: string; plot: Pt[]; plot_text: string; plot_source?: string;
  streets?: { points: Pt[]; width: number; name?: string }[]; neighbours?: Pt[][]; trees?: { x: number; z: number; crown: number }[];
  rules: PlanRule[]; result_text: string; result_note?: string; estimated?: string;
};
export type Option = { label: string; details: string; main: Pt[][]; other: Pt[][]; footprint_m2: number; floor_m2: number; gfz: number | null; over: boolean; wide: boolean };
export type VariantsBlock = { kind: "variants"; heading: string; plot: Pt[]; items: Option[]; limit_gfz: number | null; estimated?: string };
export type Block = FiguresBlock | SitePlanBlock | VariantsBlock;

const WORDS: Record<string, { assumed: string; source: string; foot: string; floor: string; over: string; max: string }> = {
  de: { assumed: "Annahme", source: "Quelle", foot: "Grundfläche", floor: "Geschossfläche", over: "über dem Limit", max: "höchstens" }, en: { assumed: "assumed", source: "Source", foot: "Footprint", floor: "Floor area", over: "over the limit", max: "at most" },
};
const words = (l: string) => WORDS[l.slice(0, 2)] ?? WORDS.en;
const ease = Easing.bezier(0.3, 0, 0.1, 1);
const span = (p: number, a: number, b: number) => interpolate(p, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
const fmt = (n: number, d: number, locale: string) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);

/** Progress of the block, 0 to 1. The last quarter is left for looking. */
function useProgress(length: number, still: boolean) {
  const f = useCurrentFrame();
  return still ? 1 : Math.min(1, f / Math.max(1, length * 0.75));
}
function useUnits() {
  const { width, height } = useVideoConfig();
  return { u: Math.min(width, height) / 100, tall: height > width * 1.05, square: Math.abs(width / height - 1) < 0.3 };
}

function Heading({ text, look, u, p }: { text: string; look: Look; u: number; p: number }) {
  return <div style={{ fontSize: u * 5.4, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.1, color: look.ink, opacity: span(p, 0, 0.08) }}>{text}</div>;
}
function Small({ look, u, children }: { look: Look; u: number; children: React.ReactNode }) {
  return <div style={{ fontSize: u * 2.1, lineHeight: 1.35, color: look.ink, opacity: 0.66 }}>{children}</div>;
}

export function Figures({ block, look, length, still = false }: { block: FiguresBlock; look: Look; length: number; still?: boolean }) {
  const p = useProgress(length, still);
  const { u, tall } = useUnits();
  const w = words(look.locale);
  const n = block.items.length;
  const big = !tall && n > 4 ? 7 : 8.6;
  return (
    <AbsoluteFill style={{ background: look.paper, color: look.ink, fontFamily: look.font, boxSizing: "border-box", padding: `${u * 8}px ${u * 9}px`, display: "flex", flexDirection: "column" }}>
      <Heading text={block.heading} look={look} u={u} p={p} />
      <div style={{ flex: 1, display: "grid", gridTemplateRows: `repeat(${n}, minmax(0, 1fr))`, marginTop: u * 4 }}>
        {block.items.map((it, i) => {
          const a = 0.06 + (i / n) * 0.62, q = span(p, a, a + 0.3), d = it.decimals ?? 0;
          return (
            <div key={i} style={{ borderTop: `${Math.max(1, u * 0.12)}px solid ${look.ink}`, opacity: span(p, a, a + 0.06), display: "grid", gridTemplateColumns: tall ? "1fr" : "31% 1fr", alignContent: "center", alignItems: "center", columnGap: u * 4, rowGap: u * 1.5 }}>
              <div>
                <div style={{ fontSize: u * 2.7, fontWeight: 500, lineHeight: 1.2 }}>{it.label}</div>
                {it.note && <div style={{ marginTop: u * 0.5 }}><Small look={look} u={u}>{it.note}</Small></div>}
                {still && it.source && <div style={{ marginTop: u * 0.3 }}><Small look={look} u={u}>{w.source}: {it.source}</Small></div>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: `${u * (tall ? 34 : 40)}px 1fr`, alignItems: "center", columnGap: u * 3 }}>
                <div style={{ fontSize: u * big, fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {fmt(it.value * q, d, look.locale)}
                  {it.unit && <span style={{ fontSize: u * 3.4, fontWeight: 500, letterSpacing: 0, marginLeft: u * 1 }}>{it.unit}</span>}
                  {it.assumed && <span style={{ fontSize: u * 1.9, fontWeight: 500, letterSpacing: 0, marginLeft: u * 1.4, color: look.accent }}>{w.assumed}</span>}
                </div>
                {it.share != null && (
                  <div style={{ height: u * 4.2, position: "relative", boxShadow: `inset 0 0 0 ${Math.max(1, u * 0.12)}px ${look.ink}40` }}>
                    <div style={{ position: "absolute", inset: 0, width: `${Math.min(1, it.share) * q * 100}%`, background: i === 0 ? look.ink : look.accent }} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {block.scale_label && <div style={{ textAlign: "right", opacity: span(p, 0.3, 0.4), marginTop: u * 1 }}><Small look={look} u={u}>{block.scale_label}</Small></div>}
    </AbsoluteFill>
  );
}

/* ---------- site plan ---------- */
/** Lets the surroundings fade out instead of being cut off. */
const FADE = "linear-gradient(to right, transparent, #000 7%, #000 90%, transparent), linear-gradient(to bottom, transparent, #000 9%, #000 93%, transparent)";
export const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
/** The part of the plot left after keeping a distance to each edge: the plot cut by one line per edge (convex plots exact, others close). */
export function inset(plot: Pt[], d: number[]): Pt[] {
  const sign = plot.reduce((s, a, i) => { const b = plot[(i + 1) % plot.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  let out = plot.slice();
  plot.forEach((a, i) => {
    const b = plot[(i + 1) % plot.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / L) * sign, nz = ((b[0] - a[0]) / L) * sign;
    const side = (q: Pt) => (q[0] - a[0]) * nx + (q[1] - a[1]) * nz - d[i];
    const next: Pt[] = [];
    out.forEach((q, k) => {
      const r = out[(k + 1) % out.length], s1 = side(q), s2 = side(r);
      if (s1 >= -1e-9) next.push(q);
      if (s1 * s2 < -1e-12) { const t = s1 / (s1 - s2); next.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); }
    });
    out = next;
  });
  return out;
}
const path = (p: Pt[], close = true) => p.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(3)} ${q[1].toFixed(3)}`).join("") + (close ? "Z" : "");

export function SitePlan({ block, look, length, still = false }: { block: SitePlanBlock; look: Look; length: number; still?: boolean }) {
  const p = useProgress(length, still);
  const { u, tall } = useUnits();
  const { width, height } = useVideoConfig();
  const w = words(look.locale);
  const { plot, rules } = block;
  // The rules share the middle of the block; each one pushes the building area further in.
  const from = 0.34, to = 0.72, step = (to - from) / Math.max(1, rules.length);
  const at = rules.map((_, i) => from + i * step);
  const dist = plot.map((_, e) => rules.reduce((d, r, i) => (r.edges && !r.edges.includes(e) ? d : d + (Math.max(d, r.setback_m) - d) * span(p, at[i], at[i] + step * 0.8)), 0));
  const field = inset(plot, dist);
  const final = area(inset(plot, plot.map((_, e) => Math.max(0, ...rules.filter((r) => !r.edges || r.edges.includes(e)).map((r) => r.setback_m)))));
  const fill = span(p, 0.76, 0.95);
  const xs = plot.map((q) => q[0]), zs = plot.map((q) => q[1]);
  const c: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  // Drawing area in pixels, and metres to pixels so that plot and dimensions fit.
  const box = tall ? { w: width, h: height * 0.52 } : { w: width * 0.61, h: height - u * (still ? 24 : 19) };
  const zoom = interpolate(p, [0, 0.3], [0.86, 1], { extrapolateRight: "clamp", easing: ease });
  const k = Math.min((box.w * 0.8) / (Math.max(...xs) - Math.min(...xs)), (box.h * 0.62) / (Math.max(...zs) - Math.min(...zs))) * zoom;
  const px = (n: number) => (n * u) / k; // u based sizes in metres
  const context = span(p, 0, 0.1), outline = span(p, 0.06, 0.26), dims = span(p, 0.24, 0.34);
  const orient = plot.reduce((s, a, i) => { const b = plot[(i + 1) % plot.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  const rows: { text: string; source?: string; assumed?: boolean; a: number; mark: "plot" | "rule" | "field" }[] = [
    { text: block.plot_text, source: block.plot_source, a: 0.14, mark: "plot" },
    ...rules.map((r, i) => ({ text: r.text, source: r.source, assumed: r.assumed, a: at[i], mark: "rule" as const })),
    { text: block.result_text.replace("{area}", fmt(Math.round(final / 5) * 5, 0, look.locale)), source: block.result_note, a: 0.78, mark: "field" },
  ];
  const place = `translate(${box.w * (tall ? 0.5 : 0.52)} ${box.h * 0.47}) scale(${k}) translate(${-c[0]} ${-c[1]})`;
  const spot: React.CSSProperties = { position: "absolute", left: 0, top: tall ? height * 0.13 : u * 17 };
  return (
    <AbsoluteFill style={{ background: look.paper, fontFamily: look.font, color: look.ink }}>
      <svg width={box.w} height={box.h} style={{ ...spot, WebkitMaskImage: FADE, maskImage: FADE, WebkitMaskComposite: "source-in", maskComposite: "intersect" }}>
        <g transform={place}>
          <g opacity={context}>
            {(block.neighbours ?? []).map((n, i) => <path key={i} d={path(n)} fill={look.ink} opacity={0.1} />)}
            {(block.streets ?? []).map((s, i) => {
              // The name sits on the street, where it is furthest from the plot's dimensions but still well inside the picture.
              const mids = plot.map((a, j): Pt => { const b = plot[(j + 1) % plot.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; });
              const hw = box.w * 0.4 / k, hh = box.h * 0.36 / k;
              let q = { d: -1, m: c, r: 0 };
              s.points.forEach((a, j) => { const b = s.points[j + 1]; if (!b) return; for (let t = 0; t <= 1; t += 0.05) { const m: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (Math.abs(m[0] - c[0]) > hw || Math.abs(m[1] - c[1]) > hh) continue; const d = Math.min(...mids.map((e) => Math.hypot(e[0] - m[0], e[1] - m[1]))); if (d > q.d) q = { d, m, r: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI }; } });
              const r = q.r > 90 ? q.r - 180 : q.r > 45 ? q.r - 180 : q.r < -90 ? q.r + 180 : q.r;
              return <g key={i}><path d={path(s.points, false)} fill="none" stroke={look.ink} strokeOpacity={0.16} strokeWidth={s.width} strokeLinejoin="round" />
                {s.name && q.d >= 0 && <text transform={`translate(${q.m[0]} ${q.m[1]}) rotate(${r})`} textAnchor="middle" dominantBaseline="central" fontSize={px(2.1)} fill={look.ink} fontWeight={500}>{s.name}</text>}</g>;
            })}
          </g>
        </g>
      </svg>
      <svg width={box.w} height={box.h} style={spot}>
        <defs>
          <pattern id="h" width={px(1.5)} height={px(1.5)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2={px(1.5)} stroke={look.accent} strokeWidth={px(0.36)} /></pattern>
          <clipPath id="r"><rect x={Math.min(...xs) - 1} y={Math.min(...zs) - 1} width={(Math.max(...xs) - Math.min(...xs) + 2) * fill} height={Math.max(...zs) - Math.min(...zs) + 2} /></clipPath>
        </defs>
        <g transform={place}>
          {(block.trees ?? []).map((t, i) => <circle key={i} cx={t.x} cy={t.z} r={t.crown * context} fill="none" stroke={look.ink} strokeOpacity={0.35} strokeWidth={px(0.16)} strokeDasharray={`${px(0.5)} ${px(0.5)}`} />)}
          <g clipPath="url(#r)"><path d={path(field)} fill="url(#h)" /></g>
          {p > from && <path d={path(field)} fill="none" stroke={look.accent} strokeWidth={px(0.42)} strokeDasharray={fill > 0.98 ? undefined : `${px(1.3)} ${px(0.8)}`} strokeLinejoin="round" />}
          <path d={path(plot)} fill="none" stroke={look.ink} strokeWidth={px(0.6)} strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - outline} />
          <g opacity={dims} fontSize={px(2)} fill={look.ink}>
            {plot.map((a, i) => {
              const b = plot[(i + 1) % plot.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L * k < u * 9) return null;
              const nx = ((b[1] - a[1]) / L) * orient, nz = (-(b[0] - a[0]) / L) * orient; let r = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; if (r > 90) r -= 180; if (r <= -90) r += 180;
              return <text key={i} transform={`translate(${(a[0] + b[0]) / 2 + nx * px(-2 + 4)} ${(a[1] + b[1]) / 2 + nz * px(2)}) rotate(${r})`} textAnchor="middle" dominantBaseline="central" stroke={look.paper} strokeWidth={px(0.7)} paintOrder="stroke" strokeLinejoin="round">{fmt(L, 1, look.locale)} m</text>;
            })}
          </g>
        </g>
        <g transform={`translate(${box.w - u * 12} ${box.h - u * 7})`} opacity={context} stroke={look.ink} strokeWidth={u * 0.22} fill="none">
          <path d={`M0 0V${-u * 6}M${-u * 1.3} ${-u * 4.4}L0 ${-u * 6.2}L${u * 1.3} ${-u * 4.4}`} /><text y={-u * 7.4} textAnchor="middle" fontSize={u * 2.2} fontWeight={600} fill={look.ink} stroke="none">N</text>
          <g transform={`translate(${-u * 5 - 10 * k} 0)`}><path d={`M0 ${-u}V0H${10 * k}V${-u}`} /><text x={5 * k} y={-u * 1.5} textAnchor="middle" fontSize={u * 1.8} fill={look.ink} stroke="none">10 m</text></g>
        </g>
      </svg>
      <div style={{ position: "absolute", left: u * 9, top: u * 8, width: tall ? width - u * 18 : width * 0.55 }}><Heading text={block.heading} look={look} u={u} p={p} /></div>
      <div style={{ position: "absolute", ...(tall ? { left: u * 9, right: u * 9, bottom: u * 9 } : { left: width * 0.65, right: u * 9, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }) }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: `${u * 5}px 1fr`, padding: `${u * 2}px 0`, borderTop: `${Math.max(1, u * 0.12)}px solid ${look.ink}`, opacity: span(p, r.a, r.a + 0.06) }}>
            <svg width={u * 3.2} height={u * 3.2} style={{ marginTop: u * 0.2 }}>
              {r.mark === "plot" && <rect x={u * 0.3} y={u * 0.3} width={u * 2.4} height={u * 2.4} fill="none" stroke={look.ink} strokeWidth={u * 0.5} />}
              {r.mark === "rule" && <rect x={u * 0.3} y={u * 0.3} width={u * 2.4} height={u * 2.4} fill="none" stroke={look.accent} strokeWidth={u * 0.4} strokeDasharray={`${u * 0.8} ${u * 0.5}`} />}
              {r.mark === "field" && <><rect x={u * 0.3} y={u * 0.3} width={u * 2.4} height={u * 2.4} fill="none" stroke={look.accent} strokeWidth={u * 0.4} />{[0.9, 1.7, 2.5].map((o) => <path key={o} d={`M${u * 0.3} ${u * (o + 0.2)}L${u * (o + 0.2)} ${u * 0.3}`} stroke={look.accent} strokeWidth={u * 0.3} />)}</>}
            </svg>
            <div>
              <div style={{ fontSize: u * 2.6, fontWeight: r.mark === "field" ? 600 : 500, lineHeight: 1.25 }}>{r.text}{r.assumed && <span style={{ color: look.accent, fontSize: u * 1.9, marginLeft: u }}>{w.assumed}</span>}</div>
              {still && r.source && <div style={{ marginTop: u * 0.5 }}><Small look={look} u={u}>{r.mark === "field" || r.assumed ? r.source : `${w.source}: ${r.source}`}</Small></div>}
            </div>
          </div>
        ))}
        {still && block.estimated && <div style={{ marginTop: u * 1.5 }}><Small look={look} u={u}>{block.estimated}</Small></div>}
      </div>
    </AbsoluteFill>
  );
}

/* ---------- building options ---------- */
export function Variants({ block, look, length, still = false }: { block: VariantsBlock; look: Look; length: number; still?: boolean }) {
  const p = useProgress(length, still);
  const { u, tall } = useUnits();
  const { width, height } = useVideoConfig();
  const w = words(look.locale), n = block.items.length;
  const xs = block.plot.map((q) => q[0]), zs = block.plot.map((q) => q[1]);
  const pw = Math.max(...xs) - Math.min(...xs), ph = Math.max(...zs) - Math.min(...zs);
  const gap = u * 5;
  const cw = tall ? (width - u * 18) * 0.52 : (width - u * 18 - gap * (n - 1)) / n;
  const ch = tall ? (height - u * 30) / n - u * 5 : Math.min(cw * 0.8, height * 0.42);
  const k = Math.min((cw - u) / pw, (ch - u) / ph), px = (v: number) => (v * u) / k;
  return (
    <AbsoluteFill style={{ background: look.paper, color: look.ink, fontFamily: look.font, boxSizing: "border-box", padding: `${u * 8}px ${u * 9}px`, display: "flex", flexDirection: "column" }}>
      <Heading text={block.heading} look={look} u={u} p={p} />
      <div style={{ flex: 1, display: "grid", ...(tall ? { gridTemplateRows: `repeat(${n}, 1fr)` } : { gridTemplateColumns: `repeat(${n}, 1fr)`, columnGap: gap }), marginTop: u * 4, alignItems: "center" }}>
        {block.items.map((it, i) => {
          const a = 0.06 + (i / n) * 0.66, line = span(p, a, a + 0.14), grow = span(p, a + 0.1, a + 0.24), num = span(p, a + 0.14, a + 0.28);
          const bad = (it.over || it.wide) && num > 0.98;
          const all = it.main.flat(), c: Pt = all.length ? [all.reduce((s, q) => s + q[0], 0) / all.length, all.reduce((s, q) => s + q[1], 0) / all.length] : [0, 0];
          const row = (name: string, value: string, mark?: string) => (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: u, borderTop: `${Math.max(1, u * 0.1)}px solid ${look.ink}30`, padding: `${u * 0.9}px 0`, fontSize: u * 2.3 }}>
              <span style={{ opacity: 0.7 }}>{name}</span><span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", textAlign: "right", color: mark ? look.accent : look.ink }}>{value}{mark && <span style={{ fontWeight: 500, fontSize: u * 1.8, marginLeft: u * 0.8 }}>{mark}</span>}</span>
            </div>
          );
          return (
            <div key={i} style={{ display: "grid", ...(tall ? { gridTemplateColumns: `${cw}px 1fr`, columnGap: u * 5, alignItems: "center" } : { rowGap: u * 3 }), opacity: span(p, a, a + 0.05) }}>
              <svg width={cw} height={ch}>
                <g transform={`translate(${cw / 2} ${ch / 2}) scale(${k}) translate(${-(Math.min(...xs) + pw / 2)} ${-(Math.min(...zs) + ph / 2)})`}>
                  <path d={path(block.plot)} fill="none" stroke={look.ink} strokeWidth={px(0.4)} strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - line} />
                  {it.other.map((f, j) => <path key={j} d={path(f)} fill="none" stroke={look.ink} strokeWidth={px(0.25)} strokeDasharray={`${px(0.8)} ${px(0.5)}`} opacity={grow} />)}
                  <g transform={`translate(${c[0]} ${c[1]}) scale(${Math.max(0.001, grow)}) translate(${-c[0]} ${-c[1]})`}>{it.main.map((f, j) => <path key={j} d={path(f)} fill={bad ? "none" : look.ink} stroke={bad ? look.accent : look.ink} strokeWidth={px(0.5)} />)}</g>
                </g>
              </svg>
              <div>
                <div style={{ fontSize: u * 3.1, fontWeight: 600, letterSpacing: "-0.01em", lineHeight: 1.2 }}>{it.label}</div>
                <div style={{ fontSize: u * 2.1, opacity: 0.66, margin: `${u * 0.4}px 0 ${u * 1.4}px` }}>{it.details}</div>
                {row(w.foot, `${fmt(it.footprint_m2 * num, 0, look.locale)} m²`, it.wide && num > 0.98 ? w.over : undefined)}
                {row(w.floor, `${fmt(it.floor_m2 * num, 0, look.locale)} m²`)}
                {it.gfz != null && row("GFZ", fmt(it.gfz * num, 2, look.locale), it.over && num > 0.98 ? `${w.max} ${fmt(block.limit_gfz ?? 0, 2, look.locale)}` : undefined)}
              </div>
            </div>
          );
        })}
      </div>
      {still && block.estimated && <Small look={look} u={u}>{block.estimated}</Small>}
    </AbsoluteFill>
  );
}

export function BlockView(x: { block: Block; look: Look; length: number; still?: boolean }) {
  if (x.block.kind === "figures") return <Figures {...x} block={x.block} />;
  if (x.block.kind === "variants") return <Variants {...x} block={x.block} />;
  return <SitePlan {...x} block={x.block} />;
}

/** One page of the study: A4 landscape, the finished block with sources and a footer. */
export type StudyPageProps = { block: Block; look: Look; footer: string; page: number };
export const StudyPage: React.FC<StudyPageProps> = ({ block, look, footer, page }) => (
  <AbsoluteFill style={{ background: look.paper }}>
    <div style={{ position: "absolute", inset: 0 }}><BlockView block={block} look={look} length={1} still /></div>
    <div style={{ position: "absolute", left: "6.4%", right: "6.4%", bottom: "2.6%", display: "flex", justifyContent: "space-between", fontFamily: look.font, fontSize: 11, color: look.ink, opacity: 0.66 }}><span>{footer}</span><span>{page}</span></div>
  </AbsoluteFill>
);
