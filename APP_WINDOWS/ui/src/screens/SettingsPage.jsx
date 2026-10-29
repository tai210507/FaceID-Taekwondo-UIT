import { useEffect, useState } from "react";
import { Activity, CircleHelp, Cloud, CloudUpload, ExternalLink, LoaderCircle, MonitorCog, RefreshCw, Settings2, ShieldCheck, Wifi } from "lucide-react";
import { ActivityList } from "./Overview.jsx";
import { Button, Panel } from "../components/ui.jsx";

export function SettingsPage({ state, working, onSync, onTest, onDownload, onOpenSheet, onChangeSheet, onCameraIndex }) {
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
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">ĐANG KẾT NỐI</span>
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
              <div><p className="text-xs font-bold text-slate-700">Camera đang dùng</p><p className="mt-1 text-xs text-slate-500">0 là camera tích hợp, 1 là camera ngoài</p></div>
              <select value={cameraIndex} onChange={(event) => { setCameraIndex(event.target.value); onCameraIndex(event.target.value); }} disabled={Boolean(state.cameraMode)} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700">
                {[0, 1, 2, 3, 4, 5].map((index) => <option key={index} value={index}>Camera {index}</option>)}
              </select>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 p-3.5">
              <div><p className="text-xs font-bold text-slate-700">Model AI</p><p className="mt-1 text-xs text-slate-500">{state.modelsReady ? "Đã sẵn sàng cho nhận diện" : state.modelBusy ? "Đang tải model..." : "Model chưa tải xuống"}</p></div>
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
