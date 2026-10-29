import { useCallback, useEffect, useRef, useState } from "react";
import { LoginScreen } from "./screens/LoginScreen.jsx";
import { Overview } from "./screens/Overview.jsx";
import { PeoplePage } from "./screens/PeoplePage.jsx";
import { SettingsPage } from "./screens/SettingsPage.jsx";
import {
  Activity, CalendarDays, Camera, Check, CheckCircle2, LoaderCircle, LogOut, Plus,
  Search, Settings2, ShieldCheck, UserPlus, Users,
} from "lucide-react";
import {
  Brand, Button, Field, Modal, NavButton, Toast, classNames,
} from "./components/ui.jsx";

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

function App() {
  const [state, setState] = useState(initialState);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState("overview");
  const [toast, setToast] = useState(null);
  const [loginError, setLoginError] = useState("");
  const [loginProgress, setLoginProgress] = useState("");
  const [email, setEmail] = useState("");
  const [emailSuggestions, setEmailSuggestions] = useState([]);
  const [password, setPassword] = useState("");
  const [working, setWorking] = useState(false);
  const [frame, setFrame] = useState(null);
  const [registerModal, setRegisterModal] = useState(false);
  const [registerId, setRegisterId] = useState("");
  const [registerName, setRegisterName] = useState("");
  const [consent, setConsent] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [sheetModal, setSheetModal] = useState(false);
  const [sheetLink, setSheetLink] = useState("");
  const [sheetTab, setSheetTab] = useState("HKI");
  const [sheetPreview, setSheetPreview] = useState(null);
  const [sheetError, setSheetError] = useState("");
  const [pendingSheetPlan, setPendingSheetPlan] = useState(null);
  const registrationFlow = useRef(null);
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

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("faceid.savedEmails");
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
        throw new Error("Danh sách email đã lưu không đúng định dạng.");
      }
      setEmailSuggestions(parsed);
    } catch (error) {
      notify(error?.message || String(error), "error");
    }
  }, [notify]);

  function rememberEmail(value) {
    const normalized = value.trim();
    if (!normalized) return;
    const next = [normalized, ...emailSuggestions.filter((saved) => saved.toLowerCase() !== normalized.toLowerCase())].slice(0, 8);
    try {
      window.localStorage.setItem("faceid.savedEmails", JSON.stringify(next));
      setEmailSuggestions(next);
    } catch (error) {
      notify(error?.message || String(error), "error");
    }
  }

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

  async function startPendingRegistration() {
    const registration = registrationFlow.current;
    if (!registration) return;
    registrationFlow.current = null;
    const started = await perform(
      "start_registration",
      registration.studentId,
      registration.name,
      registration.consent,
      registration.overwrite,
    );
    if (!started) return;
    setRegisterId("");
    setRegisterName("");
    setConsent(false);
  }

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
                if (origin === "registration") await startPendingRegistration();
              } else {
                setPendingSheetPlan({ studentId, name, row, origin });
              }
            }
            if (event.type === "sync_result") {
              const [, name, result, row, origin] = event.data;
              notify(`${name}: ${result === "added" ? `đã thêm vào hàng ${row}` : `đã có ở hàng ${row}`}.`);
              if (origin === "registration") await startPendingRegistration();
            }
            if (event.type === "sync_error") {
              const [, origin] = event.data;
              if (origin === "registration") registrationFlow.current = null;
              notify(event.data[0], "error");
            }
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

  async function addPersonToSheet(event) {
    event.preventDefault();
    const studentId = registerId.trim();
    const name = registerName.trim();
    const queued = await perform("sync_person_from_form", studentId, name, "form");
    if (!queued && queued === false) notify("Đang đồng bộ người khác. Vui lòng thử lại sau.", "error");
  }

  async function registerAndSyncPerson(event) {
    event.preventDefault();
    const studentId = registerId.trim();
    const name = registerName.trim();
    const exists = state.people.some((person) => person.id === studentId);
    if (exists && !window.confirm("Mã này đã có Face ID. Chụp lại 5 mẫu mới và thay mẫu cũ?")) return;
    registrationFlow.current = { studentId, name, consent, overwrite: exists };
    const queued = await perform("sync_person_from_form", studentId, name, "registration");
    if (!queued) {
      registrationFlow.current = null;
      if (queued === false) notify("Đang đồng bộ người khác. Vui lòng thử lại sau.", "error");
    }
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
  const selectedPeople = state.people.filter((person) => selectedIds.has(person.id));

  useEffect(() => {
    const personIds = new Set(state.people.map((person) => person.id));
    setSelectedIds((current) => {
      const next = new Set([...current].filter((id) => personIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [state.people]);

  function togglePersonSelection(personId) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  }

  function toggleVisiblePeopleSelection() {
    setSelectedIds((current) => {
      const next = new Set(current);
      const allVisibleSelected = visiblePeople.length > 0 && visiblePeople.every((person) => next.has(person.id));
      for (const person of visiblePeople) {
        if (allVisibleSelected) next.delete(person.id);
        else next.add(person.id);
      }
      return next;
    });
  }

  async function deleteSelectedPeople() {
    if (!selectedPeople.length || !window.confirm(`Xóa Face ID của ${selectedPeople.length} người đã chọn? Dữ liệu trên Google Sheet sẽ được giữ nguyên.`)) return;
    setWorking(true);
    try {
      for (const person of selectedPeople) {
        await bridge().remove_person(person.id);
      }
      setSelectedIds(new Set());
      await refreshState();
      notify(`Đã xóa Face ID của ${selectedPeople.length} người.`);
    } catch (error) {
      notify(error?.message || String(error), "error");
      await refreshState();
    } finally {
      setWorking(false);
    }
  }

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
          emailSuggestions={emailSuggestions}
          password={password}
          onEmail={setEmail}
          onRememberEmail={rememberEmail}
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
          <Brand />
          <div className="mt-10 px-2 text-xs font-bold uppercase tracking-[.18em] text-slate-500">Không gian làm việc</div>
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
                <span className="hidden rounded-md bg-emerald-50 px-1.5 py-1 text-xs font-bold text-emerald-700 sm:inline">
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
              selectedIds={selectedIds}
              onTogglePerson={togglePersonSelection}
              onToggleVisible={toggleVisiblePeopleSelection}
              onRegister={() => setRegisterModal(true)}
              registerId={registerId}
              setRegisterId={setRegisterId}
              registerName={registerName}
              setRegisterName={setRegisterName}
              consent={consent}
              setConsent={setConsent}
              onAddToSheet={addPersonToSheet}
              onRegisterAndSync={registerAndSyncPerson}
              onRefresh={() => perform("refresh_people")}
              onDelete={deleteSelectedPeople}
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

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-xs text-slate-500">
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
        <Modal title="Thêm người vào Google Sheet?" subtitle={pendingSheetPlan.origin === "registration" ? "Sau khi thêm, camera sẽ mở để đăng ký Face ID." : "Người này chưa có trong danh sách hiện tại."} onClose={async () => { await perform("resolve_sheet_add", false); if (pendingSheetPlan.origin === "registration") registrationFlow.current = null; setPendingSheetPlan(null); }}>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-sm font-bold text-ink">{pendingSheetPlan.name} <span className="font-medium text-slate-500">({pendingSheetPlan.studentId})</span></p>
            <p className="mt-1 text-sm text-slate-600">Sẽ thêm vào hàng {pendingSheetPlan.row}, ở cuối danh sách tab hiện tại. Các hàng cũ không bị ghi đè.</p>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={async () => { await perform("resolve_sheet_add", false); if (pendingSheetPlan.origin === "registration") registrationFlow.current = null; setPendingSheetPlan(null); }}>Hủy</Button>
            <Button icon={Plus} onClick={async () => { await perform("resolve_sheet_add", true); setPendingSheetPlan(null); }}>{pendingSheetPlan.origin === "registration" ? "Thêm và tiếp tục" : "Thêm vào Sheet"}</Button>
          </div>
        </Modal>
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

function pageTitle(page) {
  return { overview: "Tổng quan điểm danh", people: "Quản lý Face ID", settings: "Cloud & cài đặt" }[page];
}

export default App;
