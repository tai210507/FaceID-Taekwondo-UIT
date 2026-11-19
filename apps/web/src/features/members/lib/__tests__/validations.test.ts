import { expect, test } from "vite-plus/test";

import { type RegisterDetails, registerDetailsSchema } from "../validations";

const schema = registerDetailsSchema(new Set(["22520002"]));

const errors = (patch: Partial<RegisterDetails>) => {
  const values = {
    source: "sheet",
    studentId: "22520001",
    name: "An",
    consent: true,
    overwrite: false,
    ...patch,
  } as const;
  const result = schema.safeParse(values);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
};

test("a picked Sheet member with consent is complete", () => {
  expect(errors({})).toEqual({});
});

test("Sheet mode asks for a pick, new mode for a member code", () => {
  expect(errors({ studentId: "" })).toEqual({ studentId: "register.member_required" });
  expect(errors({ source: "new", studentId: " " })).toEqual({
    studentId: "register.member_code_required",
  });
});

test("a new member uses the server's MSSV and name rules", () => {
  expect(errors({ source: "new", studentId: "22 52" })).toEqual({
    studentId: "errors.member.invalid_student_id",
  });
  expect(errors({ source: "new", name: "x".repeat(121) })).toEqual({
    name: "errors.member.name_required",
  });
});

test("consent is required, and an MSSV with a Face ID needs overwrite consent", () => {
  expect(errors({ consent: false })).toEqual({ consent: "register.consent_required" });
  expect(errors({ studentId: "22520002" })).toEqual({ overwrite: "register.overwrite_required" });
  expect(errors({ studentId: "22520002", overwrite: true })).toEqual({});
});
