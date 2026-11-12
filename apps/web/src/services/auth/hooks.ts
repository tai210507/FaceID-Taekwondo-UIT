import { authClient } from "./client";

export { useConvexAuth } from "convex/react";

export const signInWithUsername = (...args: Parameters<typeof authClient.signIn.username>) =>
  authClient.signIn.username(...args);

export const signOut = () => authClient.signOut();
