import { z } from "zod";

import { DataTableSearchSchema } from "@/lib/data-table/search";
import { fold } from "@/lib/fold";

/** The members page URL: the search box, today's filter, and the table's sort and page. */
export const MembersSearchSchema = DataTableSearchSchema.extend({
  q: z.string().optional().catch(undefined),
  today: z.enum(["present", "absent"]).optional().catch(undefined),
});

export type MembersSearch = z.infer<typeof MembersSearchSchema>;

/** A search matches a member's name without tone marks, or their student ID. */
export function matchesMemberSearch(member: { name: string; studentId: string }, q: string) {
  const query = fold(q.trim());
  if (!query) return true;

  return fold(member.name).includes(query) || member.studentId.toLowerCase().includes(query);
}

const collator = new Intl.Collator("vi");

/** Orders Vietnamese names by given name, the last word, as the club's rosters do. Full name breaks ties. */
export function compareMemberNames(a: string, b: string) {
  const given = (name: string) => name.trim().split(/\s+/).at(-1) ?? "";
  return collator.compare(given(a), given(b)) || collator.compare(a, b);
}
