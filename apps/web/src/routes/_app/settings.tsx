import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/page-header";
import { DeviceCard } from "@/features/device/components/device-card";
import { SheetCard } from "@/features/sheets/components/sheet-card";
import { T } from "@/lib/i18n";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={<T k="settings" />} description={<T k="settings_page.description" />} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <SheetCard />
        <DeviceCard />
      </div>
    </div>
  );
}
