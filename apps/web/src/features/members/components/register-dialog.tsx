import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useMarkAttendance } from "@/services/attendance/hooks";
import { useRegisterMember } from "@/services/members/hooks";
import { useAddSheetPerson, usePlanSheetPerson } from "@/services/sheets/hooks";
import type { Frame } from "@/lib/face/types";
import { useFaceSession } from "@/lib/face/use-face-session";
import { useDeviceSettings } from "@/lib/device-settings";
import { errorMessage, serverMessage, useServerText } from "@/lib/errors";
import { T } from "@/lib/i18n";

import { facePose, SCAN_POSES, scanCue, type FacePose, type ScanCue } from "../lib/scan-guidance";
import { RegisterForm, type RegisterDetails } from "./register-form";
import { RegisterScan, type ScanOutcome } from "./register-scan";
import {
  RegisterActions,
  RegisterMessage,
  type RegisterMember,
  type RegisterStep,
} from "./register-steps";

const SAMPLES = SCAN_POSES.length;
// Consecutive frames at the right angle before a sample is taken, so a turn in progress is not captured.
const HOLD_FRAMES = 3;

const OUTCOME: Record<RegisterStep["kind"], ScanOutcome | null> = {
  form: null,
  scan: "scanning",
  saving: "saving",
  failed: "failure",
  sheet: "success",
  ask: "success",
  done: "success",
};

const EMPTY: RegisterDetails = { studentId: "", name: "", consent: false, overwrite: false };

function frameToDataUrl(frame: Frame) {
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  canvas
    .getContext("2d")!
    .putImageData(new ImageData(new Uint8ClampedArray(frame.data), frame.width), 0, 0);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** Manager flow: details and consent, a five-angle face scan, save, then the Sheet row and today's check-in. */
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
  const serverText = useServerText();
  const [step, setStep] = useState<RegisterStep>({ kind: "form" });
  const [details, setDetails] = useState(EMPTY);
  const [cue, setCue] = useState<ScanCue>("no_face");
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const register = useRegisterMember();
  const planPerson = usePlanSheetPerson();
  const addPerson = useAddSheetPerson();
  const mark = useMarkAttendance();
  const samples = useRef<number[][]>([]);
  const held = useRef(0);
  const base = useRef<FacePose | null>(null);

  const studentId = details.studentId.trim();
  const exists = existingIds.has(studentId);
  const canStart =
    studentId !== "" &&
    details.name.trim() !== "" &&
    details.consent &&
    (!exists || details.overwrite);

  const startScan = () => {
    samples.current = [];
    held.current = 0;
    base.current = null;
    setSnapshot(null);
    setCue("no_face");
    setStep({ kind: "scan", samples: 0 });
  };

  // Runs once the exit transition ends, so the closing dialog keeps showing the step it closed on.
  const reset = () => {
    setStep({ kind: "form" });
    setDetails(EMPTY);
    setSnapshot(null);
    samples.current = [];
  };

  const checkIn = async (member: RegisterMember) => {
    setStep({ kind: "done", member, checkIn: "marking" });

    try {
      await mark({ studentId: member.studentId });
      setStep({ kind: "done", member, checkIn: "marked" });
    } catch (error) {
      toast.error(
        <T
          k="attendance_page.mark_failed"
          values={{ id: member.studentId, error: serverText(serverMessage(error)) }}
        />
      );
      setStep({ kind: "done", member, checkIn: "skipped" });
    }
  };

  // The Sheet row comes first, so the check-in's Sheet write finds the member's row.
  const afterSheet = (member: RegisterMember) =>
    settings.markOnRegister ? checkIn(member) : setStep({ kind: "ask", member });

  const save = async () => {
    setStep({ kind: "saving" });

    let member: RegisterMember;
    try {
      member = await register({
        studentId,
        name: details.name,
        embeddings: samples.current,
        overwrite: details.overwrite,
      });
    } catch (error) {
      samples.current = [];
      setStep({ kind: "failed", error: errorMessage(error) });
      return;
    }

    const plan = await planPerson(member).catch((error) => {
      toast.warning(
        <T k="register.sheet_check_failed" values={{ error: serverText(serverMessage(error)) }} />
      );
      return null;
    });

    if (plan?.state === "new") setStep({ kind: "sheet", member, row: plan.row });
    else await afterSheet(member);
  };

  const session = useFaceSession({
    active: open && step.kind === "scan",
    cameraId: settings.cameraId,
    fps: settings.aiFps,
    onFrame: async ({ frame, faces, engine }) => {
      const taken = samples.current.length;
      if (taken >= SAMPLES) return [];

      const pose = SCAN_POSES[taken]!;
      const next = scanCue(faces, frame, pose, base.current);
      setCue(next);

      held.current = next === "hold" ? held.current + 1 : 0;
      if (held.current < HOLD_FRAMES) return [];

      held.current = 0;
      samples.current.push(Array.from(await engine.embed(frame, faces[0]!)));
      if (pose === "straight") base.current = facePose(faces[0]!);

      if (samples.current.length < SAMPLES) {
        setStep({ kind: "scan", samples: samples.current.length });
        return [];
      }

      setSnapshot(frameToDataUrl(frame));
      void save();
      return [];
    },
  });

  const outcome = OUTCOME[step.kind];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => !next && reset()}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <T k="register_face_id" />
          </DialogTitle>
          <DialogDescription>
            <T
              k={step.kind === "form" ? "register.instructions" : "register.scan_description"}
              values={{ n: SAMPLES }}
            />
          </DialogDescription>
        </DialogHeader>

        {step.kind === "form" ? (
          <RegisterForm
            id="register-form"
            details={details}
            exists={exists}
            onChange={(patch) => setDetails((d) => ({ ...d, ...patch }))}
            onSubmit={() => canStart && startScan()}
          />
        ) : (
          <div className="space-y-4">
            <RegisterScan
              session={session}
              pose={step.kind === "scan" ? SCAN_POSES[step.samples]! : null}
              captured={new Set(SCAN_POSES.slice(0, step.kind === "scan" ? step.samples : SAMPLES))}
              holding={cue === "hold"}
              outcome={outcome ?? "scanning"}
              snapshot={snapshot}
            />
            <div className="min-h-16 space-y-1 text-center" role="status" aria-live="polite">
              <RegisterMessage step={step} cue={cue} />
            </div>
          </div>
        )}

        <DialogFooter>
          <RegisterActions
            step={step}
            canStart={canStart}
            onClose={() => onOpenChange(false)}
            onEdit={() => setStep({ kind: "form" })}
            onRetry={startScan}
            onCheckIn={checkIn}
            onSkipCheckIn={(member) => setStep({ kind: "done", member, checkIn: "skipped" })}
            onAddToSheet={async (member, row) => {
              try {
                const result = await addPerson({ ...member, expectedRow: row });
                toast.success(<T k="register.added_to_sheet" values={{ row: result.row }} />);
              } catch (error) {
                toast.error(errorMessage(error));
              }
              await afterSheet(member);
            }}
            onSkipSheet={afterSheet}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
