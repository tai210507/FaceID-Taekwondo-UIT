import { Navigate, useNavigate } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { CircleAlertIcon, LoaderIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import BrandMark from "@/components/brand";
import { useAppForm } from "@/components/form/hooks";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignInClock } from "@/features/auth/components/sign-in-clock";
import { SignInLockOn } from "@/features/auth/components/sign-in-lock-on";
import { LoginSchema, type LoginValues } from "@/features/auth/lib/validations";
import { ServerText } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { signInWithUsername, useConvexAuth } from "@/services/auth/hooks";

/** The column every row shares, so its side borders run as two unbroken rails down the page. */
const COLUMN = "mx-auto w-full max-w-lg border-x border-border/80";

const INPUT = "h-9 text-sm md:text-sm";

/** The sign-in screen. A signed-in visitor goes straight to the app. */
export function SignInPage() {
  const { isAuthenticated } = useConvexAuth();
  const navigate = useNavigate();
  const t = useTranslations("general");
  const [error, setError] = useState<ReactNode>(null);
  const form = useAppForm({
    defaultValues: { username: "", password: "" } satisfies LoginValues,
    validators: { onChange: LoginSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      const { error } = await signInWithUsername(value);

      if (!error) return navigate({ to: "/" });

      setError(
        error.status === 401 ? (
          <T k="login.wrong_credentials" />
        ) : (
          <ServerText message={error.message || error.statusText} />
        )
      );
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
            <form.AppField name="username">
              {(field) => (
                <field.Input
                  label={<T k="username" />}
                  className={INPUT}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                />
              )}
            </form.AppField>
            <form.AppField name="password">
              {(field) => (
                <field.PasswordInput
                  label={<T k="password" />}
                  className={INPUT}
                  autoComplete="current-password"
                  showLabel={t("login.show_password")}
                  hideLabel={t("login.hide_password")}
                />
              )}
            </form.AppField>
            {error && (
              <Alert variant="destructive" className="bg-destructive/10 border-destructive">
                <CircleAlertIcon />
                <AlertTitle>
                  <T k="login.error_title" />
                </AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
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

/** One band of the page: a rule across the whole width, with the column's cell in the middle. */
function SignInRow({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 border-t border-border/80 px-4">
      <div className={cn(COLUMN, "relative")}>{children}</div>
    </div>
  );
}
