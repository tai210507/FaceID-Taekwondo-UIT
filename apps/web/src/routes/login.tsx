import { useForm } from "@tanstack/react-form";
import { Navigate, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@tku-face-id/ui/components/button";
import { Input } from "@tku-face-id/ui/components/input";
import { Label } from "@tku-face-id/ui/components/label";
import { PasswordInput } from "@tku-face-id/ui/components/password-input";
import { useConvexAuth } from "convex/react";
import { toast } from "sonner";
import z from "zod";

import { Panel } from "@/components/panel";
import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute("/login")({ component: LoginPage });

const schema = z.object({
  username: z.string().trim().min(1, "Nhập tên đăng nhập."),
  password: z.string().min(1, "Nhập mật khẩu."),
});

function LoginPage() {
  const { isAuthenticated } = useConvexAuth();
  const navigate = useNavigate();
  const form = useForm({
    defaultValues: { username: "", password: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.signIn.username(value);
      if (error)
        toast.error(
          error.status === 401 ? "Sai tên đăng nhập hoặc mật khẩu." : error.message || error.statusText,
        );
      else navigate({ to: "/" });
    },
  });

  if (isAuthenticated) return <Navigate to="/" />;

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <section className="hidden flex-col justify-between border-r bg-card p-10 lg:flex">
        <div className="flex items-center gap-3 text-sm font-medium">
          <img src="/logo.png" alt="" className="size-9 rounded-full bg-white" />
          CLB Taekwondo UIT
        </div>
        <div className="space-y-3">
          <h1 className="max-w-md text-3xl font-semibold tracking-tight">
            Điểm danh buổi tập bằng Face&nbsp;ID
          </h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            Nhận diện khuôn mặt ngay trên máy và ghi thẳng vào Google Sheet của CLB.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Tài khoản do quản lý CLB cấp.</p>
      </section>
      <section className="flex flex-col items-center justify-center gap-8 p-6">
        <div className="flex items-center gap-3 text-sm font-medium lg:hidden">
          <img src="/logo.png" alt="" className="size-9 rounded-full bg-white" />
          CLB Taekwondo UIT
        </div>
        <Panel className="w-full max-w-sm p-6">
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              form.handleSubmit();
            }}
          >
            <div className="space-y-1">
              <h2 className="text-xl font-semibold tracking-tight">Đăng nhập</h2>
              <p className="text-sm text-muted-foreground">
                Dùng tài khoản quản lý hoặc điểm danh của CLB.
              </p>
            </div>
            {(
              [
                ["username", Input],
                ["password", PasswordInput],
              ] as const
            ).map(([name, Control]) => (
              <form.Field key={name} name={name}>
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={name}>{name === "username" ? "Tên đăng nhập" : "Mật khẩu"}</Label>
                    <Control
                      id={name}
                      name={name}
                      autoComplete={name === "username" ? "username" : "current-password"}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                    {field.state.meta.errors.map((error) => (
                      <p key={error?.message} className="text-sm text-destructive">
                        {error?.message}
                      </p>
                    ))}
                  </div>
                )}
              </form.Field>
            ))}
            <form.Subscribe selector={(s) => s.isSubmitting}>
              {(submitting) => (
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
                </Button>
              )}
            </form.Subscribe>
          </form>
        </Panel>
      </section>
    </main>
  );
}
