import { createFileRoute } from "@tanstack/react-router";

import { MembersView } from "@/features/members/components/members-view";
import { MembersSearchSchema, type MembersSearch } from "@/features/members/lib/members-search";

export const Route = createFileRoute("/_app/members")({
  // The search box and table state live in the URL so the command menu can open this page filtered to one person.
  validateSearch: MembersSearchSchema,
  component: MembersPage,
});

function MembersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <MembersView
      search={search}
      onSearchChange={(patch: MembersSearch) =>
        navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true })
      }
    />
  );
}
