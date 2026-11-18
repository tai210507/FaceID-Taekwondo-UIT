import { EMBEDDING_SIZE, type Embedding } from "./types";

export interface EnrolledMember {
  studentId: string;
  name: string;
  embeddings: readonly (readonly number[])[];
}

export interface Match {
  studentId: string;
  name: string;
  score: number;
}

export const DEFAULT_THRESHOLD = 0.5;
export const DEFAULT_MARGIN = 0.05;

/**
 * Cosine matcher with the legacy FastFaceIndex rule: a person's score is their best sample, and the winner
 * must clear the threshold and lead the next person by the margin. Samples are normalized once up front.
 */
export class FaceIndex {
  private readonly people: { studentId: string; name: string; samples: Float32Array[] }[] = [];

  constructor(members: readonly EnrolledMember[]) {
    for (const member of members) {
      const samples = member.embeddings.map(normalize).filter((v): v is Float32Array => v !== null);
      if (samples.length) {
        this.people.push({ studentId: member.studentId, name: member.name, samples });
      }
    }
  }

  get size() {
    return this.people.length;
  }

  match(feature: Embedding, threshold = DEFAULT_THRESHOLD, margin = DEFAULT_MARGIN): Match | null {
    const query = normalize(feature);
    if (!query || !this.people.length) return null;
    let best = -Infinity,
      runnerUp = -1,
      winner = -1;
    this.people.forEach((person, i) => {
      let score = -Infinity;
      for (const sample of person.samples) score = Math.max(score, dot(sample, query));
      if (score > best) {
        runnerUp = Math.max(runnerUp, best);
        best = score;
        winner = i;
      } else runnerUp = Math.max(runnerUp, score);
    });
    if (best < threshold || best - runnerUp < margin) return null;
    const { studentId, name } = this.people[winner]!;
    return { studentId, name, score: best };
  }
}

export function normalize(vector: ArrayLike<number>): Float32Array | null {
  if (vector.length !== EMBEDDING_SIZE) return null;
  let sum = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i]!;
    if (!Number.isFinite(v)) return null;
    sum += v * v;
  }
  const length = Math.sqrt(sum);
  if (length <= 1e-10) return null;
  return Float32Array.from(vector, (v) => v / length);
}

function dot(a: Float32Array, b: Float32Array) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

export const cosine = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const x = normalize(a),
    y = normalize(b);
  return x && y ? dot(x, y) : NaN;
};
