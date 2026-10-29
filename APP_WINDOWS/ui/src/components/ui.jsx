import { AlertCircle, CheckCircle2, ChevronRight, X } from "lucide-react";

export function classNames(...values) {
  return values.filter(Boolean).join(" ");
}

export function Panel({ children, className = "", id }) {
  return (
    <section id={id} className={classNames("rounded-2xl border border-slate-200/80 bg-white shadow-card", className)}>
      {children}
    </section>
  );
}

export function Button({
  children,
  icon: Icon,
  variant = "primary",
  className = "",
  disabled = false,
  ...props
}) {
  const style = {
    primary: "bg-ocean text-white shadow-sm shadow-blue-900/10 hover:bg-blue-700",
    secondary: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
    soft: "bg-blue-50 text-blue-700 hover:bg-blue-100",
    danger: "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50",
    dark: "bg-slate-900 text-white hover:bg-slate-800",
  }[variant];
  return (
    <button
      className={classNames(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-45",
        style,
        className,
      )}
      disabled={disabled}
      {...props}
    >
      {Icon && <Icon size={16} strokeWidth={2.2} />}
      {children}
    </button>
  );
}

export function Field({ label, className = "", ...props }) {
  return (
    <label className={classNames("block", className)}>
      {label && <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>}
      <input
        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
        {...props}
      />
    </label>
  );
}

export function Modal({ title, subtitle, onClose, children, width = "max-w-lg" }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-6 backdrop-blur-sm">
      <div className={classNames("w-full overflow-hidden rounded-2xl bg-white shadow-2xl", width)}>
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-bold text-ink">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng"
            >
              <X size={18} />
            </button>
          )}
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function Brand({ compact = false, inverse = false }) {
  return (
    <div className="flex items-center gap-3">
      <img src="./taekwondo_uit_logo.png" alt="Logo Taekwondo UIT" className={classNames("shrink-0 rounded-full object-contain", compact ? "h-12 w-12" : "h-14 w-14")} />
      <div>
        <p className={classNames("text-lg font-extrabold tracking-tight", inverse ? "text-white" : "text-ocean")}>FACE ID</p>
        <p className={classNames("mt-0.5 text-xs font-bold uppercase tracking-[.13em]", inverse ? "text-blue-100" : "text-slate-600")}>Taekwondo UIT</p>
      </div>
    </div>
  );
}

export function NavButton({ active, onClick, icon: Icon, children }) {
  return (
    <button
      onClick={onClick}
      className={classNames(
        "flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-semibold transition",
        active ? "bg-blue-50 text-ocean" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
      )}
    >
      <Icon size={17} />
      {children}
      {active && <ChevronRight className="ml-auto" size={15} />}
    </button>
  );
}

export function Toast({ toast, onClose }) {
  const isError = toast.tone === "error";
  return (
    <div className={classNames("fixed bottom-5 right-5 z-[70] flex max-w-[min(460px,calc(100vw-40px))] items-start gap-3 rounded-xl border p-4 shadow-xl", isError ? "border-rose-200 bg-white text-rose-700" : "border-emerald-200 bg-white text-emerald-800")}>
      {isError ? <AlertCircle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
      <p className="text-sm leading-5">{toast.message}</p>
      <button onClick={onClose} className="ml-2 text-slate-400 hover:text-slate-700" aria-label="Đóng thông báo"><X size={15} /></button>
    </div>
  );
}
