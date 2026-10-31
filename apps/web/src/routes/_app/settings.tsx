import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import type { SheetTarget } from "@tku-face-id/backend/convex/sheets";
import { Button } from "@tku-face-id/ui/components/button";
import { Skeleton } from "@tku-face-id/ui/components/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tku-face-id/ui/components/dialog";
import { Input } from "@tku-face-id/ui/components/input";
import { Label } from "@tku-face-id/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tku-face-id/ui/components/select";
import { Slider } from "@tku-face-id/ui/components/slider";
import { useAction, useQuery } from "convex/react";
import { ExternalLink, PlugZap } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Panel, PanelHeader } from "@/components/panel";
import { DEFAULT_SETTINGS, useDeviceSettings, type DeviceSettings } from "@/lib/device-settings";
import { useTranslations } from "use-intl";

import { T, type MessageKey } from "@/lib/i18n";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">
          <T k="settings" />
        </h1>
        <p className="text-sm text-muted-foreground">
          <T k="settings_page.description" />
        </p>
      </header>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <SheetCard />
        <DeviceCard />
      </div>
    </div>
  );
}

function SheetCard() {
  const { role } = useStaff();
  const sheet = useQuery(api.sheets.current);
  const check = useAction(api.sheets.check);
  const [checking, setChecking] = useState(false);
  const [switching, setSwitching] = useState(false);

  return (
    <Panel>
      <PanelHeader title="Google Sheet" description={<T k="settings_page.sheet_description" />} />
      <div className="space-y-4 p-4">
        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-y py-3 text-sm">
          <dt className="text-muted-foreground">Tab</dt>
          <dd className="font-medium">
            {sheet === undefined ? (
              <Skeleton className="h-5 w-16" />
            ) : (
              (sheet?.tab ?? <T k="settings_page.not_set_up" />)
            )}
          </dd>
          <dt className="text-muted-foreground">Spreadsheet ID</dt>
          <dd className="truncate font-mono text-xs leading-5" title={sheet?.spreadsheetId}>
            {sheet === undefined ? (
              <Skeleton className="h-5 w-56" />
            ) : (
              (sheet?.spreadsheetId ?? "—")
            )}
          </dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!sheet || checking}
            onClick={async () => {
              setChecking(true);
              try {
                const result = await check({});
                toast.success(<T k="settings_page.connected_tab" values={{ tab: result.tab }} />);
              } catch (error) {
                toast.error(errorMessage(error));
              } finally {
                setChecking(false);
              }
            }}
          >
            <PlugZap className="size-4" />
            <T k={checking ? "checking_ellipsis" : "settings_page.test_connection"} />
          </Button>
          {sheet && (
            <Button
              variant="outline"
              nativeButton={false}
              render={
                <a
                  href={`https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              <ExternalLink className="size-4" />
              <T k="open_sheet" />
            </Button>
          )}
          {role === "manager" && (
            <Button onClick={() => setSwitching(true)}>
              <T k={sheet ? "change_sheet" : "settings_page.choose_sheet"} />
            </Button>
          )}
        </div>
      </div>
      {role === "manager" && <SwitchSheetDialog open={switching} onOpenChange={setSwitching} />}
    </Panel>
  );
}

function SwitchSheetDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const preview = useAction(api.sheets.preview);
  const switchSheet = useAction(api.sheets.switchSheet);
  const [link, setLink] = useState("");
  const [tab, setTab] = useState("HKI");
  const [target, setTarget] = useState<(SheetTarget & { expectedVersion: number }) | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <T k="change_sheet" />
          </DialogTitle>
          <DialogDescription>
            <T k="settings_page.switch_description" />
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sheetLink">
              <T k="settings_page.sheet_link" />
            </Label>
            <Input
              id="sheetLink"
              value={link}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              onChange={(e) => (setLink(e.target.value), setTarget(null))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sheetTab">
              <T k="settings_page.tab_name" />
            </Label>
            <Input
              id="sheetTab"
              value={tab}
              onChange={(e) => (setTab(e.target.value), setTarget(null))}
            />
          </div>
          {target && (
            <p className="rounded-md bg-muted p-3 text-sm" role="status">
              <T
                k="settings_page.tab_valid"
                values={{ tab: target.tab, people: target.peopleCount, dates: target.dateHeaders }}
              />
              {target.peopleCount === 0 && <T k="settings_page.no_members_warning" />}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy || !link.trim() || !tab.trim()}
            onClick={() => run(async () => setTarget(await preview({ link, tab })))}
          >
            <T k="check" />
          </Button>
          <Button
            disabled={busy || !target}
            onClick={() =>
              run(async () => {
                const saved = await switchSheet({
                  link,
                  tab,
                  fingerprint: target!.fingerprint,
                  expectedVersion: target!.expectedVersion,
                });
                toast.success(<T k="settings_page.switched_tab" values={{ tab: saved.tab }} />);
                onOpenChange(false);
                setTarget(null);
              })
            }
          >
            <T k="settings_page.confirm_change" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Ranges match the clamps in parseSettings.
const FIELDS: {
  key: Exclude<keyof DeviceSettings, "cameraId">;
  label: MessageKey;
  hint: MessageKey;
  min: number;
  max: number;
  step: number;
}[] = [
  {
    key: "threshold",
    label: "settings_page.threshold",
    hint: "settings_page.threshold_hint",
    min: 0.3,
    max: 0.9,
    step: 0.01,
  },
  {
    key: "margin",
    label: "settings_page.margin",
    hint: "settings_page.margin_hint",
    min: 0,
    max: 0.3,
    step: 0.01,
  },
  {
    key: "framesRequired",
    label: "settings_page.frames",
    hint: "settings_page.frames_hint",
    min: 1,
    max: 15,
    step: 1,
  },
  {
    key: "aiFps",
    label: "settings_page.ai_fps",
    hint: "settings_page.ai_fps_hint",
    min: 3,
    max: 15,
    step: 1,
  },
];

function DeviceCard() {
  const [settings, update] = useDeviceSettings();
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const t = useTranslations("general");

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devices) => setCameras(devices.filter((d) => d.kind === "videoinput")))
      .catch(() => setCameras([]));
  }, []);

  const cameraItems = [
    { value: "", label: t("settings_page.system_default") },
    // Before camera permission is granted, devices report no ID and can't be told apart from the default.
    ...cameras
      .filter((camera) => camera.deviceId)
      .map((camera, i) => ({
        value: camera.deviceId,
        label: camera.label || `Camera ${i + 1}`,
      })),
  ];

  return (
    <Panel>
      <PanelHeader
        title={<T k="settings_page.this_device" />}
        description={<T k="settings_page.this_device_description" />}
      />
      <div className="space-y-4 p-4">
        <div className="space-y-2">
          <Label id="camera-label">Camera</Label>
          <Select
            items={cameraItems}
            value={settings.cameraId ?? ""}
            onValueChange={(cameraId) => update({ cameraId: cameraId || null })}
          >
            <SelectTrigger aria-labelledby="camera-label" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cameraItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map(({ key, ...field }) => (
            <SliderField
              key={key}
              {...field}
              id={key}
              value={settings[key]}
              onChange={(value) => update({ [key]: value })}
            />
          ))}
        </div>
        <Button variant="outline" onClick={() => update(DEFAULT_SETTINGS)}>
          <T k="settings_page.restore_defaults" />
        </Button>
      </div>
    </Panel>
  );
}

function SliderField({
  id,
  label,
  hint,
  min,
  max,
  step,
  value,
  onChange,
}: Omit<(typeof FIELDS)[number], "key"> & {
  id: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const decimals = step < 1 ? 2 : 0;
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label id={`${id}-label`}>
          <T k={label} />
        </Label>
        <output htmlFor={id} className="text-sm font-medium tabular-nums">
          {value.toFixed(decimals)}
        </output>
      </div>
      <Slider
        id={id}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0]! : next)}
      />
      <p id={`${id}-hint`} className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>
          <T k={hint} />
        </span>
        <span className="shrink-0 tabular-nums">
          {min.toFixed(decimals)}–{max.toFixed(decimals)}
        </span>
      </p>
    </div>
  );
}
