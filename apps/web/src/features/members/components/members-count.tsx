import { useMembers } from "@/services/members/hooks";

/** How many members are registered, for the Members nav item. Empty until the query answers. */
export function MembersCount() {
  return useMembers()?.length;
}
