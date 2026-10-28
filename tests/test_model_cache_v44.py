"""Avoid costly repeated OpenCV ONNX loading when toggling the camera."""
import sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'APP_WINDOWS'))
import face_core

class ModelCacheTests(unittest.TestCase):
    def test_models_loaded_once_and_reload_after_file_update(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            yunet=root/'face_detection_yunet_2023mar.onnx'
            sface=root/'face_recognition_sface_2021dec.onnx'
            yunet.write_bytes(b'A'*100001);sface.write_bytes(b'B'*100001)
            face_core._ENGINE_CACHE.clear()
            with patch('cv2.FaceDetectorYN.create',return_value=object()) as d_create,patch('cv2.FaceRecognizerSF.create',return_value=object()) as r_create:
                first=face_core.make_engine(root)
                second=face_core.make_engine(root)
                self.assertIs(first,second)
                self.assertEqual(d_create.call_count,1)
                self.assertEqual(r_create.call_count,1)
                yunet.write_bytes(b'C'*100002)
                third=face_core.make_engine(root)
                self.assertIsNot(first,third)
                self.assertEqual(d_create.call_count,2)
                self.assertEqual(r_create.call_count,2)
        face_core._ENGINE_CACHE.clear()
if __name__=='__main__':unittest.main()
