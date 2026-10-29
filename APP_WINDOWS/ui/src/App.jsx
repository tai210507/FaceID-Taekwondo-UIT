import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Cloud,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  Fingerprint,
  LoaderCircle,
  LogOut,
  MonitorCog,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from "lucide-react";

const initialState = {
  authenticated: false,
  people: [],
  logs: [],
  cameraStatus: "Sẵn sàng",
};

function bridge() {
  const api = window.pywebview?.api;
  if (!api) throw new Error("Kết nối giao diện Python chưa sẵn sàng.");
  return api;
}

function classNames(...values) {
  return values.filter(Boolean).join(" ");
}

function Panel({ children, className = "" }) {
  return (
    <section className={classNames("rounded-2xl border border-slate-200/80 bg-white shadow-card", className)}>
      {children}
    </section>
  );
}

function Button({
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

function Field({ label, className = "", ...props }) {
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

function Modal({ title, subtitle, onClose, children, width = "max-w-lg" }) {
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

function App() {
  const [state, setState] = useState(initialState);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState("overview");
  const [toast, setToast] = useState(null);
  const [loginError, setLoginError] = useState("");
  const [loginProgress, setLoginProgress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [working, setWorking] = useState(false);
  const [frame, setFrame] = useState(null);
  const [registerModal, setRegisterModal] = useState(false);
  const [registerId, setRegisterId] = useState("");
  const [registerName, setRegisterName] = useState("");
  const [consent, setConsent] = useState(false);
  const [search, setSearch] = useState("");
  const [quickId, setQuickId] = useState("");
  const [quickName, setQuickName] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [sheetModal, setSheetModal] = useState(false);
  const [sheetLink, setSheetLink] = useState("");
  const [sheetTab, setSheetTab] = useState("HKI");
  const [sheetPreview, setSheetPreview] = useState(null);
  const [sheetError, setSheetError] = useState("");
  const [pendingSheetPlan, setPendingSheetPlan] = useState(null);
  const eventCursor = useRef(0);
  const frameCursor = useRef(0);
  const toastTimer = useRef(null);
  const statePollFailed = useRef(false);
  const eventPollFailed = useRef(false);
  const framePollFailed = useRef(false);

  const refreshState = useCallback(async () => {
    const snapshot = await bridge().get_state();
    setState(snapshot);
    setReady(true);
    if (!snapshot.authenticated) setFrame(null);
  }, []);

  const notify = useCallback((message, tone = "success") => {
    setToast({ message, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const pollState = useCallback(async () => {
    try {
      await refreshState();
      statePollFailed.current = false;
    } catch (error) {
      if (!statePollFailed.current) notify(error?.message || String(error), "error");
      statePollFailed.current = true;
    }
  }, [notify, refreshState]);

  const perform = useCallback(
    async (method, ...args) => {
      setWorking(true);
      try {
        const result = await bridge()[method](...args);
        await refreshState();
        return result;
      } catch (error) {
        notify(error?.message || String(error), "error");
        return undefined;
      } finally {
        setWorking(false);
      }
    },
    [notify, refreshState],
  );

  useEffect(() => {
    let active = true;
    let stateTimer;
    let eventTimer;
    const attach = () => {
      if (!active || !window.pywebview?.api || stateTimer) return;
      setReady(true);
      pollState();
      stateTimer = window.setInterval(() => {
        pollState();
      }, 900);
      eventTimer = window.setInterval(async () => {
        try {
          const events = await bridge().poll_events(eventCursor.current);
          eventPollFailed.current = false;
          for (const event of events) {
            eventCursor.current = Math.max(eventCursor.current, event.id);
            if (event.type === "error") notify(event.data[0], "error");
            if (event.type === "cloud_issue") notify(`Cloud chưa đồng bộ: ${event.data[0]}`, "error");
            if (event.type === "login_progress") setLoginProgress(event.data[0] || "");
            if (event.type === "auth_required") {
              setState((current) => ({ ...current, authenticated: false }));
              notify("Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.", "error");
            }
            if (event.type === "logged_out") setLoginError("");
            if (event.type === "sync_plan") {
              const [studentId, name, planState, row, origin] = event.data;
              if (planState === "already") {
                notify(`${name} (${studentId}) đã có trên Google Sheet, hàng ${row}.`);
              } else {
                setPendingSheetPlan({ studentId, name, row, origin });
              }
            }
            if (event.type === "sync_result") {
              const [, name, result, row] = event.data;
              notify(`${name}: ${result === "added" ? `đã thêm vào hàng ${row}` : `đã có ở hàng ${row}`}.`);
            }
            if (event.type === "sync_error") notify(event.data[0], "error");
            if (event.type === "registered") {
              notify(`Đã đăng ký Face ID cho ${event.data[1]}.`);
            }
            if (event.type === "cloud_changed") {
              notify(`Đã đồng bộ ${event.data[0]} Face ID từ Cloud.`);
            }
          }
        } catch (error) {
          if (!eventPollFailed.current) notify(error?.message || String(error), "error");
          eventPollFailed.current = true;
        }
      }, 350);
    };
    attach();
    window.addEventListener("pywebviewready", attach);
    return () => {
      active = false;
      window.removeEventListener("pywebviewready", attach);
      window.clearInterval(stateTimer);
      window.clearInterval(eventTimer);
      window.clearTimeout(toastTimer.current);
    };
  }, [notify, pollState]);

  useEffect(() => {
    if (!state.cameraMode) {
      setFrame(null);
      frameCursor.current = 0;
      return undefined;
    }
    const timer = window.setInterval(async () => {
      try {
        const result = await bridge().get_frame(frameCursor.current);
        framePollFailed.current = false;
        if (result.data) {
          frameCursor.current = result.sequence;
          setFrame(result.data);
        }
      } catch (error) {
        if (!framePollFailed.current) notify(error?.message || String(error), "error");
        framePollFailed.current = true;
      }
    }, 110);
    return () => window.clearInterval(timer);
  }, [notify, state.cameraMode]);

  async function submitLogin(event) {
    event.preventDefault();
    setLoginError("");
    setLoginProgress("Đang kết nối Cloud...");
    setWorking(true);
    try {
      await bridge().login(email, password);
      setPassword("");
      setLoginProgress("");
      await refreshState();
      notify("Đăng nhập và đồng bộ Face ID thành công.");
    } catch (error) {
      setLoginError(error?.message || String(error));
    } finally {
      setWorking(false);
    }
  }

  async function startRegistration(event) {
    event.preventDefault();
    const exists = state.people.some((person) => person.id === registerId.trim());
    if (exists && !window.confirm("Mã này đã có Face ID. Chụp lại 5 mẫu mới và thay mẫu cũ?")) return;
    const started = await perform("start_registration", registerId, registerName, consent, exists);
    if (!started) return;
    setRegisterModal(false);
    setConsent(false);
  }

  async function addSheetPerson(event) {
    event.preventDefault();
    const added = await perform("sync_person_from_form", quickId, quickName);
    if (!added) return;
    setQuickId("");
    setQuickName("");
  }

  async function previewNewSheet(event) {
    event.preventDefault();
    setSheetError("");
    setSheetPreview(null);
    const preview = await perform("preview_sheet", sheetLink, sheetTab);
    if (preview) setSheetPreview(preview);
  }

  async function confirmSheetChange() {
    if (!window.confirm("Mọi laptop sẽ ghi điểm danh vào Google Sheet mới. Xác nhận chuyển Sheet?")) return;
    const changed = await perform("commit_sheet_switch");
    if (!changed) return;
    setSheetPreview(null);
    setSheetModal(false);
    notify("Google Sheet dùng chung đã được cập nhật.");
  }

  async function logout() {
    if (state.cameraMode && !window.confirm("Dừng camera và đăng xuất?")) return;
    if (state.cameraMode) {
      const stopped = await perform("stop_camera");
      if (!stopped) return;
      try {
        for (let attempt = 0; attempt < 30; attempt += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 200));
          const snapshot = await bridge().get_state();
          setState(snapshot);
          if (!snapshot.cameraMode) break;
        }
      } catch (error) {
        notify(error?.message || String(error), "error");
        return;
      }
    }
    await perform("logout");
  }

  const visiblePeople = state.people.filter((person) => {
    const query = search.trim().toLocaleLowerCase();
    return !query || person.id.toLocaleLowerCase().includes(query) || person.name.toLocaleLowerCase().includes(query);
  });

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-5 shadow-card">
          <LoaderCircle className="animate-spin text-ocean" size={20} />
          <span className="text-sm font-medium">Đang khởi tạo ứng dụng...</span>
        </div>
      </div>
    );
  }

  if (!state.authenticated) {
    return (
      <>
        <LoginScreen
          email={email}
          password={password}
          onEmail={setEmail}
          onPassword={setPassword}
          onSubmit={submitLogin}
          error={loginError}
          progress={loginProgress}
          busy={working || state.loginBusy}
        />
        {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
      </>
    );
  }

  return (
    <div className="min-h-screen text-ink">
      <div className="mx-auto flex min-h-screen max-w-[1680px]">
        <aside className="hidden w-[228px] shrink-0 border-r border-slate-200/80 bg-white/70 px-4 py-6 lg:flex lg:flex-col">
          <Brand inverse />
          <div className="mt-10 px-2 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Không gian làm việc</div>
          <nav className="mt-3 space-y-1">
            <NavButton active={page === "overview"} onClick={() => setPage("overview")} icon={Activity}>Điểm danh</NavButton>
            <NavButton active={page === "people"} onClick={() => setPage("people")} icon={Users}>Face ID</NavButton>
            <NavButton active={page === "settings"} onClick={() => setPage("settings")} icon={Settings2}>Cloud & cài đặt</NavButton>
          </nav>
          <div className="mt-auto rounded-2xl bg-[#f0f7ff] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-ink"><ShieldCheck size={17} className="text-ocean" /> Dữ liệu an toàn</div>
            <p className="mt-2 text-xs leading-5 text-slate-500">Mẫu khuôn mặt được mã hóa trên thiết bị và đồng bộ theo quyền tài khoản.</p>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-5 pb-10 pt-5 md:px-8 lg:px-10">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
            <div className="lg:hidden"><Brand compact /></div>
            <div className="hidden lg:block">
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Taekwondo UIT · Face ID</p>
              <h1 className="mt-1 text-xl font-bold text-ink">{pageTitle(page)}</h1>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 sm:flex">
                <CalendarDays size={14} className="text-slate-400" /> {state.date || "Hôm nay"} <span className="text-slate-300">·</span> {state.time || "--:--"}
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200/70">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-blue-50 text-ocean"><UserPlus size={15} /></span>
                <span className="max-w-[170px] truncate text-xs font-semibold text-slate-700">{state.email}</span>
                <span className="hidden rounded-md bg-emerald-50 px-1.5 py-1 text-[10px] font-bold text-emerald-700 sm:inline">
                  {state.isManager ? "QUẢN LÝ" : "ĐIỂM DANH"}
                </span>
              </div>
              <button onClick={logout} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-rose-50 hover:text-rose-600" title="Đăng xuất">
                <LogOut size={17} />
              </button>
            </div>
          </header>

          <div className="mt-5 flex gap-2 overflow-x-auto lg:hidden">
            <NavButton active={page === "overview"} onClick={() => setPage("overview")} icon={Activity}>Điểm danh</NavButton>
            <NavButton active={page === "people"} onClick={() => setPage("people")} icon={Users}>Face ID</NavButton>
            <NavButton active={page === "settings"} onClick={() => setPage("settings")} icon={Settings2}>Cài đặt</NavButton>
          </div>

          {page === "overview" && (
            <Overview
              state={state}
              frame={frame}
              working={working}
              onStart={() => perform("start_attendance")}
              onStop={() => perform("stop_camera")}
              onCapture={() => perform("capture_face")}
              onRegister={() => setRegisterModal(true)}
              onOpenPeople={() => setPage("people")}
              onOpenSheet={() => perform("open_google_sheet")}
            />
          )}

          {page === "people" && (
            <PeoplePage
              state={state}
              visiblePeople={visiblePeople}
              search={search}
              setSearch={setSearch}
              selectedId={selectedId}
              setSelectedId={setSelectedId}
              quickId={quickId}
              setQuickId={setQuickId}
              quickName={quickName}
              setQuickName={setQuickName}
              onRegister={() => setRegisterModal(true)}
              onAddSheet={addSheetPerson}
              onRefresh={() => perform("refresh_people")}
              onDelete={async (person) => {
                if (window.confirm(`Xóa Face ID của ${person.name} (${person.id})? Dữ liệu trên Sheet sẽ được giữ nguyên.`)) {
                  const removed = await perform("remove_person", person.id);
                  if (removed) setSelectedId("");
                }
              }}
            />
          )}

          {page === "settings" && (
            <SettingsPage
              state={state}
              working={working}
              onSync={() => perform("sync_cloud")}
              onTest={() => perform("test_connection")}
              onDownload={() => perform("download_models")}
              onOpenSheet={() => perform("open_google_sheet")}
              onChangeSheet={() => {
                const current = state.sheet || {};
                setSheetLink(current.spreadsheet_id ? `https://docs.google.com/spreadsheets/d/${current.spreadsheet_id}/edit` : "");
                setSheetTab(current.tab || "HKI");
                setSheetPreview(null);
                setSheetError("");
                setSheetModal(true);
              }}
              onCameraIndex={(index) => perform("set_camera_index", index)}
            />
          )}

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-[11px] text-slate-400">
            <span>Face ID · Taekwondo UIT</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Dữ liệu kết nối trực tiếp với Cloud</span>
          </footer>
        </main>
      </div>

      {registerModal && (
        <Modal title="Đăng ký Face ID" subtitle="Chụp 5 mẫu khuôn mặt để kích hoạt nhận diện." onClose={() => setRegisterModal(false)}>
          <form onSubmit={startRegistration} className="space-y-4">
            <Field label="Mã người tập / MSSV" value={registerId} onChange={(event) => setRegisterId(event.target.value)} placeholder="Ví dụ: 22520001" required />
            <Field label="Họ và tên theo Google Sheet" value={registerName} onChange={(event) => setRegisterName(event.target.value)} placeholder="Nguyễn Văn A" required />
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-sm leading-5 text-slate-600">
              <input type="checkbox" className="mt-1 accent-blue-600" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
              Người đăng ký đã đồng ý lưu và sử dụng mẫu sinh trắc khuôn mặt để điểm danh.
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" type="button" onClick={() => setRegisterModal(false)}>Hủy</Button>
              <Button icon={Camera} type="submit" disabled={!consent || working || !state.isManager}>Bắt đầu chụp mẫu</Button>
            </div>
            {!state.isManager && <p className="text-xs text-rose-600">Chỉ tài khoản quản lý được đăng ký Face ID.</p>}
          </form>
        </Modal>
      )}

      {sheetModal && (
        <Modal title="Đổi Google Sheet" subtitle="Kiểm tra quyền truy cập trước khi cập nhật cấu hình dùng chung trên Cloud." onClose={() => setSheetModal(false)}>
          <form onSubmit={previewNewSheet} className="space-y-4">
            <Field label="Đường dẫn Google Sheet hoặc ID" value={sheetLink} onChange={(event) => { setSheetLink(event.target.value); setSheetPreview(null); }} placeholder="https://docs.google.com/spreadsheets/d/..." required />
            <Field label="Tên tab" value={sheetTab} onChange={(event) => { setSheetTab(event.target.value); setSheetPreview(null); }} placeholder="HKI" required />
            {sheetError && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{sheetError}</p>}
            {sheetPreview && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-emerald-800"><CheckCircle2 size={17} /> Đã kiểm tra thành công</p>
                <p className="mt-2 text-sm text-emerald-900">Tab <b>{sheetPreview.tab}</b> · {sheetPreview.people_count} người tập · {sheetPreview.date_headers} cột ngày</p>
                {sheetPreview.empty_warning && <p className="mt-2 text-xs text-amber-700">Sheet chưa có danh sách người tập. Hãy chuẩn bị MSSV trước khi điểm danh.</p>}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setSheetModal(false)}>Đóng</Button>
              {sheetPreview
                ? <Button icon={Check} type="button" disabled={working} onClick={confirmSheetChange}>Xác nhận đổi Sheet</Button>
                : <Button icon={Search} type="submit" disabled={working}>Kiểm tra Sheet</Button>}
            </div>
          </form>
        </Modal>
      )}

      {pendingSheetPlan && (
        <Modal title="Thêm người vào Google Sheet?" subtitle="Người này chưa có trong danh sách hiện tại." onClose={async () => { await perform("resolve_sheet_add", false); setPendingSheetPlan(null); }}>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-sm font-bold text-ink">{pendingSheetPlan.name} <span className="font-medium text-slate-500">({pendingSheetPlan.studentId})</span></p>
            <p className="mt-1 text-sm text-slate-600">Sẽ thêm vào hàng {pendingSheetPlan.row}, ở cuối danh sách tab hiện tại. Các hàng cũ không bị ghi đè.</p>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={async () => { await perform("resolve_sheet_add", false); setPendingSheetPlan(null); }}>Hủy</Button>
            <Button icon={Plus} onClick={async () => { await perform("resolve_sheet_add", true); setPendingSheetPlan(null); }}>Thêm vào Sheet</Button>
          </div>
        </Modal>
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

function Brand({ compact = false, inverse = false }) {
  return (
    <div className="flex items-center gap-3">
      <img src="./taekwondo_uit_logo.png" alt="Logo Taekwondo UIT" className={classNames("shrink-0 rounded-full object-contain", compact ? "h-10 w-10" : "h-12 w-12")} />
      <div>
        <p className={classNames("text-sm font-extrabold tracking-tight", inverse ? "text-white" : "text-ink")}>FACE ID</p>
        <p className={classNames("mt-0.5 text-[10px] font-bold uppercase tracking-[.13em]", inverse ? "text-blue-100" : "text-slate-400")}>Taekwondo UIT</p>
      </div>
    </div>
  );
}

function NavButton({ active, onClick, icon: Icon, children }) {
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

function LoginScreen({ email, password, onEmail, onPassword, onSubmit, error, progress, busy }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-6 py-10">
      <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-100/70 blur-3xl" />
      <div className="absolute -bottom-28 right-0 h-96 w-96 rounded-full bg-blue-100/70 blur-3xl" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-2xl shadow-slate-300/50 md:grid-cols-[1.05fr_.95fr]">
        <div className="relative hidden min-h-[570px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#082e5c] via-[#0868a9] to-[#10b9c9] p-10 text-white md:flex">
          <div className="absolute -right-20 top-32 h-72 w-72 rounded-full border border-white/15" />
          <div className="absolute -right-6 top-40 h-52 w-52 rounded-full border border-white/15" />
          <Brand />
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
            <Field label="Email" type="email" autoComplete="username" value={email} onChange={(event) => onEmail(event.target.value)} placeholder="you@example.com" required />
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

function pageTitle(page) {
  return { overview: "Tổng quan điểm danh", people: "Quản lý Face ID", settings: "Cloud & cài đặt" }[page];
}

function Overview({ state, frame, working, onStart, onStop, onCapture, onRegister, onOpenPeople, onOpenSheet }) {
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
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-ocean"><Camera size={18} /></span>
              <div>
                <h3 className="text-sm font-bold text-ink">Camera điểm danh</h3>
                <p className="mt-0.5 text-xs text-slate-400">{running ? "Camera đang truyền hình ảnh trực tiếp" : "Xem trước sẽ hiển thị sau khi bắt đầu"}</p>
              </div>
            </div>
            <div className="hidden items-center gap-1.5 text-[11px] font-semibold text-slate-400 sm:flex"><Wifi size={14} /> Camera {state.cameraIndex ?? 0}</div>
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
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-black/45 px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-white backdrop-blur">
              <span className={classNames("h-1.5 w-1.5 rounded-full", running ? "bg-rose-400" : "bg-slate-400")} /> {running ? "LIVE" : "PREVIEW"}
            </div>
            {state.cameraMode === "register" && (
              <div className="absolute right-3 top-3 rounded-lg bg-black/45 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur">Mẫu {state.captureCount || 0}/5</div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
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

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Face ID đã đăng ký" value={state.people.length} icon={Fingerprint} tone="blue" />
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
          <Panel className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink">Hoạt động gần đây</h3>
                <p className="mt-1 text-xs text-slate-400">Cập nhật trực tiếp từ ứng dụng</p>
              </div>
              <Activity size={17} className="text-slate-400" />
            </div>
            <ActivityList logs={newestLogs} />
          </Panel>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, tone, small = false }) {
  const color = tone === "green" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700";
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <div className={classNames("grid h-9 w-9 place-items-center rounded-xl", color)}><Icon size={17} /></div>
        <ArrowUpRight size={15} className="text-slate-300" />
      </div>
      <p className={classNames("mt-3 truncate font-extrabold text-ink", small ? "text-lg" : "text-2xl")}>{value}</p>
      <p className="mt-1 text-[11px] font-medium text-slate-400">{label}</p>
    </Panel>
  );
}

function QuickAction({ icon: Icon, title, detail, onClick, disabled }) {
  return (
    <button disabled={disabled} onClick={onClick} className="group flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 transition group-hover:bg-blue-50 group-hover:text-ocean"><Icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold text-slate-700">{title}</span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-400">{detail}</span>
      </span>
      <ChevronRight size={15} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-ocean" />
    </button>
  );
}

function ActivityList({ logs }) {
  if (!logs.length) return <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-xs text-slate-400">Chưa có hoạt động nào.</p>;
  return (
    <div className="space-y-3">
      {logs.map((entry, index) => (
        <div key={`${entry.time}-${index}`} className="flex gap-2.5">
          <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Check size={11} /></span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-xs leading-5 text-slate-600">{entry.message}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">{entry.time}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function PeoplePage({ state, visiblePeople, search, setSearch, selectedId, setSelectedId, quickId, setQuickId, quickName, setQuickName, onRegister, onAddSheet, onRefresh, onDelete }) {
  return (
    <div className="mt-7 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Danh sách khuôn mặt đã đồng bộ</p>
          <h2 className="mt-1 text-2xl font-extrabold text-ink">Face ID người tập</h2>
        </div>
        <Button icon={UserPlus} disabled={!state.isManager || Boolean(state.cameraMode)} onClick={onRegister}>Đăng ký Face ID</Button>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.7fr)]">
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div><h3 className="text-sm font-bold text-ink">Danh sách đăng ký</h3><p className="mt-1 text-xs text-slate-400">{visiblePeople.length} / {state.people.length} người</p></div>
            <div className="flex gap-2">
              <label className="relative">
                <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm MSSV hoặc tên" className="h-10 w-52 rounded-xl border border-slate-200 pl-9 pr-3 text-xs outline-none focus:border-blue-400" />
              </label>
              <button onClick={onRefresh} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50" title="Làm mới"><RefreshCw size={15} /></button>
            </div>
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400">
                <tr><th className="px-5 py-3 font-bold">Mã số</th><th className="px-5 py-3 font-bold">Họ và tên</th><th className="px-5 py-3 text-right font-bold">Trạng thái</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePeople.map((person) => (
                  <tr key={person.id} onClick={() => setSelectedId(person.id)} className={classNames("cursor-pointer transition hover:bg-blue-50/50", selectedId === person.id && "bg-blue-50/70")}>
                    <td className="px-5 py-3.5 font-semibold text-slate-700">{person.id}</td>
                    <td className="px-5 py-3.5 text-slate-600">{person.name}</td>
                    <td className="px-5 py-3.5 text-right"><span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700"><CheckCircle2 size={12} /> Đã đăng ký</span></td>
                  </tr>
                ))}
                {!visiblePeople.length && <tr><td colSpan="3" className="px-5 py-12 text-center text-sm text-slate-400">{search ? "Không tìm thấy người tập phù hợp." : "Chưa có Face ID nào được đồng bộ."}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
            <p className="text-[11px] text-slate-400">Xóa Face ID không xóa tên hoặc dữ liệu trên Google Sheet.</p>
            <Button variant="danger" icon={Trash2} disabled={!selectedId || !state.isManager || Boolean(state.cameraMode)} onClick={() => onDelete(state.people.find((person) => person.id === selectedId))}>Xóa Face ID</Button>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel className="p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-ocean"><Fingerprint size={19} /></span>
              <div><h3 className="text-sm font-bold text-ink">Đăng ký khuôn mặt</h3><p className="mt-1 text-xs leading-5 text-slate-500">Chụp 5 mẫu với các góc mặt nhẹ khác nhau để tăng độ chính xác.</p></div>
            </div>
            <Button className="mt-4 w-full" icon={Camera} disabled={!state.isManager || Boolean(state.cameraMode)} onClick={onRegister}>Mở đăng ký Face ID</Button>
            {!state.isManager && <p className="mt-2 text-center text-[11px] text-slate-400">Cần quyền quản lý để thêm hoặc xóa khuôn mặt.</p>}
          </Panel>
          <Panel className="p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><FileSpreadsheet size={18} /></span>
              <div><h3 className="text-sm font-bold text-ink">Thêm người vào Sheet</h3><p className="mt-1 text-xs leading-5 text-slate-500">Thêm MSSV vào cuối danh sách mà không cần đăng ký Face ID trước.</p></div>
            </div>
            <form onSubmit={onAddSheet} className="mt-4 space-y-3">
              <Field label="Mã người tập / MSSV" value={quickId} onChange={(event) => setQuickId(event.target.value)} placeholder="Mã số" required />
              <Field label="Họ và tên" value={quickName} onChange={(event) => setQuickName(event.target.value)} placeholder="Họ tên trên Sheet" required />
              <Button className="w-full" variant="soft" icon={Plus} type="submit" disabled={!state.isManager || state.sheetSyncBusy}>Kiểm tra và thêm vào Sheet</Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function SettingsPage({ state, working, onSync, onTest, onDownload, onOpenSheet, onChangeSheet, onCameraIndex }) {
  const [cameraIndex, setCameraIndex] = useState(String(state.cameraIndex ?? 0));
  useEffect(() => setCameraIndex(String(state.cameraIndex ?? 0)), [state.cameraIndex]);
  return (
    <div className="mt-7 space-y-5">
      <div>
        <p className="text-sm text-slate-500">Tài khoản, đồng bộ và thiết bị</p>
        <h2 className="mt-1 text-2xl font-extrabold text-ink">Cloud & cài đặt</h2>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-ocean"><Cloud size={19} /></span><div><h3 className="text-sm font-bold text-ink">Đồng bộ Cloud</h3><p className="mt-1 text-xs text-slate-400">Face ID được đồng bộ mã hóa sau khi thay đổi.</p></div></div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">ĐANG KẾT NỐI</span>
          </div>
          <div className="mt-5 rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">Tài khoản</p><p className="mt-1 text-sm font-bold text-ink">{state.email}</p>
            <p className="mt-3 text-xs font-semibold text-slate-500">Quyền truy cập</p><p className="mt-1 text-sm font-bold text-ink">{state.isManager ? "Quản lý" : "Chỉ điểm danh"}</p>
            <p className="mt-3 text-xs font-semibold text-slate-500">Google Sheet hiện tại</p><p className="mt-1 text-sm font-bold text-ink">{state.sheet?.tab || "Chưa tải cấu hình"} <span className="text-xs font-medium text-slate-400">{state.sheet?.version ? `· Cloud v${state.sheet.version}` : ""}</span></p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" icon={CloudUpload} onClick={onSync} disabled={working || state.cloudBusy}>Đồng bộ ngay</Button>
            <Button variant="secondary" icon={Wifi} onClick={onTest} disabled={working}>Kiểm tra kết nối</Button>
            <Button variant="secondary" icon={ExternalLink} onClick={onOpenSheet}>Mở Google Sheet</Button>
            <Button variant="secondary" icon={Settings2} onClick={onChangeSheet} disabled={!state.isManager || Boolean(state.cameraMode)}>Đổi Google Sheet</Button>
          </div>
          {!state.isManager && <p className="mt-3 text-xs text-slate-400">Chỉ tài khoản quản lý mới có thể thay đổi Google Sheet dùng chung.</p>}
        </Panel>

        <div className="space-y-5">
          <Panel className="p-5">
            <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-700"><MonitorCog size={19} /></span><div><h3 className="text-sm font-bold text-ink">Thiết bị & camera</h3><p className="mt-1 text-xs text-slate-400">Tùy chọn camera và model nhận diện.</p></div></div>
            <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 p-3.5">
              <div><p className="text-xs font-bold text-slate-700">Camera đang dùng</p><p className="mt-1 text-[11px] text-slate-400">0 là camera tích hợp, 1 là camera ngoài</p></div>
              <select value={cameraIndex} onChange={(event) => { setCameraIndex(event.target.value); onCameraIndex(event.target.value); }} disabled={Boolean(state.cameraMode)} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700">
                {[0, 1, 2, 3, 4, 5].map((index) => <option key={index} value={index}>Camera {index}</option>)}
              </select>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 p-3.5">
              <div><p className="text-xs font-bold text-slate-700">Model AI</p><p className="mt-1 text-[11px] text-slate-400">{state.modelsReady ? "Đã sẵn sàng cho nhận diện" : state.modelBusy ? "Đang tải model..." : "Model chưa tải xuống"}</p></div>
              <Button variant="soft" icon={state.modelBusy ? LoaderCircle : RefreshCw} disabled={state.modelBusy || Boolean(state.cameraMode)} onClick={onDownload}>{state.modelsReady ? "Kiểm tra lại" : "Tải model"}</Button>
            </div>
          </Panel>
          <Panel className="p-5">
            <h3 className="text-sm font-bold text-ink">Lưu ý bảo mật</h3>
            <div className="mt-3 space-y-2 text-xs leading-5 text-slate-500">
              <p className="flex gap-2"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-600" /> Mẫu khuôn mặt được mã hóa cục bộ và chỉ giải mã trong phiên đăng nhập.</p>
              <p className="flex gap-2"><Cloud size={15} className="mt-0.5 shrink-0 text-blue-600" /> Dữ liệu được đồng bộ qua Cloud có xác thực; không lưu credentials Google trên laptop.</p>
              <p className="flex gap-2"><CircleHelp size={15} className="mt-0.5 shrink-0 text-slate-400" /> Tài khoản điểm danh không thể đăng ký hoặc xóa Face ID.</p>
            </div>
          </Panel>
        </div>
      </div>
      <Panel className="p-5">
        <div className="mb-4 flex items-center justify-between"><div><h3 className="text-sm font-bold text-ink">Nhật ký hoạt động</h3><p className="mt-1 text-xs text-slate-400">Các sự kiện gần đây trong phiên hiện tại</p></div><Activity size={17} className="text-slate-400" /></div>
        <ActivityList logs={state.logs.slice(0, 10)} />
      </Panel>
    </div>
  );
}

function Toast({ toast, onClose }) {
  const isError = toast.tone === "error";
  return (
    <div className={classNames("fixed bottom-5 right-5 z-[70] flex max-w-[min(460px,calc(100vw-40px))] items-start gap-3 rounded-xl border p-4 shadow-xl", isError ? "border-rose-200 bg-white text-rose-700" : "border-emerald-200 bg-white text-emerald-800")}>
      {isError ? <AlertCircle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
      <p className="text-sm leading-5">{toast.message}</p>
      <button onClick={onClose} className="ml-2 text-slate-400 hover:text-slate-700" aria-label="Đóng thông báo"><X size={15} /></button>
    </div>
  );
}

export default App;
