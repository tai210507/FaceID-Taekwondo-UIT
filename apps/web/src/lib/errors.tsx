import type { ErrorMessage } from "@workspace/backend/convex/shared/errors";
import { ConvexError } from "convex/values";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";

import { isMessageKey, T } from "@/lib/i18n";

/** A server message: a key with its values, or text that is already final. */
export type ServerMessage = string | ErrorMessage;

const isErrorMessage = (data: unknown): data is ErrorMessage =>
  typeof data === "object" && data !== null && typeof (data as ErrorMessage).key === "string";

const parts = (message: ServerMessage): ErrorMessage =>
  typeof message === "string" ? { key: message } : message;

/** Shows a server message in the current language; text that is not a message key is shown as is. */
export function ServerText({ message }: { message: ServerMessage }) {
  const { key, values } = parts(message);
  return isMessageKey(key) ? <T k={key} values={values} /> : key;
}

/** The same as `ServerText`, for attributes that need a string. */
export function useServerText() {
  const t = useTranslations("general");
  return (message: ServerMessage) => {
    const { key, values } = parts(message);
    return isMessageKey(key) ? t(key, values) : key;
  };
}

/** What a server error should tell the user: ConvexError data, else the error text. */
export function serverMessage(error: unknown): ServerMessage {
  if (error instanceof ConvexError) {
    return typeof error.data === "string" || isErrorMessage(error.data)
      ? error.data
      : JSON.stringify(error.data);
  }
  return error instanceof Error ? error.message : String(error);
}

export const errorMessage = (error: unknown): ReactNode => (
  <ServerText message={serverMessage(error)} />
);

/** Runs a user-triggered request and reports its failure as a toast instead of throwing. */
export async function withErrorToast(work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    toast.error(errorMessage(error));
  }
}

/** Shows one toast for a request: loading, then success or the server's error. Resolves to whether it worked. */
export function withProgressToast<T>(
  work: Promise<T>,
  messages: { loading: ReactNode; success: ReactNode | ((result: T) => ReactNode) }
): Promise<boolean> {
  toast.promise(work, { ...messages, error: errorMessage });
  return work.then(
    () => true,
    () => false
  );
}
