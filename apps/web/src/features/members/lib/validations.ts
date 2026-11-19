import { STUDENT_ID } from "@workspace/backend/convex/members/domain/enrollment";
import z from "zod";

// The server's parseEnrollment limit, so a bad name fails here and not after the scan.
const NAME_MAX = 120;

/** `sheet` picks someone already in the Google Sheet; `new` types the MSSV and name of someone who will be added to it. */
export const RegisterSourceSchema = z.enum(["sheet", "new"]);

/** Complete details: a member, consent, and overwrite consent when that MSSV already has a Face ID. */
export const registerDetailsSchema = (existingIds: ReadonlySet<string>) =>
  z
    .object({
      source: RegisterSourceSchema,
      studentId: z.string().trim(),
      name: z.string().trim(),
      consent: z.boolean(),
      overwrite: z.boolean(),
    })
    .superRefine((d, ctx) => {
      const issue = (path: keyof typeof d, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });

      if (d.source === "sheet" && !d.studentId) issue("studentId", "register.member_required");
      if (d.source === "new" && !d.studentId) issue("studentId", "register.member_code_required");
      else if (d.source === "new" && !STUDENT_ID.test(d.studentId)) {
        issue("studentId", "errors.member.invalid_student_id");
      }
      if (d.source === "new" && (!d.name || d.name.length > NAME_MAX)) {
        issue("name", "errors.member.name_required");
      }
      if (!d.consent) issue("consent", "register.consent_required");
      if (!d.overwrite && existingIds.has(d.studentId)) {
        issue("overwrite", "register.overwrite_required");
      }
    });

export type RegisterSource = z.infer<typeof RegisterSourceSchema>;

export type RegisterDetails = z.input<ReturnType<typeof registerDetailsSchema>>;

/** A member's editable details, as the edit dialog and the inline cells submit them. The server parses them again. */
export const MemberEditSchema = z.object({
  studentId: z
    .string()
    .trim()
    .refine((id) => STUDENT_ID.test(id), "errors.member.invalid_student_id"),
  name: z
    .string()
    .trim()
    .min(1, "errors.member.name_required")
    .max(NAME_MAX, "errors.member.name_required"),
  present: z.boolean(),
});

export type MemberEdit = z.input<typeof MemberEditSchema>;
