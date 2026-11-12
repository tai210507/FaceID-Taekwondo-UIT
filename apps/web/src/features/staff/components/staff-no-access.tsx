import { Button } from "@workspace/ui/components/button";

import BrandMark from "@/components/brand";
import { T } from "@/lib/i18n";
import { signOut } from "@/services/auth/hooks";

/** A signed-in account that no manager has given a role yet. */
export function StaffNoAccess({ username }: { username: string }) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <BrandMark className="size-12" />
      <h1 className="text-xl font-semibold">
        <T k="shell.no_access_title" />
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        <T k="shell.no_access_description" values={{ username }} />
      </p>
      <Button variant="outline" onClick={() => signOut()}>
        <T k="logout" />
      </Button>
    </main>
  );
}
