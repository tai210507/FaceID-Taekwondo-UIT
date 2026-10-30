import { createFileRoute } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import type { SheetTarget } from "@tku-face-id/backend/convex/sheets";
import { Button } from "@tku-face-id/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@tku-face-id/ui/components/card";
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

import { DEFAULT_SETTINGS, useDeviceSettings, type DeviceSettings } from "@/lib/device-settings";
import { errorMessage, useStaff } from "@/lib/staff";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1>
      <SheetCard />
      <DeviceCard />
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
    <Card>
      <CardHeader>
        <CardTitle>Google Sheet</CardTitle>
        <CardDescription>
          Mỗi lượt điểm danh ghi số 1 vào cột ngày hôm nay của Sheet này. Cấu hình dùng chung cho
          mọi máy.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="text-muted-foreground">Tab</dt>
          <dd>{sheet === undefined ? "…" : (sheet?.tab ?? "Chưa cấu hình")}</dd>
          <dt className="text-muted-foreground">Spreadsheet ID</dt>
          <dd className="truncate font-mono text-xs leading-5">{sheet?.spreadsheetId ?? "—"}</dd>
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
      </CardContent>
      {role === "manager" && <SwitchSheetDialog open={switching} onOpenChange={setSwitching} />}
    </Card>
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
  step: number;
  hint: string;
}[] = [
  {
    key: "threshold",
    label: "Ngưỡng nhận diện",
    step: 0.01,
    hint: "Điểm tương đồng tối thiểu (0.3–0.9).",
  },
  {
    key: "margin",
    label: "Cách biệt tối thiểu",
    step: 0.01,
    hint: "Điểm phải hơn người giống thứ hai bao nhiêu (0–0.3).",
  },
  {
    key: "framesRequired",
    label: "Số khung hình liên tiếp",
    step: 1,
    hint: "Nhận diện liên tục bấy nhiêu khung mới điểm danh (1–15).",
  },
  { key: "aiFps", label: "Tốc độ AI (khung/giây)", step: 1, hint: "Giảm nếu máy chậm (3–15)." },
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
    <Card>
      <CardHeader>
        <CardTitle>Máy này</CardTitle>
        <CardDescription>Lưu trên máy đang dùng, không ảnh hưởng máy khác.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="camera">Camera</Label>
          <select
            id="camera"
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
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
          {FIELDS.map(({ key, label, step, hint }) => (
            <div key={key} className="space-y-1">
              <Label htmlFor={key}>{label}</Label>
              <Input
                id={key}
                type="number"
                step={step}
                value={settings[key]}
                onChange={(e) => update({ [key]: Number(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground">{hint}</p>
            </div>
          ))}
        </div>
        <Button variant="outline" onClick={() => update(DEFAULT_SETTINGS)}>
          Khôi phục mặc định
        </Button>
      </CardContent>
    </Card>
  );
}
