import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { createFaceWorker } from "./face-worker";
import type { FaceWorkerRequest, FaceWorkerResponse } from "./face-worker-messages";
import type { Face } from "./types";

class WorkerStub {
  static instances: WorkerStub[] = [];
  onmessage: ((event: { data: FaceWorkerResponse }) => void) | null = null;
  terminate = vi.fn();
  postMessage = vi.fn((message: FaceWorkerRequest, transfer: Transferable[]) =>
    structuredClone(message, { transfer })
  );

  constructor() {
    WorkerStub.instances.push(this);
  }

  respond(data: FaceWorkerResponse) {
    this.onmessage?.({ data });
  }
}

beforeEach(() => {
  WorkerStub.instances = [];
  vi.stubGlobal("Worker", WorkerStub);
});

afterEach(() => vi.unstubAllGlobals());

test("stopping rejects an in-flight frame and ignores its late reply", async () => {
  const worker = createFaceWorker();
  const transport = WorkerStub.instances[0]!;
  const ready = worker.load();
  transport.respond({ kind: "ready" });
  await ready;

  const data = new Uint8ClampedArray([10, 20, 30, 255]);
  const pending = worker.detect({ data, width: 1, height: 1 });
  expect(data.byteLength).toBe(0);
  expect(transport.postMessage.mock.results[1]?.value).toEqual({
    kind: "detect",
    frame: { data: new Uint8ClampedArray([10, 20, 30, 255]), width: 1, height: 1 },
  });

  worker.stop();
  transport.respond({ kind: "detected", faces: [] });

  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(transport.terminate).toHaveBeenCalledOnce();
});

test("an independent worker loads and processes a frame after Stop", async () => {
  const first = createFaceWorker();
  const pending = first.load();
  first.stop();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });

  const worker = createFaceWorker();
  const transport = WorkerStub.instances[1]!;
  const ready = worker.load();
  transport.respond({ kind: "ready" });
  await ready;

  const face: Face = {
    box: { x: 0, y: 0, width: 1, height: 1 },
    landmarks: [
      [0, 0],
      [1, 0],
      [0.5, 0.5],
      [0, 1],
      [1, 1],
    ],
    score: 0.95,
  };
  const detecting = worker.detect({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
  transport.respond({ kind: "detected", faces: [face] });
  await expect(detecting).resolves.toEqual([face]);

  const embedding = new Float32Array(128);
  const embeddingRequest = worker.embed(face);
  transport.respond({ kind: "embedded", embedding });
  await expect(embeddingRequest).resolves.toEqual(embedding);
  worker.stop();
});

test("a model load failure rejects the request and closes the worker", async () => {
  const worker = createFaceWorker();
  const transport = WorkerStub.instances[0]!;
  const pending = worker.load();
  transport.respond({ kind: "error", message: "camera.model_load_failed" });

  await expect(pending).rejects.toThrow("camera.model_load_failed");
  await expect(worker.load()).rejects.toThrow("camera.model_load_failed");
  expect(transport.terminate).toHaveBeenCalledOnce();
});
