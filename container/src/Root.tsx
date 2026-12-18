import React from "react";
import { Composition } from "remotion";
import { Montage } from "./Montage";
import { dimensions, totalFrames, type VideoSpec } from "./spec";

const EMPTY: VideoSpec = {
  format: "16:9", resolution: 720, fps: 30, background: "#000000", text_color: "#ffffff", font: "sans",
  clips: [], transition: { type: "fade", duration_s: 0.5 }, title: { text: "Empty", duration_s: 2 },
};

export const Root: React.FC = () => (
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
);
