import { AlertCircle, CircleHelp, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Brand, Button, Field } from "../components/ui.jsx";

export function LoginScreen({ email, emailSuggestions, password, onEmail, onRememberEmail, onPassword, onSubmit, error, progress, busy }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-6 py-10">
      <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-100/70 blur-3xl" />
      <div className="absolute -bottom-28 right-0 h-96 w-96 rounded-full bg-blue-100/70 blur-3xl" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-2xl shadow-slate-300/50 md:grid-cols-[1.05fr_.95fr]">
        <div className="relative hidden min-h-[570px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#082e5c] via-[#0868a9] to-[#10b9c9] p-10 text-white md:flex">
          <div className="absolute -right-20 top-32 h-72 w-72 rounded-full border border-white/15" />
          <div className="absolute -right-6 top-40 h-52 w-52 rounded-full border border-white/15" />
          <Brand inverse />
          <div className="relative">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-cyan-100"><Sparkles size={14} /> Nhận diện thông minh</p>
            <h1 className="max-w-sm text-4xl font-bold leading-tight">Điểm danh tập luyện, chính xác và nhanh chóng.</h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-blue-100">Đăng nhập bằng tài khoản do quản trị viên cấp để đồng bộ Face ID và kết nối Google Sheets.</p>
          </div>
          <p className="text-xs text-blue-100/80">Taekwondo UIT · Hệ thống điểm danh nội bộ</p>
        </div>
        <div className="flex min-h-[570px] flex-col justify-center px-7 py-10 sm:px-12">
          <div className="mb-8 flex items-center gap-3 md:hidden"><Brand compact /></div>
          <span className="mb-3 text-xs font-bold uppercase tracking-[.16em] text-ocean">Chào mừng trở lại</span>
          <h2 className="text-3xl font-extrabold tracking-tight text-ink">Đăng nhập</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">Sử dụng thông tin đăng nhập được quản trị viên cấp.</p>
          <form onSubmit={onSubmit} className="mt-8 space-y-5">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Email</span>
              <input
                type="email"
                autoComplete="email"
                list="saved-email-suggestions"
                value={email}
                onChange={(event) => onEmail(event.target.value)}
                onBlur={(event) => { if (event.currentTarget.validity.valid) onRememberEmail(email); }}
                placeholder="you@example.com"
                required
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
              />
              <datalist id="saved-email-suggestions">
                {emailSuggestions.map((savedEmail) => <option key={savedEmail} value={savedEmail} />)}
              </datalist>
            </label>
            <Field label="Mật khẩu" type="password" autoComplete="current-password" value={password} onChange={(event) => onPassword(event.target.value)} placeholder="Nhập mật khẩu" required />
            {error && <div className="flex gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm leading-5 text-rose-700"><AlertCircle className="mt-0.5 shrink-0" size={16} />{error}</div>}
            {progress && !error && <div className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle size={15} className="animate-spin text-ocean" />{progress}</div>}
            <Button type="submit" className="h-12 w-full" disabled={busy} icon={busy ? LoaderCircle : ShieldCheck}>
              {busy ? "Đang đăng nhập và đồng bộ..." : "Đăng nhập và đồng bộ"}
            </Button>
          </form>
          <div className="mt-8 flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 text-xs leading-5 text-slate-500">
            <CircleHelp className="mt-0.5 shrink-0 text-slate-400" size={16} />
            <span>Không có tài khoản? Liên hệ quản trị viên CLB để được cấp quyền. Mật khẩu chỉ dùng trong phiên đăng nhập hiện tại.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
