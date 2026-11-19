import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

import { T, type MessageKey } from "@/lib/i18n";

import { SCAN_POSES, type ScanCue, type ScanPose } from "../lib/scan-guidance";
import { Button } from "@workspace/ui/components/button";
import { ArrowLeft, CheckIcon, Grid2X2Plus, RotateCw, ScanFace } from "lucide-react";

export type RegisterMember = { studentId: string; name: string };

/** A step after the save. A rescan started from one keeps it as `from`, so Back returns there with the saved Face ID. */
export type SavedStep =
  | { kind: "sheet"; member: RegisterMember; row: number }
  | { kind: "ask"; member: RegisterMember }
  | { kind: "done"; member: RegisterMember; checkIn: "marking" | "marked" | "skipped" };

export type RegisterStep =
  | { kind: "form" }
  | { kind: "scan"; samples: number; from?: SavedStep }
  | { kind: "saving" }
  | { kind: "failed"; error: ReactNode }
  | SavedStep;

// What the member is told to do for each angle. Directions are the member's own, which the mirrored view matches.
const POSE_TEXT: Record<ScanPose, MessageKey> = {
  straight: "register.pose.straight",
  left: "register.pose.left",
  right: "register.pose.right",
  up: "register.pose.up",
  down: "register.pose.down",
};

const SAMPLES = SCAN_POSES.length;

const CUES: Record<ScanCue, MessageKey> = {
  turn: "register.hint.turn",
  hold: "register.hint.hold",
  face_camera: "register.hint.face_camera",
  no_face: "register.hint.no_face",
  many_faces: "register.hint.many_faces",
  closer: "register.hint.closer",
  farther: "register.hint.farther",
  center: "register.hint.center",
};

const LEAD = "text-base font-medium text-balance";
const SUB = "text-sm text-muted-foreground text-balance";

export function RegisterMessage({
  step,
  cue,
}: {
  step: Exclude<RegisterStep, { kind: "form" }>;
  cue: ScanCue;
}) {
  if (step.kind === "scan") {
    const fix = cue !== "turn" && cue !== "hold";

    return (
      <>
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <T k="register.step" values={{ n: step.samples + 1, total: SAMPLES }} />
        </p>
        <p className={LEAD}>
          <T k={POSE_TEXT[SCAN_POSES[step.samples]!]} />
        </p>
        <p className={cn(SUB, fix && "text-amber-600 dark:text-amber-400")}>
          <T k={CUES[cue]} />
        </p>
      </>
    );
  }

  if (step.kind === "saving") {
    return (
      <p className={LEAD}>
        <T k="register.saving" />
      </p>
    );
  }

  if (step.kind === "failed") {
    return (
      <>
        <p className={LEAD}>
          <T k="register.failed" />
        </p>
        <p className={SUB}>{step.error}</p>
      </>
    );
  }

  const values = {
    name: step.member.name,
    id: step.member.studentId,
    b: (c: ReactNode) => <strong>{c}</strong>,
  };
  let follow: ReactNode = null;
  if (step.kind === "sheet") {
    follow = <T k="register.add_to_sheet_prompt" values={{ ...values, row: step.row }} />;
  } else if (step.kind === "ask") follow = <T k="register.mark_prompt" values={values} />;
  else if (step.checkIn === "marking") follow = <T k="register.marking" values={values} />;
  else if (step.checkIn === "marked") follow = <T k="register.marked" values={values} />;

  return (
    <>
      <p className={LEAD}>
        <T k="register.saved" values={values} />
      </p>
      <p className={SUB}>{follow}</p>
    </>
  );
}

export function RegisterActions({
  step,
  onClose,
  onEdit,
  onBack,
  onRetry,
  onCheckIn,
  onSkipCheckIn,
  onAddToSheet,
  onSkipSheet,
}: {
  step: RegisterStep;
  onClose: () => void;
  onEdit: () => void;
  onBack: () => void;
  onRetry: () => void;
  onCheckIn: (member: RegisterMember) => Promise<void>;
  onSkipCheckIn: (member: RegisterMember) => void;
  onAddToSheet: (member: RegisterMember, row: number) => Promise<void>;
  onSkipSheet: (member: RegisterMember) => unknown;
}) {
  const cancel = (
    <Button variant="outline" onClick={onClose}>
      <T k="cancel" />
    </Button>
  );

  const rescan = (
    <Button variant="outline" onClick={onRetry}>
      <RotateCw data-icon="inline-start" />
      <T k="register.scan_again" />
    </Button>
  );

  switch (step.kind) {
    case "form":
      return (
        <>
          {cancel}
          <Button type="submit" form="register-form">
            <ScanFace data-icon="inline-start" />
            <T k="register.start" />
          </Button>
        </>
      );
    case "scan":
      return (
        <>
          {cancel}
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft data-icon="inline-start" />
            <T k={step.from ? "register.keep_face" : "register.back_to_details"} />
          </Button>
          {rescan}
        </>
      );
    case "saving":
      return cancel;
    case "failed":
      return (
        <>
          <Button variant="outline" onClick={onEdit}>
            <T k="register.edit_details" />
          </Button>
          <Button onClick={onRetry}>
            <RotateCw data-icon="inline-start" />
            <T k="register.scan_again" />
          </Button>
        </>
      );
    case "sheet":
      return (
        <>
          {rescan}
          <Button variant="outline" onClick={() => onSkipSheet(step.member)}>
            <T k="register.skip" />
          </Button>
          <Button onClick={() => onAddToSheet(step.member, step.row)}>
            <Grid2X2Plus data-icon="inline-start" />
            <T k="register.add_to_sheet" />
          </Button>
        </>
      );
    case "ask":
      return (
        <>
          {rescan}
          <Button variant="outline" onClick={() => onSkipCheckIn(step.member)}>
            <T k="register.not_now" />
          </Button>
          <Button onClick={() => onCheckIn(step.member)}>
            <CheckIcon data-icon="inline-start" />
            <T k="register.mark" />
          </Button>
        </>
      );
    case "done":
      return (
        <>
          {step.checkIn !== "marking" && rescan}
          <Button onClick={onClose} disabled={step.checkIn === "marking"}>
            <CheckIcon data-icon="inline-start" />
            <T k="register.done" />
          </Button>
        </>
      );
  }
}
