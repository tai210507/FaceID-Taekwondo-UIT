"""Write OpenCV YuNet/SFace reference outputs for the TypeScript parity test.

Mirrors the legacy app's face_core.py exactly (same models, thresholds, alignCrop).
Usage, from the repo root:
  uv run --with "opencv-python<5" --with numpy python apps/web/src/lib/face/parity/make_reference.py <out-dir> <image>...
Writes <out-dir>/<name>.rgb (raw RGB bytes) and <out-dir>/reference.json.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

MODELS = Path(__file__).resolve().parents[3] / "public" / "models"


def variants(path):
    image = cv2.imread(str(path))
    scale = min(1.0, 640 / max(image.shape[:2]))
    if scale < 1.0:
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    yield path.stem, image
    yield path.stem + "-flip", cv2.flip(image, 1)
    yield path.stem + "-small", cv2.resize(image, None, fx=0.6, fy=0.6, interpolation=cv2.INTER_AREA)


def main(out_dir, images):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    detector = cv2.FaceDetectorYN.create(
        str(MODELS / "face_detection_yunet_2023mar.onnx"), "", (320, 320), 0.9, 0.3, 5000
    )
    recognizer = cv2.FaceRecognizerSF.create(str(MODELS / "face_recognition_sface_2021dec.onnx"), "")
    cases = []
    for path in map(Path, images):
        for name, image in variants(path):
            height, width = image.shape[:2]
            (out / f"{name}.rgb").write_bytes(cv2.cvtColor(image, cv2.COLOR_BGR2RGB).tobytes())
            detector.setInputSize((width, height))
            _, faces = detector.detect(image)
            faces = [] if faces is None else faces
            results = []
            for face in faces:
                feature = recognizer.feature(recognizer.alignCrop(image, face)).reshape(-1)
                results.append({"face": face.astype(float).tolist(), "embedding": feature.astype(float).tolist()})
            cases.append({"name": name, "width": width, "height": height, "faces": results})
            print(name, width, height, len(results), "faces")
    (out / "reference.json").write_text(json.dumps({"opencv": cv2.__version__, "cases": cases}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
