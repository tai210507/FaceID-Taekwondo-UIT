"""OpenCV YuNet/SFace webcam helpers; import only when needed."""
import os
from pathlib import Path


# Keep both ONNX models in memory while the application is open. Loading them
# afresh whenever a member starts/stops the camera is expensive on laptops.
# One camera worker is active at a time; no inference calls are concurrent.
_ENGINE_CACHE = {}

def make_engine(models_folder):
    import cv2
    models_folder = Path(models_folder)
    yunet = models_folder / "face_detection_yunet_2023mar.onnx"
    sface = models_folder / "face_recognition_sface_2021dec.onnx"
    for p in (yunet, sface):
        if not p.exists() or p.stat().st_size < 100_000:
            raise FileNotFoundError(f"Chua co model AI: {p.name}. Hay bam nut Tai model AI.")
    signature = tuple((str(p.resolve()), p.stat().st_size, p.stat().st_mtime_ns)
                      for p in (yunet, sface))
    if _ENGINE_CACHE.get('signature') == signature:
        return _ENGINE_CACHE['engine']
    det = cv2.FaceDetectorYN.create(str(yunet), "", (320, 320), 0.9, 0.3, 5000)
    rec = cv2.FaceRecognizerSF.create(str(sface), "")
    _ENGINE_CACHE.clear()
    _ENGINE_CACHE.update(signature=signature, engine=(det, rec))
    return _ENGINE_CACHE['engine']


def open_camera(index):
    import cv2
    index = int(index)
    cap = cv2.VideoCapture(index, cv2.CAP_DSHOW) if os.name == "nt" else cv2.VideoCapture(index)
    if not cap.isOpened():
        cap.release()
        cap = cv2.VideoCapture(index)
    if not cap.isOpened():
        raise RuntimeError("Khong mo duoc camera. Kiem tra camera va quyen Windows.")
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    # Supported backends may ignore this; it is only a latency hint.
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


def detect(detector, image):
    detector.setInputSize((image.shape[1], image.shape[0]))
    _code, faces = detector.detect(image)
    return [] if faces is None else list(faces)


def embedding(rec, image, face):
    import numpy as np
    return rec.feature(rec.alignCrop(image, face)).reshape(1, -1).astype(np.float32)


def index_registry(registry):
    import numpy as np
    return [(sid, p.get("name", ""),
             [np.asarray(e, dtype=np.float32).reshape(1, -1) for e in p.get("features", [])])
            for sid, p in registry.items() if p.get("features")]


def recognize(recognizer, feature, indexed, threshold=0.5, margin=0.05):
    import cv2
    scores = []
    for sid, name, samples in indexed:
        if samples:
            score = max(float(recognizer.match(feature, f, cv2.FaceRecognizerSF_FR_COSINE)) for f in samples)
            scores.append((score, sid, name))
    if not scores:
        return None
    scores.sort(reverse=True)
    score, sid, name = scores[0]
    next_score = scores[1][0] if len(scores) > 1 else -1.0
    if score < threshold or score - next_score < margin:
        return None
    return sid, name, score


class FastFaceIndex:
    """Pre-normalize registered SFace embeddings once per camera session.

    Uses the same cosine score and *per-person* second-best margin as
    ``recognize`` but matches all samples with one vectorized NumPy operation.
    """
    def __init__(self, indexed):
        import numpy as np
        self.people = []
        self.starts = []
        rows = []
        dimension = None
        for sid, name, samples in indexed:
            vectors = []
            for sample in samples:
                v = np.asarray(sample, dtype=np.float32).reshape(-1)
                if dimension is None:
                    dimension = v.size
                if v.size != dimension or not np.all(np.isfinite(v)):
                    continue
                length = float(np.linalg.norm(v))
                if length > 1e-10:
                    vectors.append(v / length)
            if vectors:
                self.starts.append(len(rows))
                rows.extend(vectors)
                self.people.append((sid, name))
        self.matrix = (np.ascontiguousarray(rows, dtype=np.float32)
                       if rows else np.empty((0, dimension or 0), dtype=np.float32))
        self.starts = np.asarray(self.starts, dtype=np.intp)

    def match(self, feature, threshold=0.5, margin=0.05):
        import numpy as np
        if not self.people:
            return None
        vector = np.asarray(feature, dtype=np.float32).reshape(-1)
        if vector.size != self.matrix.shape[1] or not np.all(np.isfinite(vector)):
            return None
        length = float(np.linalg.norm(vector))
        if length <= 1e-10:
            return None
        vector /= length
        # einsum avoids one Python/C++ call per registered sample.
        similarities = np.einsum('ij,j->i', self.matrix, vector)
        best_person = np.maximum.reduceat(similarities, self.starts)
        winner = int(np.argmax(best_person))
        best = float(best_person[winner])
        if len(best_person) > 1:
            runner_up = float(np.max(np.delete(best_person, winner)))
        else:
            runner_up = -1.0
        if best < threshold or best - runner_up < margin:
            return None
        sid, name = self.people[winner]
        return sid, name, best
