import { api } from "@tku-face-id/backend/convex/_generated/api";
import { Button } from "@tku-face-id/ui/components/button";
import { Checkbox } from "@tku-face-id/ui/components/checkbox";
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
import { useAction, useMutation } from "convex/react";
import { Camera } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { CameraView } from "@/components/camera-view";
import { useFaceSession } from "@/face/use-face-session";
import { useDeviceSettings } from "@/lib/device-settings";
import { errorMessage } from "@/lib/staff";

const SAMPLES = 5;
const MIN_GAP_MS = 550;

type Step =
  | { kind: "form" }
  | { kind: "capture"; samples: number }
  | { kind: "saving" }
  | { kind: "sheet"; studentId: string; name: string; row: number };

/** Manager flow: member details and consent, five single-face samples, save, then offer the Sheet row. */
export function RegisterDialog({
  open,
  onOpenChange,
  existingIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingIds: ReadonlySet<string>;
}) {
  const [settings] = useDeviceSettings();
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [studentId, setStudentId] = useState("");
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [overwrite, setOverwrite] = useState(false);
  const register = useMutation(api.members.register);
  const planPerson = useAction(api.sheets.planPerson);
  const addPerson = useAction(api.sheets.addPerson);
  const samples = useRef<number[][]>([]);
  const captureRequested = useRef(false);
  const lastSampleAt = useRef(0);

  const exists = existingIds.has(studentId.trim());
  const canStart =
    studentId.trim() !== "" && name.trim() !== "" && consent && (!exists || overwrite);

  const close = () => {
    onOpenChange(false);
    setStep({ kind: "form" });
    setStudentId("");
    setName("");
    setConsent(false);
    setOverwrite(false);
    samples.current = [];
  };

  const save = async () => {
    setStep({ kind: "saving" });
    try {
      const member = await register({ studentId, name, embeddings: samples.current, overwrite });
      toast.success(`Đã lưu Face ID của ${member.name}.`);
      const plan = await planPerson(member).catch((error) => {
        toast.warning(`Chưa kiểm tra được Google Sheet: ${errorMessage(error)}`);
        return null;
      });
      if (plan?.state === "new") setStep({ kind: "sheet", ...member, row: plan.row });
      else close();
    } catch (error) {
      toast.error(errorMessage(error));
      samples.current = [];
      setStep({ kind: "form" });
    }
  };

  const session = useFaceSession({
    active: open && step.kind === "capture",
    cameraId: settings.cameraId,
    fps: settings.aiFps,
    onFrame: async ({ frame, faces, engine }) => {
      if (captureRequested.current && performance.now() - lastSampleAt.current >= MIN_GAP_MS) {
        captureRequested.current = false;
        if (faces.length !== 1)
          toast.warning("Hãy để đúng một khuôn mặt trong camera rồi chụp lại.");
        else {
          samples.current.push(Array.from(await engine.embed(frame, faces[0]!)));
          lastSampleAt.current = performance.now();
          if (samples.current.length >= SAMPLES) void save();
          else setStep({ kind: "capture", samples: samples.current.length });
        }
      }
      return faces.map((face) => ({ face, label: "Khuôn mặt", tone: "neutral" as const }));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Đăng ký Face ID</DialogTitle>
          <DialogDescription>
            {step.kind === "sheet"
              ? "Face ID đã lưu. MSSV này chưa có trong Google Sheet."
              : `Nhập thông tin người tập, sau đó chụp ${SAMPLES} mẫu khuôn mặt.`}
          </DialogDescription>
        </DialogHeader>

        {step.kind === "form" && (
          <form
            id="register-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!canStart) return;
              samples.current = [];
              setStep({ kind: "capture", samples: 0 });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="studentId">Mã người tập / MSSV</Label>
              <Input
                id="studentId"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="Ví dụ: 22520001"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memberName">Họ và tên theo Google Sheet</Label>
              <Input
                id="memberName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nguyễn Văn A"
                required
              />
            </div>
            {exists && (
              <Label className="items-start gap-2 font-normal">
                <Checkbox checked={overwrite} onCheckedChange={setOverwrite} />
                MSSV này đã có Face ID. Ghi đè bằng mẫu mới.
              </Label>
            )}
            <Label className="items-start gap-2 font-normal">
              <Checkbox checked={consent} onCheckedChange={setConsent} />
              Người tập đồng ý cho CLB lưu mẫu khuôn mặt để điểm danh.
            </Label>
          </form>
        )}

        {(step.kind === "capture" || step.kind === "saving") && (
          <div className="space-y-3">
            <CameraView
              videoRef={session.videoRef}
              status={session.status}
              overlays={session.overlays}
              frameSize={session.frameSize}
              idleText=""
            />
            <p className="text-sm text-muted-foreground" role="status">
              {step.kind === "saving"
                ? "Đang lưu Face ID..."
                : `Đã chụp ${step.samples}/${SAMPLES} mẫu. Nhìn thẳng, đổi góc nhẹ giữa các lần chụp.`}
            </p>
          </div>
        )}

        {step.kind === "sheet" && (
          <p className="text-sm">
            Thêm <strong>{step.name}</strong> ({step.studentId}) vào dòng {step.row} của Google
            Sheet?
          </p>
        )}

        <DialogFooter>
          {step.kind === "form" && (
            <Button type="submit" form="register-form" disabled={!canStart}>
              Bắt đầu chụp
            </Button>
          )}
          {step.kind === "capture" && (
            <Button disabled={!session.running} onClick={() => (captureRequested.current = true)}>
              <Camera className="size-4" />
              Chụp mẫu ({step.samples}/{SAMPLES})
            </Button>
          )}
          {step.kind === "sheet" && (
            <>
              <Button variant="outline" onClick={close}>
                Bỏ qua
              </Button>
              <Button
                onClick={async () => {
                  try {
                    const result = await addPerson({
                      studentId: step.studentId,
                      name: step.name,
                      expectedRow: step.row,
                    });
                    toast.success(`Đã thêm vào Google Sheet, dòng ${result.row}.`);
                    close();
                  } catch (error) {
                    toast.error(errorMessage(error));
                  }
                }}
              >
                Thêm vào Sheet
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
