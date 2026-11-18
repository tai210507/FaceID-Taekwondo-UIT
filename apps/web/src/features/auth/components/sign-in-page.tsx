import { useForm } from "@tanstack/react-form";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { PasswordInput } from "@workspace/ui/components/password-input";
import { cn } from "@workspace/ui/lib/utils";
import { LoaderIcon } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import z from "zod";

import BrandMark from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignInClock } from "@/features/auth/components/sign-in-clock";
import { SignInLockOn } from "@/features/auth/components/sign-in-lock-on";
import { ServerText } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { signInWithUsername, useConvexAuth } from "@/services/auth/hooks";

const schema = z.object({
  username: z.string().trim().min(1, "login.username_required"),
  password: z.string().min(1, "login.password_required"),
});

/** The column every row shares, so its side borders run as two unbroken rails down the page. */
const COLUMN = "mx-auto w-full max-w-lg border-x border-border/80";

/** The sign-in screen. A signed-in visitor goes straight to the app. */
export function SignInPage() {
  const { isAuthenticated } = useConvexAuth();
  const navigate = useNavigate();
  const t = useTranslations("general");
  const form = useForm({
    defaultValues: { username: "", password: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const { error } = await signInWithUsername(value);
      if (error) {
        toast.error(
          error.status === 401 ? (
            <T k="login.wrong_credentials" />
          ) : (
            <ServerText message={error.message || error.statusText} />
          )
        );
      } else navigate({ to: "/" });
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

      <SignInRow>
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
      </SignInRow>

      <SignInRow>
        <SignInLockOn>
          <form
            className="space-y-4 px-8 py-8"
            onSubmit={(e) => {
              e.preventDefault();
              form.handleSubmit();
            }}
          >
            <form.Field name="username">
              {(field) => (
                <SignInField
                  id="username"
                  label={<T k="username" />}
                  errors={field.state.meta.errors}
                >
                  <Input
                    {...inputProps(field)}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                  />
                </SignInField>
              )}
            </form.Field>
            <form.Field name="password">
              {(field) => (
                <SignInField
                  id="password"
                  label={<T k="password" />}
                  errors={field.state.meta.errors}
                >
                  <PasswordInput
                    {...inputProps(field)}
                    autoComplete="current-password"
                    showLabel={t("login.show_password")}
                    hideLabel={t("login.hide_password")}
                  />
                </SignInField>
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
        </SignInLockOn>
      </SignInRow>

      <SignInRow>
        <p className="px-8 py-5 text-[13px] text-muted-foreground">
          <T k="login.accounts_note" />
        </p>
      </SignInRow>

      <div className="-mx-4 flex flex-1 border-t border-border/80 px-4">
        <div className={cn(COLUMN, "min-h-16 border-dashed")} />
      </div>

      <footer className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-4 font-mono text-xs text-muted-foreground">
        <span>{__BUILD__}</span>
        <SignInClock />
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
function SignInField({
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
function SignInRow({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 border-t border-border/80 px-4">
      <div className={cn(COLUMN, "relative")}>{children}</div>
    </div>
  );
}
