import { api } from "@workspace/backend/convex/_generated/api";
import { useAction, useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import type { FunctionReturnType } from "convex/server";

export type Member = FunctionReturnType<typeof api.members.queries.list>[number];

/** Every registered member. Undefined until the query answers. */
export const useMembers = () => useQuery(api.members.queries.list);

/** Members with a face enrolled, with their embeddings. Undefined until the query answers. */
export const useEnrolledMembers = () => useQuery(api.members.queries.enrolled);

export const useRegisterMember = () => useMutation(api.members.mutations.register);

export const useRemoveMembers = () => useMutation(api.members.mutations.remove);

/** Renames a member or changes their MSSV, in the app and in their Google Sheet row. */
export const useEditMember = () => useAction(api.members.actions.edit);

/** Copies names from the connected Sheet onto members with the same student ID. */
export const usePullMembers = () => useAction(api.members.actions.pull);
