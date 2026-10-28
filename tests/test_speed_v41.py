"""Regression for optimized SFace cosine matcher; no webcam/network needed."""
import sys
import unittest
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'APP_WINDOWS'))
from face_core import FastFaceIndex, index_registry

class FastMatcherTests(unittest.TestCase):
    def test_personwise_cosine_matches_reference(self):
        rng=np.random.default_rng(332)
        data={f'{i:06d}':{'name':f'Nguoi {i}',
             'features':[rng.normal(size=128).tolist() for _ in range(5)]}
             for i in range(100)}
        indexed=index_registry(data)
        matcher=FastFaceIndex(indexed)
        self.assertEqual(matcher.matrix.shape,(500,128))
        for _ in range(15):
            query=rng.normal(size=128).astype(np.float32)
            scores=[]
            for sid,name,samples in indexed:
                cos=max(float(np.dot(query, v.reshape(-1)) /
                    (np.linalg.norm(query)*np.linalg.norm(v))) for v in samples)
                scores.append((cos,sid,name))
            scores.sort(reverse=True)
            expected=scores[0]
            result=matcher.match(query,threshold=-1,margin=-1)
            self.assertEqual(result[:2],expected[1:])
            self.assertAlmostEqual(result[2],expected[0],places=5)

    def test_ambiguous_unknown_no_samples(self):
        matcher=FastFaceIndex([('1','Một',[np.array([1,0],dtype=np.float32)]),
                               ('2','Hai',[np.array([0.99,0.01],dtype=np.float32)])])
        self.assertIsNone(matcher.match(np.array([1,0]),threshold=.5,margin=.05))
        self.assertIsNone(matcher.match(np.array([0,1]),threshold=.5))
        self.assertIsNone(FastFaceIndex([]).match(np.array([1,0])))

    def test_supports_float32_and_score_threshold(self):
        m=FastFaceIndex([('x','Người',[np.array([[1,0,0]],dtype=np.float32)])])
        self.assertEqual(m.match(np.array([[0.7,0.7,0]],dtype=np.float32),threshold=.6)[:2],('x','Người'))
        self.assertIsNone(m.match(np.array([0,1,0],dtype=np.float32),threshold=.5))

if __name__=='__main__':unittest.main()
