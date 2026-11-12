import { useEffect, useRef, useState } from "react";

import type { FaceEngine } from "./engine";
import type { Face, FaceOverlay, Frame } from "./types";
import { loadFaceEngine, useFaceCamera, useFrameLoop, type CameraStatus } from "./use-face-camera";

export type FrameHandler = (args: {
  frame: Frame;
  faces: Face[];
  engine: FaceEngine;
}) => Promise<FaceOverlay[]>;

/**
 * Camera + model + detection loop shared by registration and attendance. Each tick captures a mirrored frame,
 * detects faces, and lets `onFrame` decide what the faces mean and how to label them.
 */
export function useFaceSession({
  active,
  cameraId,
  fps,
  onFrame,
}: {
  active: boolean;
  cameraId: string | null;
  fps: number;
  onFrame: FrameHandler;
}) {
  const camera = useFaceCamera(cameraId, active);
  const [engine, setEngine] = useState<FaceEngine | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<FaceOverlay[]>([]);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number } | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    if (!active || engine) return;
    loadFaceEngine().then(setEngine, (error) =>
      setEngineError(error instanceof Error ? error.message : String(error))
    );
  }, [active, engine]);

  useEffect(() => {
    if (!active) setOverlays([]);
  }, [active]);

  const running = active && camera.status.state === "live" && engine !== null;
  useFrameLoop(running, fps, async () => {
    const frame = camera.captureFrame();
    if (!frame || !engine) return;
    const faces = await engine.detect(frame);
    const next = await onFrameRef.current({ frame, faces, engine });
    setFrameSize((s) =>
      s?.width === frame.width && s.height === frame.height
        ? s
        : { width: frame.width, height: frame.height }
    );
    setOverlays(next);
  });

  // The view is not live until the models are loaded too, and a model that failed to load is the error to show.
  let status: CameraStatus = camera.status;
  if (engineError) status = { state: "error", message: engineError };
  else if (active && camera.status.state === "live" && !engine) status = { state: "starting" };
  return { videoRef: camera.videoRef, status, overlays, frameSize, running };
}

export type FaceSession = ReturnType<typeof useFaceSession>;
