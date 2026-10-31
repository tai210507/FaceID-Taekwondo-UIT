import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import type { SheetTarget } from "@tku-face-id/backend/convex/sheets";
import { Button } from "@tku-face-id/ui/components/button";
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
import { useAction, useQuery } from "convex/react";
import { ExternalLink, PlugZap } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Panel, PanelHeader } from "@/components/panel";
import {
  DEFAULT_SETTINGS,
  parseSettings,
  useDeviceSettings,
  type DeviceSettings,
} from "@/lib/device-settings";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Cài đặt</h1>
        <p className="text-sm text-muted-foreground">
          Google Sheet dùng chung cho cả CLB. Camera và độ nhạy chỉ áp dụng cho máy này.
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
      <PanelHeader
        title="Google Sheet"
        description="Mỗi lượt điểm danh ghi số 1 vào cột ngày hôm nay của Sheet này."
      />
      <div className="space-y-4 p-4">
        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-y py-3 text-sm">
          <dt className="text-muted-foreground">Tab</dt>
          <dd className="font-medium">
            {sheet === undefined ? "…" : (sheet?.tab ?? "Chưa cấu hình")}
          </dd>
          <dt className="text-muted-foreground">Spreadsheet ID</dt>
          <dd className="truncate font-mono text-xs leading-5" title={sheet?.spreadsheetId}>
            {sheet?.spreadsheetId ?? "—"}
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
                toast.success(`Kết nối được tab "${result.tab}".`);
              } catch (error) {
                toast.error(errorMessage(error));
              } finally {
                setChecking(false);
              }
            }}
          >
            <PlugZap className="size-4" />
            {checking ? "Đang kiểm tra..." : "Kiểm tra kết nối"}
          </Button>
          {sheet && (
            <Button
              variant="outline"
              render={
                <a
                  href={`https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              <ExternalLink className="size-4" />
              Mở Google Sheet
            </Button>
          )}
          {role === "manager" && (
            <Button onClick={() => setSwitching(true)}>
              {sheet ? "Đổi Google Sheet" : "Chọn Google Sheet"}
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
          <DialogTitle>Đổi Google Sheet</DialogTitle>
          <DialogDescription>
            Kiểm tra Sheet mới trước. Chỉ khi bố cục hợp lệ mới được lưu. Sheet phải được chia sẻ
            quyền chỉnh sửa cho Service Account của CLB.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sheetLink">Đường dẫn Google Sheet hoặc ID</Label>
            <Input
              id="sheetLink"
              value={link}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              onChange={(e) => (setLink(e.target.value), setTarget(null))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sheetTab">Tên tab</Label>
            <Input
              id="sheetTab"
              value={tab}
              onChange={(e) => (setTab(e.target.value), setTarget(null))}
            />
          </div>
          {target && (
            <p className="rounded-md bg-muted p-3 text-sm" role="status">
              Tab "{target.tab}" hợp lệ: {target.peopleCount} người tập, {target.dateHeaders} cột
              ngày.
              {target.peopleCount === 0 && " Cảnh báo: chưa có người tập nào."}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy || !link.trim() || !tab.trim()}
            onClick={() => run(async () => setTarget(await preview({ link, tab })))}
          >
            Kiểm tra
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
                toast.success(`Đã chuyển sang tab "${saved.tab}".`);
                onOpenChange(false);
                setTarget(null);
              })
            }
          >
            Xác nhận đổi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const FIELDS: {
  key: Exclude<keyof DeviceSettings, "cameraId">;
  label: string;
  hint: string;
}[] = [
  {
    key: "threshold",
    label: "Ngưỡng nhận diện",
    hint: "Điểm tương đồng tối thiểu (0.3–0.9).",
  },
  {
    key: "margin",
    label: "Cách biệt tối thiểu",
    hint: "Điểm phải hơn người giống thứ hai bao nhiêu (0–0.3).",
  },
  {
    key: "framesRequired",
    label: "Số khung hình liên tiếp",
    hint: "Nhận diện liên tục bấy nhiêu khung mới điểm danh (1–15).",
  },
  { key: "aiFps", label: "Tốc độ AI (khung/giây)", hint: "Giảm nếu máy chậm (3–15)." },
];

function DeviceCard() {
  const [settings, update] = useDeviceSettings();
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devices) => setCameras(devices.filter((d) => d.kind === "videoinput")))
      .catch(() => setCameras([]));
  }, []);

  return (
    <Panel>
      <PanelHeader
        title="Máy này"
        description="Lưu trên máy đang dùng, không ảnh hưởng máy khác."
      />
      <div className="space-y-4 p-4">
        <div className="space-y-2">
          <Label htmlFor="camera">Camera</Label>
          <select
            id="camera"
            className="h-8 w-full min-w-0 rounded-none border border-input bg-transparent px-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 dark:bg-input/30"
            value={settings.cameraId ?? ""}
            onChange={(e) => update({ cameraId: e.target.value || null })}
          >
            <option value="">Mặc định của hệ thống</option>
            {cameras.map((camera, i) => (
              <option key={camera.deviceId || i} value={camera.deviceId}>
                {camera.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <NumberField
              key={field.key}
              field={field.key}
              label={field.label}
              hint={field.hint}
              value={settings[field.key]}
              onCommit={(value) => update({ [field.key]: value })}
            />
          ))}
        </div>
        <Button variant="outline" onClick={() => update(DEFAULT_SETTINGS)}>
          Khôi phục mặc định
        </Button>
      </div>
    </Panel>
  );
}

/**
 * Edits a draft and saves on blur or Enter, so a half-typed "0." is not clamped to the minimum mid-keystroke.
 * The draft shows the clamped value that was saved.
 */
function NumberField({
  field,
  label,
  hint,
  value,
  onCommit,
}: {
  field: (typeof FIELDS)[number]["key"];
  label: string;
  hint: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft.replace(",", "."));
    if (draft.trim() === "" || !Number.isFinite(parsed)) setDraft(String(value));
    else {
      const clamped = parseSettings(JSON.stringify({ [field]: parsed }))[field];
      setDraft(String(clamped));
      onCommit(clamped);
    }
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={field}>{label}</Label>
      <Input
        id={field}
        inputMode="decimal"
        className="tabular-nums"
        value={draft}
        aria-describedby={`${field}-hint`}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
      <p id={`${field}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
