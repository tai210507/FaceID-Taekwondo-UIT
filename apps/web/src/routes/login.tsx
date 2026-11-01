import { useForm } from "@tanstack/react-form";
import { Navigate, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { PasswordInput } from "@workspace/ui/components/password-input";
import { cn } from "@workspace/ui/lib/utils";
import { useConvexAuth } from "convex/react";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import z from "zod";

import { Brackets } from "@/components/panel";
import { LanguageSwitcher, ThemeToggle } from "@/components/preferences";
import { authClient } from "@/lib/auth-client";
import { CLUB_TIME_ZONE } from "@/lib/club-date";
import { ServerText } from "@/lib/errors";
import { T } from "@/lib/i18n";
import BrandMark from "@/components/brand";
import { LoaderIcon } from "lucide-react";

export const Route = createFileRoute("/login")({ component: LoginPage });

const schema = z.object({
  username: z.string().trim().min(1, "login.username_required"),
  password: z.string().min(1, "login.password_required"),
});

/** The column every row shares, so its side borders run as two unbroken rails down the page. */
const COLUMN = "mx-auto w-full max-w-lg border-x border-border/80";

function LoginPage() {
  const { isAuthenticated } = useConvexAuth();
  const navigate = useNavigate();
  const t = useTranslations("general");
  const form = useForm({
    defaultValues: { username: "", password: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.signIn.username(value);
      if (error)
        toast.error(
          error.status === 401 ? (
            <T k="login.wrong_credentials" />
          ) : (
            <ServerText message={error.message || error.statusText} />
          )
        );
      else navigate({ to: "/" });
    },
  });

  if (isAuthenticated) return <Navigate to="/" />;

  return (
    <main className="relative flex min-h-full flex-col px-4">
      <div className="absolute top-4 right-4 flex items-center gap-1">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>

      <div className={cn(COLUMN, "min-h-16 flex-1 border-dashed")} />

      <Row>
        <div className="flex animate-in flex-col gap-6 px-8 py-8 fade-in slide-in-from-bottom-1 duration-500 motion-reduce:animate-none">
          <span className="flex items-center gap-2.5">
            <BrandMark />
            <span className="leading-tight">
              <span className="block text-sm font-semibold">Taekwondo UIT</span>
              <span className="block text-[13px] text-muted-foreground">
                <T k="subtitle" />
              </span>
            </span>
          </span>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">
              <T k="sign_in" />
            </h1>
            <p className="text-sm text-muted-foreground">
              <T k="login.description" />
            </p>
          </div>
        </div>
      </Row>

      <Row>
        <LockOn>
          <form
            className="space-y-4 px-8 py-8"
            onSubmit={(e) => {
              e.preventDefault();
              form.handleSubmit();
            }}
          >
            <form.Field name="username">
              {(field) => (
                <Field id="username" label={<T k="username" />} errors={field.state.meta.errors}>
                  <Input
                    {...inputProps(field)}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                  />
                </Field>
              )}
            </form.Field>
            <form.Field name="password">
              {(field) => (
                <Field id="password" label={<T k="password" />} errors={field.state.meta.errors}>
                  <PasswordInput
                    {...inputProps(field)}
                    autoComplete="current-password"
                    showLabel={t("login.show_password")}
                    hideLabel={t("login.hide_password")}
                  />
                </Field>
              )}
            </form.Field>
            <form.Subscribe selector={(s) => s.isSubmitting}>
              {(submitting) => (
                <div data-lock-on className="mt-6">
                  <Button type="submit" className="w-full" disabled={submitting}>
                    {submitting && <LoaderIcon data-icon="inline-start" className="animate-spin" />}
                    <T k={submitting ? "login.signing_in" : "sign_in"} />
                  </Button>
                </div>
              )}
            </form.Subscribe>
          </form>
        </LockOn>
      </Row>

      <Row>
        <p className="px-8 py-5 text-[13px] text-muted-foreground">
          <T k="login.accounts_note" />
        </p>
      </Row>

      <div className="-mx-4 flex flex-1 border-t border-border/80 px-4">
        <div className={cn(COLUMN, "min-h-16 border-dashed")} />
      </div>

      <footer className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-4 font-mono text-xs text-muted-foreground">
        <span>{__BUILD__}</span>
        <ClubClock />
      </footer>
    </main>
  );
}

type FieldApi = {
  name: string;
  state: { value: string; meta: { errors: unknown[] } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
};

/** The props every login input takes from its form field. */
const inputProps = (field: FieldApi) => ({
  id: field.name,
  name: field.name,
  "aria-invalid": field.state.meta.errors.length > 0 || undefined,
  className: "h-9 text-sm md:text-sm",
  value: field.state.value,
  onBlur: field.handleBlur,
  onChange: (e: ChangeEvent<HTMLInputElement>) => field.handleChange(e.target.value),
});

/** A labelled input and its validation messages, which are message keys from the schema. */
function Field({
  id,
  label,
  errors,
  children,
}: {
  id: string;
  label: ReactNode;
  errors: ({ message: string } | undefined)[];
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-[13px]">
        {label}
      </Label>
      <div data-lock-on>{children}</div>
      {errors.map(
        (error) =>
          error && (
            <p key={error.message} className="text-[13px] text-destructive">
              <ServerText message={error.message} />
            </p>
          )
      )}
    </div>
  );
}

/** One band of the page: a rule across the whole width, with the column's cell in the middle. */
function Row({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 border-t border-border/80 px-4">
      <div className={cn(COLUMN, "relative")}>{children}</div>
    </div>
  );
}

type Box = { x: number; y: number; width: number; height: number };

const PAD = 6;

/**
 * The attendance camera's brackets, here locking onto the field or button that has focus. With nothing focused they
 * frame the whole form. Targets are the `[data-lock-on]` elements inside.
 */
function LockOn({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    const root = frame.current;
    if (!root) return;
    const measure = () => {
      if (!target) return setBox(null);
      const outer = root.getBoundingClientRect();
      const inner = target.getBoundingClientRect();
      setBox({
        x: inner.left - outer.left,
        y: inner.top - outer.top,
        width: inner.width,
        height: inner.height,
      });
    };
    measure();
    // Error lines and window resizes move the fields, so follow the form's size.
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [target]);

  return (
    <div
      ref={frame}
      className="relative"
      onFocus={(e) => setTarget((e.target as Element).closest<HTMLElement>("[data-lock-on]"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTarget(null);
      }}
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 transition-[translate,width,height] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
        style={
          box
            ? {
                translate: `${box.x - PAD}px ${box.y - PAD}px`,
                width: box.width + PAD * 2,
                height: box.height + PAD * 2,
              }
            : { translate: "0 0", width: "100%", height: "100%" }
        }
      >
        <span className="absolute inset-0 animate-[lock-on_700ms_cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:animate-none">
          <Brackets
            className={cn(
              "-m-px size-2.5 transition-colors duration-300",
              box ? "border-brand" : "border-foreground/60"
            )}
          />
        </span>
      </span>
    </div>
  );
}

/** The time on the club's clock, ticking each second. */
function ClubClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span>
      <T k="login.club_time" />{" "}
      <time dateTime={now.toISOString()} className="text-foreground tabular-nums">
        {now.toLocaleTimeString("vi-VN", { timeZone: CLUB_TIME_ZONE, hour12: false })}
      </time>
    </span>
  );
}
