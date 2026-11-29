import type { Embedding, Face, Frame } from "./types";

export type FaceWorkerRequest =
  | { kind: "load" }
  | { kind: "detect"; frame: Frame }
  | { kind: "embed"; face: Face };

export type FaceWorkerResult =
  | { kind: "ready" }
  | { kind: "detected"; faces: Face[] }
  | { kind: "embedded"; embedding: Embedding };

export type FaceWorkerResponse = FaceWorkerResult | { kind: "error"; message: string };
