import { useForm } from "@tanstack/react-form";
import { Navigate, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@tku-face-id/ui/components/button";
import { Input } from "@tku-face-id/ui/components/input";
import { Label } from "@tku-face-id/ui/components/label";
import { useConvexAuth } from "convex/react";
import { toast } from "sonner";
import z from "zod";

import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute("/login")({ component: LoginPage });

const schema = z.object({
  email: z.email("Email không hợp lệ."),
  password: z.string().min(1, "Nhập mật khẩu."),
});

function LoginPage() {
  const { isAuthenticated } = useConvexAuth();
  const navigate = useNavigate();
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.signIn.email(value);
      if (error)
        toast.error(
          error.status === 401 ? "Sai email hoặc mật khẩu." : error.message || error.statusText,
        );
      else navigate({ to: "/" });
    },
  });

  if (isAuthenticated) return <Navigate to="/" />;

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <div className="flex items-center gap-3 font-semibold">
          <img src="/logo.png" alt="" className="size-10 rounded-full bg-white" />
          CLB Taekwondo UIT
        </div>
        <div className="space-y-3">
          <h1 className="max-w-sm text-4xl font-bold leading-tight">
            Điểm danh tập luyện, chính xác và nhanh chóng.
          </h1>
          <p className="max-w-sm text-primary-foreground/80">
            Nhận diện khuôn mặt và ghi thẳng vào Google Sheet của CLB.
          </p>
        </div>
        <p className="text-sm text-primary-foreground/60">Tài khoản do quản lý CLB cấp.</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <form
          className="w-full max-w-sm space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <div className="space-y-1">
            <h2 className="text-3xl font-bold tracking-tight">Đăng nhập</h2>
            <p className="text-sm text-muted-foreground">
              Dùng tài khoản quản lý hoặc điểm danh của CLB.
            </p>
          </div>
          {(["email", "password"] as const).map((name) => (
            <form.Field key={name} name={name}>
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={name}>{name === "email" ? "Email" : "Mật khẩu"}</Label>
                  <Input
                    id={name}
                    name={name}
                    type={name}
                    autoComplete={name === "email" ? "username" : "current-password"}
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
      </section>
    </main>
  );
}
