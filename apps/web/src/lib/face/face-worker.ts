import type {
  FaceWorkerRequest,
  FaceWorkerResponse,
  FaceWorkerResult,
} from "./face-worker-messages";
import type { Face, Frame } from "./types";

/** Owns one worker and settles its outstanding request when it stops or fails. */
export function createFaceWorker() {
  const worker = new Worker(new URL("./face.worker.ts", import.meta.url), { type: "module" });
  let pending: {
    resolve: (result: FaceWorkerResult) => void;
    reject: (error: Error) => void;
  } | null = null;
  let closed: Error | null = null;

  const close = (error: Error) => {
    if (closed) return;

    closed = error;
    worker.terminate();
    pending?.reject(error);
    pending = null;
  };

  worker.onmessage = ({ data }: MessageEvent<FaceWorkerResponse>) => {
    if (data.kind === "error") return close(new Error(data.message));

    const waiting = pending;
    pending = null;
    waiting?.resolve(data);
  };
  worker.onerror = (event) => {
    event.preventDefault();
    close(new Error(event.message || "Face worker failed"));
  };
  worker.onmessageerror = () => close(new Error("Could not read the face worker response"));

  function request(message: FaceWorkerRequest, transfer: Transferable[] = []) {
    if (closed) return Promise.reject(closed);
    if (pending) return Promise.reject(new Error("Face worker is busy"));

    return new Promise<FaceWorkerResult>((resolve, reject) => {
      pending = { resolve, reject };

      try {
        worker.postMessage(message, transfer);
      } catch (error) {
        pending = null;
        reject(error);
      }
    });
  }

  return {
    async load() {
      const result = await request({ kind: "load" });
      if (result.kind !== "ready") throw new Error("Expected face worker to be ready");
    },
    async detect(frame: Frame) {
      const result = await request({ kind: "detect", frame }, [frame.data.buffer]);
      if (result.kind !== "detected") throw new Error("Expected face detections");
      return result.faces;
    },
    async embed(face: Face) {
      const result = await request({ kind: "embed", face });
      if (result.kind !== "embedded") throw new Error("Expected a face embedding");
      return result.embedding;
    },
    stop() {
      close(new DOMException("Face worker stopped", "AbortError"));
    },
  };
}

export type FaceWorker = ReturnType<typeof createFaceWorker>;
