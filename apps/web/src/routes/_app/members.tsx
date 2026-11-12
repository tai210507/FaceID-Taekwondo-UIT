import { createFileRoute } from "@tanstack/react-router";

import { MembersView } from "@/features/members/components/members-view";

export const Route = createFileRoute("/_app/members")({
  // The search box lives in the URL so the command menu can open this page filtered to one person.
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === "string" && search.q ? { q: search.q } : {},
  component: MembersPage,
});

function MembersPage() {
  const search = Route.useSearch().q ?? "";
  const navigate = Route.useNavigate();
  return (
    <MembersView
      search={search}
      onSearchChange={(q) => navigate({ search: q ? { q } : {}, replace: true })}
    />
  );
}
