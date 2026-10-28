"""Download official OpenCV Zoo inference models once (HTTPS, bounds checked)."""
import os
from pathlib import Path
import requests

MODELS=[
 ('face_detection_yunet','face_detection_yunet_2023mar.onnx',100_000),
 ('face_recognition_sface','face_recognition_sface_2021dec.onnx',1_000_000)
]

def ensure_models(root=None):
    model_dir=Path(root or Path(__file__).resolve().parent/'models')
    model_dir.mkdir(parents=True,exist_ok=True)
    for folder,name,minimum in MODELS:
        dest=model_dir/name
        if dest.exists() and dest.stat().st_size>minimum:continue
        url=f'https://github.com/opencv/opencv_zoo/raw/refs/heads/main/models/{folder}/{name}'
        tmp=dest.with_suffix('.onnx.partial')
        try:
            with requests.get(url,stream=True,timeout=90) as resp:
                resp.raise_for_status()
                count=0
                with tmp.open('wb') as handle:
                    for chunk in resp.iter_content(128*1024):
                        count+=len(chunk)
                        if count>65_000_000:raise RuntimeError('AI model download exceeded 65 MB')
                        handle.write(chunk)
            if count<minimum:raise RuntimeError('AI model download is incomplete: '+name)
            os.replace(tmp,dest)
        finally:tmp.unlink(missing_ok=True)
    return True

if __name__=='__main__':
    ensure_models()
    print('AI MODELS READY')
