import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif";
import { BlockView } from "./blocks";
import { assetUrl, frames, sections, totalFrames, type Card, type Clip, type Motion, type VideoSpec } from "./spec";

const FONTS = { sans: "'Geist Variable', sans-serif", serif: "'Instrument Serif', serif" };

function motionStyle(motion: Motion | undefined, p: number): React.CSSProperties {
  // p runs 0..1 across the clip
  const z = (a: number, b: number) => a + (b - a) * p;
  switch (motion) {
    case "zoom_in": return { transform: `scale(${z(1, 1.12)})` };
    case "zoom_out": return { transform: `scale(${z(1.12, 1)})` };
    case "pan_left": return { transform: `scale(1.12) translateX(${z(4, -4)}%)` };
    case "pan_right": return { transform: `scale(1.12) translateX(${z(-4, 4)}%)` };
    case "pan_up": return { transform: `scale(1.12) translateY(${z(4, -4)}%)` };
    case "pan_down": return { transform: `scale(1.12) translateY(${z(-4, 4)}%)` };
    default: return {};
  }
}

function CaptionView({ spec, text, position = "bottom", style = "plain" }: { spec: VideoSpec } & NonNullable<Clip["caption"]>) {
  const { width, height } = useVideoConfig();
  const size = Math.round(Math.min(width, height) * 0.045);
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const justify = position === "top" ? "flex-start" : position === "center" ? "center" : "flex-end";
  return (
    <AbsoluteFill style={{ justifyContent: justify, alignItems: "center", padding: size * 1.6 }}>
      <div
        style={{
          opacity,
          fontFamily: FONTS[spec.font],
          fontSize: size,
          lineHeight: 1.25,
          color: spec.text_color,
          textAlign: "center",
          maxWidth: "85%",
          padding: style === "bar" ? `${size * 0.35}px ${size * 0.7}px` : 0,
          background: style === "bar" ? "rgba(0,0,0,0.55)" : "transparent",
          textShadow: style === "plain" ? "0 2px 12px rgba(0,0,0,0.55)" : "none",
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
}

function ClipView({ spec, clip, length }: { spec: VideoSpec; clip: Clip; length: number }) {
  const frame = useCurrentFrame();
  const p = Math.min(1, frame / Math.max(1, length - 1));
  const fit = clip.fit ?? "cover";
  const media: React.CSSProperties = { width: "100%", height: "100%", objectFit: fit, ...motionStyle(clip.motion, p) };
  if (clip.kind === "block" && clip.block) {
    const look = { paper: spec.background, ink: spec.text_color, accent: spec.accent ?? spec.text_color, font: FONTS[spec.font], locale: spec.locale ?? "de-DE" };
    return <BlockView block={clip.block} look={look} length={length} />;
  }
  const src = assetUrl(spec, clip.src);
  return (
    <AbsoluteFill style={{ backgroundColor: spec.background, overflow: "hidden" }}>
      {clip.kind === "video" ? (
        <OffthreadVideo src={src} muted style={media} trimBefore={clip.trim_start_s ? frames(clip.trim_start_s, spec.fps) : undefined} />
      ) : (
        <Img src={src} style={media} />
      )}
      {clip.caption && <CaptionView spec={spec} {...clip.caption} />}
    </AbsoluteFill>
  );
}

function CardView({ spec, card }: { spec: VideoSpec; card: Card }) {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const base = Math.min(width, height);
  const rise = interpolate(frame, [0, 18], [base * 0.02, 0], { extrapolateRight: "clamp" });
  const opacity = interpolate(frame, [0, 14], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: spec.background, justifyContent: "center", alignItems: "center", padding: base * 0.08 }}>
      <div style={{ opacity, transform: `translateY(${rise}px)`, textAlign: "center", color: spec.text_color, fontFamily: FONTS[spec.font] }}>
        <div style={{ fontSize: base * (spec.font === "serif" ? 0.1 : 0.085), lineHeight: 1.05, fontWeight: spec.font === "sans" ? 600 : 400 }}>{card.text}</div>
        {card.subtitle && <div style={{ fontSize: base * 0.038, marginTop: base * 0.03, opacity: 0.75 }}>{card.subtitle}</div>}
      </div>
    </AbsoluteFill>
  );
}

function Logo({ spec }: { spec: VideoSpec }) {
  const { width, height } = useVideoConfig();
  if (!spec.logo) return null;
  const m = Math.min(width, height) * 0.04;
  const [v, h] = spec.logo.position.split("_");
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <Img
        src={assetUrl(spec, spec.logo.src)}
        style={{ position: "absolute", [v]: m, [h]: m, width: Math.min(width, height) * spec.logo.size, height: "auto" }}
      />
    </AbsoluteFill>
  );
}

function presentation(type: VideoSpec["transition"]["type"]) {
  if (type === "slide") return slide({ direction: "from-right" });
  if (type === "wipe") return wipe({ direction: "from-left" });
  return fade();
}

export const Montage: React.FC<VideoSpec> = (spec) => {
  const list = sections(spec);
  const tr = spec.transition.type === "none" ? 0 : frames(spec.transition.duration_s, spec.fps);
  const total = totalFrames(spec);
  const children: React.ReactNode[] = [];
  list.forEach((s, i) => {
    const len = frames(s.type === "card" ? s.card.duration_s : s.clip.duration_s, spec.fps);
    if (i > 0 && tr > 0)
      children.push(<TransitionSeries.Transition key={`t${i}`} presentation={presentation(spec.transition.type) as any} timing={linearTiming({ durationInFrames: tr })} />);
    children.push(
      <TransitionSeries.Sequence key={`s${i}`} durationInFrames={len}>
        {s.type === "card" ? <CardView spec={spec} card={s.card} /> : <ClipView spec={spec} clip={s.clip} length={len} />}
      </TransitionSeries.Sequence>,
    );
  });
  return (
    <AbsoluteFill style={{ backgroundColor: spec.background }}>
      <TransitionSeries>{children}</TransitionSeries>
      <Logo spec={spec} />
      {spec.audio && (
        <Audio
          src={assetUrl(spec, spec.audio.src)}
          volume={(f) => spec.audio!.volume * (spec.voiceover ? spec.voiceover.duck_music : 1) * interpolate(f, [total - frames(spec.audio!.fade_out_s || 0.01, spec.fps), total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
        />
      )}
      {spec.voiceover && (
        <Sequence from={Math.round((spec.voiceover.start_s || 0) * spec.fps)} layout="none">
          <Audio src={assetUrl(spec, spec.voiceover.src)} volume={spec.voiceover.volume} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};
