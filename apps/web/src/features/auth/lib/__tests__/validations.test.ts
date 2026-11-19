import { expect, test } from "vite-plus/test";

import { LoginSchema } from "../validations";

const firstError = (password: string, username = "bao") => {
  const result = LoginSchema.safeParse({ username, password });
  return result.success ? null : result.error.issues[0]!.message;
};

test("accepts a password with upper and lower case, a digit and a symbol", () => {
  expect(firstError("Verify-password-123!", " Bao ")).toBeNull();
});

test("asks for an empty field before its rules", () => {
  expect(firstError("Verify-password-123!", "  ")).toBe("login.username_required");
  expect(firstError("")).toBe("login.password_required");
});

test.each([
  ["Ab1!", "login.password_length"],
  [`Ab1!${"x".repeat(97)}`, "login.password_length"],
  ["verify-password-123", "login.password_uppercase"],
  ["VERIFY-PASSWORD-123", "login.password_lowercase"],
  ["Verify-password-!", "login.password_number"],
  ["Verifypassword123", "login.password_special"],
])("rejects %s with %s", (password, key) => {
  expect(firstError(password)).toBe(key);
});
