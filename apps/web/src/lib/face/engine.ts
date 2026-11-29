// The plain WASM build: the default entry also bundles the WebGPU/WebNN runtime, doubling the .wasm to 29 MB.
import * as ort from "onnxruntime-web/wasm";

import { ALIGNED_SIZE, alignCrop, sfaceInput } from "./align";
import type { Embedding, Face, Frame } from "./types";
import { YUNET_INPUT, decodeYunet, yunetInput, type YunetOutputs } from "./yunet";

// Both OpenCV Zoo exports list weights as graph inputs; ORT warns once per tensor, which floods the console.
ort.env.logLevel = "error";

export interface FaceEngine {
  detect(frame: Frame): Promise<Face[]>;
  embed(frame: Frame, face: Face): Promise<Embedding>;
}

/** Creates two ONNX sessions for serial inference with a reusable YuNet input tensor. */
export async function createFaceEngine(models: {
  yunet: Uint8Array;
  sface: Uint8Array;
}): Promise<FaceEngine> {
  const options: ort.InferenceSession.SessionOptions = {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
    logSeverityLevel: 3,
  };
  const [detector, recognizer] = await Promise.all([
    ort.InferenceSession.create(models.yunet, options),
    ort.InferenceSession.create(models.sface, options),
  ]);
  const sfaceIn = recognizer.inputNames[0]!;
  const sfaceOut = recognizer.outputNames[0]!;
  const detectorData = new Float32Array(3 * YUNET_INPUT * YUNET_INPUT);
  const detectorInput = new ort.Tensor("float32", detectorData, [1, 3, YUNET_INPUT, YUNET_INPUT]);
  let lastWidth = 0;
  let lastHeight = 0;

  return {
    async detect(frame) {
      if (frame.width !== lastWidth || frame.height !== lastHeight) {
        detectorData.fill(0);
        lastWidth = frame.width;
        lastHeight = frame.height;
      }

      yunetInput(frame, detectorData);
      const result = await detector.run({ input: detectorInput });
      const outputs = Object.fromEntries(
        detector.outputNames.map((name) => [name, result[name]!.data as Float32Array])
      );
      return decodeYunet(outputs as YunetOutputs);
    },
    async embed(frame, face) {
      const input = new ort.Tensor("float32", sfaceInput(alignCrop(frame, face)), [
        1,
        3,
        ALIGNED_SIZE,
        ALIGNED_SIZE,
      ]);
      const result = await recognizer.run({ [sfaceIn]: input });
      return Float32Array.from(result[sfaceOut]!.data as Float32Array);
    },
  };
}
