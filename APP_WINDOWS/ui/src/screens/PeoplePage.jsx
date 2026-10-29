import { Camera, CheckCircle2, FileSpreadsheet, Plus, RefreshCw, Search, ScanFace, Trash2 } from "lucide-react";
import { Button, Field, Panel, classNames } from "../components/ui.jsx";

export function PeoplePage({ state, visiblePeople, search, setSearch, selectedIds, onTogglePerson, onToggleVisible, registerId, setRegisterId, registerName, setRegisterName, consent, setConsent, onAddToSheet, onRegisterAndSync, onRefresh, onDelete }) {
  return (
    <div className="mt-7 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Danh sách khuôn mặt đã đồng bộ</p>
          <h2 className="mt-1 text-2xl font-extrabold text-ink">Face ID người tập</h2>
        </div>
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
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Chọn hoặc bỏ chọn tất cả người đang hiển thị"
                      className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                      checked={visiblePeople.length > 0 && visiblePeople.every((person) => selectedIds.has(person.id))}
                      onChange={onToggleVisible}
                    />
                  </th>
                  <th className="px-3 py-3 font-bold">Mã số</th>
                  <th className="px-3 py-3 font-bold">Họ và tên</th>
                  <th className="px-5 py-3 text-right font-bold">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePeople.map((person) => (
                  <tr
                    key={person.id}
                    tabIndex={0}
                    aria-selected={selectedIds.has(person.id)}
                    onClick={() => onTogglePerson(person.id)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === " " || event.key === "Enter") {
                        event.preventDefault();
                        onTogglePerson(person.id);
                      }
                    }}
                    className={classNames("cursor-pointer transition hover:bg-blue-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ocean", selectedIds.has(person.id) && "bg-blue-50/70")}
                  >
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${person.name}`}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                        checked={selectedIds.has(person.id)}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => onTogglePerson(person.id)}
                      />
                    </td>
                    <td className="px-3 py-3.5 font-semibold text-slate-700">{person.id}</td>
                    <td className="px-3 py-3.5 text-slate-600">{person.name}</td>
                    <td className="px-5 py-3.5 text-right"><span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={12} /> Đã đăng ký</span></td>
                  </tr>
                ))}
                {!visiblePeople.length && <tr><td colSpan="4" className="px-5 py-12 text-center text-sm text-slate-400">{search ? "Không tìm thấy người tập phù hợp." : "Chưa có Face ID nào được đồng bộ."}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
            <p className="text-xs text-slate-500">{selectedIds.size} người được chọn · Xóa Face ID không xóa dữ liệu trên Google Sheet.</p>
            <Button variant="danger" icon={Trash2} disabled={!selectedIds.size || !state.isManager || Boolean(state.cameraMode)} onClick={onDelete}>Xóa đã chọn</Button>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel className="p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-ocean"><ScanFace size={19} /></span>
              <div><h3 className="text-sm font-bold text-ink">Thêm người & đăng ký Face ID</h3><p className="mt-1 text-xs leading-5 text-slate-500">Điền thông tin một lần để thêm vào Google Sheet và mở camera chụp 5 mẫu khuôn mặt.</p></div>
            </div>
            <form onSubmit={onRegisterAndSync} className="mt-4 space-y-3">
              <Field label="Mã người tập / MSSV" value={registerId} onChange={(event) => setRegisterId(event.target.value)} placeholder="Ví dụ: 22520001" required />
              <Field label="Họ và tên theo Google Sheet" value={registerName} onChange={(event) => setRegisterName(event.target.value)} placeholder="Nguyễn Văn A" required />
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-sm leading-5 text-slate-600">
                <input type="checkbox" className="mt-1 accent-blue-600" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                Người đăng ký đã đồng ý lưu và sử dụng mẫu sinh trắc khuôn mặt để điểm danh.
              </label>
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" icon={FileSpreadsheet} type="button" onClick={onAddToSheet} disabled={!state.isManager || state.sheetSyncBusy || Boolean(state.cameraMode) || !consent}>
                  Thêm vào Sheet
                </Button>
                <Button className="flex-1" icon={Camera} type="button" onClick={onRegisterAndSync} disabled={!state.isManager || state.sheetSyncBusy || Boolean(state.cameraMode) || !consent}>
                  Đăng ký Face ID
                </Button>
              </div>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
