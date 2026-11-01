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
export class MessageError extends Error {
  readonly detail: ErrorMessage;

  constructor(key: string, values?: ErrorValues) {
    super(values ? `${key} ${JSON.stringify(values)}` : key);
    this.detail = detail(key, values);
  }
}
