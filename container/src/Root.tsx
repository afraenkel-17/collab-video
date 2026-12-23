import React from "react";
import { Composition } from "remotion";
import { Montage } from "./Montage";
import { StudyPage } from "./blocks";
import { dimensions, totalFrames, type VideoSpec } from "./spec";

// Remotion merges these defaults into every render's props, so keep optional parts (title, end, logo, audio, voiceover) out.
const EMPTY: VideoSpec = {
  format: "16:9", resolution: 720, fps: 30, background: "#000000", text_color: "#ffffff", font: "sans",
  clips: [], transition: { type: "fade", duration_s: 0.5 },
};

export const Root: React.FC = () => (
  <>
  <Composition
    id="Montage"
    component={Montage as any}
    defaultProps={EMPTY as any}
    durationInFrames={60}
    fps={30}
    width={1280}
    height={720}
    calculateMetadata={({ props }) => {
      const spec = props as unknown as VideoSpec;
      return { durationInFrames: totalFrames(spec), fps: spec.fps, ...dimensions(spec) };
    }}
  />
  {/* A4 landscape at 96 dpi, rendered as PDF pages */}
  <Composition id="StudyPage" component={StudyPage as any} durationInFrames={1} fps={30} width={1123} height={794} defaultProps={{ block: { kind: "figures", heading: "", items: [] }, look: { paper: "#ffffff", ink: "#000000", accent: "#000000", font: "'Geist Variable', sans-serif", locale: "de-DE" }, footer: "", page: 1 } as any} />
  </>
);
