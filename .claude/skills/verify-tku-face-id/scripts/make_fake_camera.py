"""Turn a still photo into a looping 640x480 Y4M clip for Chrome's --use-file-for-fake-video-capture.

  uv run --no-project --with "opencv-python<5" python .claude/skills/verify-tku-face-id/scripts/make_fake_camera.py <photo> <out.y4m>

The photo is centered on a black 640x480 canvas without scaling (cropped if larger) and nudged by a pixel or
two per frame, so the detector sees a live-like stream rather than one frozen frame.
"""
import sys

import cv2
import numpy as np

W, H, FRAMES = 640, 480, 30


def main(photo, out):
    image = cv2.imread(photo)
    if image is None:
        raise SystemExit(f"cannot read {photo}")
    h, w = image.shape[:2]
    top, left = max(0, (h - H) // 2), max(0, (w - W) // 2)
    image = image[top : top + H, left : left + W]
    h, w = image.shape[:2]
    with open(out, "wb") as f:
        f.write(f"YUV4MPEG2 W{W} H{H} F15:1 Ip A1:1 C420jpeg\n".encode())
        for i in range(FRAMES):
            dx, dy = (i % 4) - 2, ((i // 4) % 3) - 1
            canvas = np.zeros((H, W, 3), np.uint8)
            y, x = (H - h) // 2 + dy, (W - w) // 2 + dx
            canvas[max(0, y) : y + h, max(0, x) : x + w] = image[max(0, -y) : H - y, max(0, -x) : W - x][: h, : w]
            f.write(b"FRAME\n" + cv2.cvtColor(canvas, cv2.COLOR_BGR2YUV_I420).tobytes())
    print(f"wrote {out}: {FRAMES} frames {W}x{H}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
