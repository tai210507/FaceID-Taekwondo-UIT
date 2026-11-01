import { ConvexError } from "convex/values";
import { toast } from "sonner";

/** The message a server error should show the user: ConvexError data, else the error text. */
export function errorMessage(error: unknown): string {
  if (error instanceof ConvexError)
    return typeof error.data === "string" ? error.data : JSON.stringify(error.data);
  return error instanceof Error ? error.message : String(error);
}

/** Runs a user-triggered request and reports its failure as a toast instead of throwing. */
export async function withErrorToast(work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    toast.error(errorMessage(error));
  }
}
