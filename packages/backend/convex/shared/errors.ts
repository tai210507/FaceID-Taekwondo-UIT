import { ConvexError, v } from "convex/values";

export type ErrorValues = Record<string, string | number>;
/** What the client translates: a message key under `errors` in the web app's messages, and its ICU values. */
export type ErrorMessage = { key: string; values?: ErrorValues };

export const errorMessage = v.object({
  key: v.string(),
  values: v.optional(v.record(v.string(), v.union(v.string(), v.number()))),
});

const detail = (key: string, values?: ErrorValues): ErrorMessage =>
  values ? { key, values } : { key };

/** A user-facing error; the client looks its text up by `key`. */
export const userError = (key: string, values?: ErrorValues) =>
  new ConvexError<ErrorMessage>(detail(key, values));

/** A domain error. `.message` is for logs, `.detail` is what the client translates. */
abstract class MessageError extends Error {
  readonly detail: ErrorMessage;

  constructor(key: string, values?: ErrorValues) {
    super(values ? `${key} ${JSON.stringify(values)}` : key);
    this.detail = detail(key, values);
  }
}

/** The input or the Sheet breaks a rule; retrying cannot help until a person fixes it. */
export class RuleError extends MessageError {}

/** An outside service was busy, rate limited or down; the same call may pass later. */
export class RetryableError extends MessageError {}

/** What a failed Sheet write stores: the translatable detail for domain errors, the message otherwise. */
export function describe(error: unknown): string | ErrorMessage {
  if (error instanceof MessageError) return error.detail;
  if (error instanceof Error) return error.message;

  return String(error);
}

/** Turns domain errors into messages the client can show; anything else stays a server error. */
export async function userFacing<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof MessageError) throw new ConvexError<ErrorMessage>(error.detail);
    throw error;
  }
}
