// Browser preview of a video spec with the Remotion Player. Built into collab-3d (viewer/video/), shown in the app.
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Player } from "@remotion/player";
import { Montage } from "../src/Montage";
import { dimensions, totalFrames, type VideoSpec } from "../src/spec";

function App() {
  const [spec, setSpec] = useState<VideoSpec | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== "collab:video-spec") return;
      try {
        setSpec({ ...e.data.spec, asset_base: "/api/file?key={key}" });
        setError(null);
      } catch (err) {
        setError(String(err));
      }
    };
    addEventListener("message", on);
    parent.postMessage({ type: "collab:video-preview-ready" }, location.origin);
    return () => removeEventListener("message", on);
  }, []);
  if (error) return <p className="msg">{error}</p>;
  if (!spec) return <p className="msg">Loading preview…</p>;
  const { width, height } = dimensions(spec);
  return (
    <Player
      component={Montage as any}
      inputProps={spec as any}
      durationInFrames={totalFrames(spec)}
      fps={spec.fps}
      compositionWidth={width}
      compositionHeight={height}
      controls
      autoPlay
      loop
      acknowledgeRemotionLicense
      style={{ width: "100%", height: "100%" }}
    />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
