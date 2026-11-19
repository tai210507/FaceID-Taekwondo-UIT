import z from "zod";

// Usernames follow Better Auth's username plugin defaults, which createAccount enforces.
export const UsernameSchema = z
  .string()
  .trim()
  .min(1, "login.username_required")
  .min(3, "login.username_length")
  .max(30, "login.username_length");

// Kyorbit's password rules. Better Auth checks only 8-128 characters, so an account created with a
// simpler password cannot sign in: create staff accounts with passwords that pass this schema.
export const PasswordSchema = z
  .string()
  .min(1, "login.password_required")
  .min(8, "login.password_length")
  .max(100, "login.password_length")
  .regex(/[A-Z]/, "login.password_uppercase")
  .regex(/[a-z]/, "login.password_lowercase")
  .regex(/[0-9]/, "login.password_number")
  .regex(/[^a-zA-Z0-9]/, "login.password_special");

export const LoginSchema = z.object({
  username: UsernameSchema,
  password: PasswordSchema,
});

export type LoginValues = z.input<typeof LoginSchema>;
