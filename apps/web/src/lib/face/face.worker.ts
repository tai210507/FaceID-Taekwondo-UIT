/// <reference lib="webworker" />

import { createFaceEngine, type FaceEngine } from "./engine";
import type {
  FaceWorkerRequest,
  FaceWorkerResponse,
  FaceWorkerResult,
} from "./face-worker-messages";
import type { Frame } from "./types";

declare const self: DedicatedWorkerGlobalScope;

let engine: FaceEngine | undefined;
let frame: Frame | undefined;

async function fetchModel(file: string) {
  const response = await fetch(`${import.meta.env.BASE_URL}models/${file}`);
  if (!response.ok) {
    console.error(`Failed to load model ${file} (HTTP ${response.status})`);
    throw new Error("camera.model_load_failed");
  }

  return new Uint8Array(await response.arrayBuffer());
}

async function handle(request: FaceWorkerRequest): Promise<FaceWorkerResult> {
  if (request.kind === "load") {
    const [yunet, sface] = await Promise.all([
      fetchModel("face_detection_yunet_2023mar.onnx"),
      fetchModel("face_recognition_sface_2021dec.onnx"),
    ]);
    engine = await createFaceEngine({ yunet, sface });
    return { kind: "ready" };
  }

  if (!engine) throw new Error("Face worker has not loaded its models");
  if (request.kind === "detect") {
    frame = request.frame;
    return { kind: "detected", faces: await engine.detect(frame) };
  }

  if (!frame) throw new Error("Face worker has no frame to embed");
  return { kind: "embedded", embedding: await engine.embed(frame, request.face) };
}

self.addEventListener("message", async ({ data }: MessageEvent<FaceWorkerRequest>) => {
  try {
    const result = await handle(data);
    self.postMessage(result, result.kind === "embedded" ? [result.embedding.buffer] : []);
  } catch (error) {
    self.postMessage({
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    } satisfies FaceWorkerResponse);
  }
});
