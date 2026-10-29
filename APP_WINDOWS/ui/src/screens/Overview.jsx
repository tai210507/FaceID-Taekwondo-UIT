import { Activity, ArrowUpRight, Camera, Check, ChevronRight, FileSpreadsheet, ExternalLink, ScanFace, Sparkles, UserPlus, Users, Wifi, X } from "lucide-react";
import { Button, Panel, classNames } from "../components/ui.jsx";

export function Overview({ state, frame, working, onStart, onStop, onCapture, onRegister, onOpenPeople, onOpenSheet }) {
  const running = Boolean(state.cameraMode);
  const newestLogs = state.logs.slice(0, 5);
  return (
    <div className="mt-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Xin chào, <span className="font-semibold text-ink">{state.email?.split("@")[0]}</span></p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">Sẵn sàng cho buổi tập?</h2>
        </div>
        <div className={classNames("inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold", running ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>
          <span className={classNames("h-2 w-2 rounded-full", running ? "pulse-dot bg-emerald-500" : "bg-slate-400")} />
          {state.cameraStatus || "Sẵn sàng"}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.8fr)]">
        <div className="space-y-5">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-ocean"><Camera size={18} /></span>
              <div>
                <h3 className="text-sm font-bold text-ink">Camera điểm danh</h3>
                <p className="mt-0.5 text-xs text-slate-400">{running ? "Camera đang truyền hình ảnh trực tiếp" : "Xem trước sẽ hiển thị sau khi bắt đầu"}</p>
              </div>
            </div>
            <div className="hidden items-center gap-1.5 text-xs font-semibold text-slate-500 sm:flex"><Wifi size={14} /> Camera {state.cameraIndex ?? 0}</div>
          </div>
          <div className="relative mx-4 mt-4 aspect-video overflow-hidden rounded-xl bg-[#081a2b]">
            {frame ? (
              <img src={frame} alt="Hình ảnh camera điểm danh" className="h-full w-full object-contain" />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_#193e5d_0%,_#081a2b_68%)] text-center">
                <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/5 text-blue-200"><Camera size={29} strokeWidth={1.5} /></div>
                <p className="mt-4 text-sm font-semibold text-white">{running ? "Đang khởi tạo camera..." : "Camera đang tắt"}</p>
                <p className="mt-1.5 text-xs text-slate-400">Nhấn bắt đầu để nhận diện khuôn mặt</p>
              </div>
            )}
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-black/45 px-2.5 py-1.5 text-xs font-bold tracking-wide text-white backdrop-blur">
              <span className={classNames("h-1.5 w-1.5 rounded-full", running ? "bg-rose-400" : "bg-slate-400")} /> {running ? "LIVE" : "PREVIEW"}
            </div>
            {state.cameraMode === "register" && (
              <div className="absolute right-3 top-3 rounded-lg bg-black/45 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur">Mẫu {state.captureCount || 0}/5</div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-2">
            <div>
              <p className="text-sm font-bold text-ink">{state.cameraMode === "register" ? "Đang thu thập mẫu Face ID" : running ? "Đang nhận diện người tập" : "Sẵn sàng điểm danh"}</p>
              <p className="mt-1 text-xs text-slate-400">{state.cameraMode === "register" ? "Nhìn thẳng camera, sau đó đổi nhẹ góc mặt mỗi lần chụp." : "Hệ thống tự động ghi nhận khi xác thực được khuôn mặt."}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {state.cameraMode === "register" && <Button icon={Camera} variant="soft" onClick={onCapture} disabled={working}>Chụp mẫu ({state.captureCount || 0}/5)</Button>}
              {running
                ? <Button icon={X} variant="danger" onClick={onStop} disabled={working}>Dừng camera</Button>
                : <Button icon={Camera} onClick={onStart} disabled={working || !state.modelsReady}>Bắt đầu điểm danh</Button>}
            </div>
          </div>
          {!state.modelsReady && <div className="mx-5 mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Đang chuẩn bị model AI. Bạn có thể tải hoặc kiểm tra trạng thái trong Cloud & cài đặt.</div>}
        </Panel>
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-ink">Hoạt động gần đây</h3>
              <p className="mt-1 text-xs text-slate-500">Cập nhật trực tiếp từ ứng dụng</p>
            </div>
            <Activity size={17} className="text-slate-500" />
          </div>
          <ActivityList logs={newestLogs} />
        </section>
        </div>

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Face ID đã đăng ký" value={state.people.length} icon={ScanFace} tone="blue" />
            <StatCard label="Google Sheet" value={state.sheet?.tab || "Chưa kết nối"} icon={FileSpreadsheet} tone="green" small />
          </div>
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">Truy cập nhanh</h3>
                <p className="mt-1 text-xs text-slate-400">Quản lý danh sách và kết nối</p>
              </div>
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-slate-50 text-slate-500"><Sparkles size={17} /></div>
            </div>
            <div className="mt-4 space-y-2">
              <QuickAction icon={UserPlus} title="Đăng ký Face ID" detail="Thu thập 5 mẫu khuôn mặt" onClick={onRegister} disabled={!state.isManager || running} />
              <QuickAction icon={Users} title="Quản lý người tập" detail={`${state.people.length} hồ sơ đã đồng bộ`} onClick={onOpenPeople} />
              <QuickAction icon={ExternalLink} title="Mở Google Sheet" detail={state.sheet?.tab || "Kiểm tra kết nối Cloud"} onClick={onOpenSheet} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, tone, small = false }) {
  const color = tone === "green" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700";
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <div className={classNames("grid h-9 w-9 place-items-center rounded-xl", color)}><Icon size={17} /></div>
        <ArrowUpRight size={15} className="text-slate-300" />
      </div>
      <p className={classNames("mt-3 truncate font-extrabold text-ink", small ? "text-lg" : "text-2xl")}>{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500">{label}</p>
    </Panel>
  );
}

export function QuickAction({ icon: Icon, title, detail, onClick, disabled }) {
  return (
    <button disabled={disabled} onClick={onClick} className="group flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 transition group-hover:bg-blue-50 group-hover:text-ocean"><Icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold text-slate-700">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">{detail}</span>
      </span>
      <ChevronRight size={15} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-ocean" />
    </button>
  );
}

export function ActivityList({ logs }) {
  if (!logs.length) return <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-xs text-slate-400">Chưa có hoạt động nào.</p>;
  return (
    <div className="space-y-3">
      {logs.map((entry, index) => (
        <div key={`${entry.time}-${index}`} className="flex gap-2.5">
          <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Check size={11} /></span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-xs leading-5 text-slate-600">{entry.message}</p>
            <p className="mt-0.5 text-xs text-slate-500">{entry.time}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
