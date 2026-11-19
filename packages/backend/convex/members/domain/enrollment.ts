import { userError } from "../../shared/errors";

export const STUDENT_ID = /^[A-Za-z0-9_-]{1,32}$/;
export const SAMPLES_REQUIRED = 5;
export const SAMPLES_MAX = 20;
const EMBEDDING_SIZE = 128;

export type MemberDetails = { studentId: string; name: string };
export type Enrollment = MemberDetails & { embeddings: number[][] };

/** Normalizes a member's student ID and name, the two fields the Sheet row also holds. */
export function parseMemberDetails(input: MemberDetails): MemberDetails {
  const studentId = input.studentId.trim();
  const name = input.name.trim().replace(/\s+/g, " ");

  if (!STUDENT_ID.test(studentId)) throw userError("errors.member.invalid_student_id");

  if (!name || name.length > 120) throw userError("errors.member.name_required");

  return { studentId, name };
}

/** Normalizes a registration and rejects anything the attendance camera could not match against. */
export function parseEnrollment(input: Enrollment): Enrollment {
  const { studentId, name } = parseMemberDetails(input);

  if (input.embeddings.length < SAMPLES_REQUIRED) {
    throw userError("errors.member.samples_required", { count: SAMPLES_REQUIRED });
  }

  if (input.embeddings.length > SAMPLES_MAX) {
    throw userError("errors.member.samples_max", { count: SAMPLES_MAX });
  }

  if (!input.embeddings.every((e) => e.length === EMBEDDING_SIZE && e.every(Number.isFinite))) {
    throw userError("errors.member.invalid_face_data");
  }

  return { studentId, name, embeddings: input.embeddings };
}
