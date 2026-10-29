"""React desktop UI and Python attendance backend."""
from __future__ import annotations

import base64
import json
import queue
import shutil
import sys
import threading
import time
import traceback
import webbrowser
from collections import deque
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from gateway_client import Gateway, GatewaySheetService
from gateway_sync import GatewaySynchronizer
from registry import (
    clear_session_key,
    delete_person,
    read_registry,
    set_session_key,
    upsert_person,
)


SheetService = GatewaySheetService
APP_ROOT = (
    Path(__file__).resolve().parent
    if not getattr(sys, "frozen", False)
    else Path(sys.executable).resolve().parent
)
CONFIG_FILE = APP_ROOT / "config.json"
DATA_FILE = APP_ROOT / "data" / "faces.json"
MODELS = APP_ROOT / "models"
ASSET_ROOT = APP_ROOT / "assets"
UI_ROOT = APP_ROOT / "ui" / "dist"

DEFAULTS = {
    "spreadsheet_id": "REPLACE_WITH_YOUR_SHEET_ID",
    "worksheet_name": "HKI",
    "name_column": "A",
    "student_id_column": "B",
    "name_start_row": 6,
    "date_header_row": 5,
    "date_start_column": "C",
    "day_only_month": "",
    "auto_create_date": True,
    "camera_index": 0,
    "recognition_threshold": 0.5,
    "second_best_margin": 0.05,
    "frames_required": 4,
    "timezone": "Asia/Ho_Chi_Minh",
    "ai_fps": 8,
    "preview_fps": 10,
    "preview_width": 560,
}


def get_config():
    cfg = DEFAULTS.copy()
    if CONFIG_FILE.exists():
        with CONFIG_FILE.open(encoding="utf-8") as fp:
            cfg.update(json.load(fp))
    return cfg


def now_local(cfg):
    return datetime.now(ZoneInfo(cfg.get("timezone", "Asia/Ho_Chi_Minh")))


def save_config(cfg):
    CONFIG_FILE.write_text(
        json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8"
    )


class FaceAttendanceApp:
    """Python bridge exposed to the React app through pywebview."""

    def __init__(self):
        APP_ROOT.mkdir(parents=True, exist_ok=True)
        self.cfg = get_config()
        self.cfg["auto_create_date"] = True
        self.gateway = Gateway(APP_ROOT)
        self.facefile = DATA_FILE
        self.sync_statefile = APP_ROOT / "data" / "gateway_sync_state.json"
        self.cloud_manager = None
        self.cloud_auto = False

        self._state_lock = threading.RLock()
        self._event_lock = threading.Lock()
        self._frame_lock = threading.Lock()
        self._events = deque(maxlen=400)
        self._logs = deque(maxlen=90)
        self._event_sequence = 0
        self._frame_sequence = 0
        self._latest_frame = None
        self._people = []
        self._sheet_preview = None
        self._pending_sheet_plan = None
        self._login_busy = False
        self._cloud_busy = False
        self._model_busy = False
        self._sheet_sync_busy = False
        self._last_sheet_signature = None
        self._last_error = None

        self.camera_mode = None
        self.camera_status = "Sẵn sàng"
        self.capture_count = 0
        self.active_date = None
        self.is_closing = False
        self.stop_event = threading.Event()
        self.capture_request = threading.Event()
        self.mark_requests = queue.Queue()
        self.vision_thread = None
        self.writer_thread = None
        self.lock = threading.Lock()
        self.checked = set()
        self.pending = set()
        self.retry_after = {}

        self.refresh_people()
        self._cloud_thread = threading.Thread(
            target=self._cloud_loop, daemon=True, name="faceid-cloud-sync"
        )
        self._cloud_thread.start()

    def _publish(self, event, *args):
        if event == "log":
            message = str(args[0]) if args else ""
            entry = {
                "time": datetime.now().strftime("%H:%M:%S"),
                "message": message,
            }
            with self._state_lock:
                self._logs.appendleft(entry)
            args = (entry,)
        elif event == "state" and args:
            with self._state_lock:
                self.camera_status = str(args[0])
        elif event == "stopped":
            with self._state_lock:
                self.camera_mode = None
                self.camera_status = "Sẵn sàng"
                self.capture_count = 0
            with self._frame_lock:
                self._latest_frame = None

        with self._event_lock:
            self._event_sequence += 1
            self._events.append(
                {"id": self._event_sequence, "type": event, "data": list(args)}
            )

    def emit(self, event, *args):
        if event == "error" and args:
            with self._state_lock:
                self._last_error = str(args[0])
        elif event == "captured" and args:
            with self._state_lock:
                self.capture_count = int(args[0])
        elif event == "ready" and args:
            with self._state_lock:
                self.camera_status = "Camera đang chạy"
        self._publish(event, *args)

    def log(self, message):
        self._publish("log", message)

    def get_state(self):
        now = now_local(self.cfg)
        with self._state_lock:
            sheet = dict(self.gateway.sheet_config or {})
            return {
                "authenticated": self.gateway.paired,
                "email": self.gateway.email,
                "role": self.gateway.role,
                "isManager": self.gateway.is_manager,
                "cameraMode": self.camera_mode,
                "cameraStatus": self.camera_status,
                "captureCount": self.capture_count,
                "cameraIndex": int(self.cfg.get("camera_index", 0)),
                "sheet": sheet,
                "sheetSyncBusy": self._sheet_sync_busy,
                "loginBusy": self._login_busy,
                "cloudBusy": self._cloud_busy,
                "modelBusy": self._model_busy,
                "modelsReady": self._models_ready(),
                "people": list(self._people),
                "logs": list(self._logs),
                "date": now.strftime("%d/%m/%Y"),
                "time": now.strftime("%H:%M:%S"),
                "lastError": self._last_error,
            }

    def poll_events(self, last_id=0):
        last_id = max(0, int(last_id))
        with self._event_lock:
            return [event for event in self._events if event["id"] > last_id]

    def get_frame(self, last_sequence=0):
        with self._frame_lock:
            if self._frame_sequence <= int(last_sequence):
                return {"sequence": self._frame_sequence, "data": None}
            return {
                "sequence": self._frame_sequence,
                "data": self._latest_frame,
            }

    def refresh_people(self):
        people = read_registry(DATA_FILE) if self.gateway.paired else {}
        safe_people = [
            {"id": str(sid), "name": str(person.get("name", ""))}
            for sid, person in sorted(people.items())
        ]
        with self._state_lock:
            self._people = safe_people
        return safe_people

    def login(self, email, password):
        email = str(email or "").strip()
        password = str(password or "")
        if not email or not password:
            raise ValueError("Nhập email và mật khẩu.")
        with self._state_lock:
            if self._login_busy:
                raise RuntimeError("Đang đăng nhập, vui lòng đợi.")
            self._login_busy = True
        self._last_error = None
        self.emit("login_progress", "Đang xác thực tài khoản Supabase...")

        def progress(message):
            self.emit("login_progress", message)

        try:
            self.gateway.login(email, password, progress=progress)
            set_session_key(self.gateway.vault_key)
            manager = GatewaySynchronizer(
                self.gateway, self.facefile, self.sync_statefile
            )
            result = manager.sync()
            if result.get("skipped"):
                raise RuntimeError("Đồng bộ Face ID chưa hoàn thành. Thử lại.")
            self.cloud_manager = manager
            self.cloud_auto = True
            self.refresh_people()
            self.update_sheet_info()
            self.log(
                f"Đã đăng nhập, đồng bộ {result['count']} Face ID."
            )
            self.emit("login_complete")
        except Exception:
            clear_session_key()
            self.gateway.logout()
            self.cloud_manager = None
            self.cloud_auto = False
            raise
        finally:
            with self._state_lock:
                self._login_busy = False

        if not self._models_ready():
            self.download_models()
        return self.get_state()

    def logout(self):
        if self.camera_mode:
            raise RuntimeError("Dừng camera trước khi đăng xuất.")
        self.cloud_manager = None
        self.cloud_auto = False
        self.gateway.logout()
        clear_session_key()
        with self._state_lock:
            self._people = []
            self._last_sheet_signature = None
        self.log("Đã đăng xuất.")
        self.emit("logged_out")
        return True

    def update_sheet_info(self):
        info = self.gateway.sheet_config
        if not self.gateway.paired or not info:
            return
        signature = (
            info["spreadsheet_id"],
            info["tab"],
            int(info["version"]),
        )
        if signature == self._last_sheet_signature:
            return
        previous = self._last_sheet_signature
        self._last_sheet_signature = signature
        self.cfg["spreadsheet_id"] = info["spreadsheet_id"]
        self.cfg["worksheet_name"] = info["tab"]
        if previous is not None:
            self.log("Google Sheet đã chuyển sang tab " + info["tab"] + ".")
        else:
            self.log("Google Sheet đang dùng: " + info["tab"] + ".")
        self.emit("sheet_changed", dict(info))

    def _cloud_loop(self):
        while not self.is_closing:
            time.sleep(15)
            if self.is_closing or not self.gateway.paired or self._cloud_busy:
                continue
            self._cloud_busy = True
            try:
                if self.cloud_manager is not None and not self.camera_mode:
                    result = self.cloud_manager.sync()
                    if result.get("changed_local"):
                        self.refresh_people()
                        self.emit("cloud_changed", result["count"])
                else:
                    self.gateway.get_status()
            except Exception as exc:
                self.emit("cloud_issue", str(exc))
                if not self.gateway.paired:
                    self.stop_event.set()
                    clear_session_key()
                    self.cloud_manager = None
                    self.cloud_auto = False
                    self.emit("auth_required")
            finally:
                self._cloud_busy = False

    def start_registration(self, student_id, name, consent, overwrite=False):
        if not self.gateway.is_manager or self.cloud_manager is None:
            raise PermissionError("Tài khoản này không có quyền Quản lý.")
        if self.camera_mode or (
            self.vision_thread and self.vision_thread.is_alive()
        ):
            raise RuntimeError("Vui lòng dừng camera trước.")
        student_id = str(student_id or "").strip()
        name = str(name or "").strip()
        if not student_id or not name:
            raise ValueError("Nhập mã người tập/MSSV và họ tên.")
        if not consent:
            raise ValueError("Cần xác nhận sự đồng ý lưu mẫu khuôn mặt.")
        existing = read_registry(DATA_FILE)
        if student_id in existing and not overwrite:
            raise FileExistsError("Mã số này đã có Face ID.")
        self.stop_event.clear()
        self.capture_request.clear()
        self.camera_mode = "register"
        self.camera_status = "Đang khởi động camera..."
        self.capture_count = 0
        self.log(
            f"Đăng ký {name} ({student_id}). Chụp đủ 5 mẫu, mỗi lần đổi nhẹ góc mặt."
        )
        self.vision_thread = threading.Thread(
            target=self._camera_worker,
            args=("register", student_id, name, bool(overwrite)),
            daemon=True,
            name="faceid-registration-camera",
        )
        self.vision_thread.start()
        self.emit("camera_started", "register")
        return self.get_state()

    def start_attendance(self):
        if not self.gateway.paired:
            raise PermissionError("Vui lòng đăng nhập trước khi điểm danh.")
        if self.cloud_manager is None:
            raise RuntimeError("Cần đồng bộ Face ID trước khi điểm danh.")
        if self.camera_mode or (
            self.vision_thread and self.vision_thread.is_alive()
        ):
            raise RuntimeError("Vui lòng dừng camera trước.")
        people = read_registry(DATA_FILE)
        if not people:
            raise RuntimeError("Chưa có Face ID. Hãy đăng ký khuôn mặt trước.")
        self.checked, self.pending, self.retry_after = set(), set(), {}
        self.stop_event.clear()
        self.camera_mode = "attend"
        self.camera_status = "Đang khởi động camera..."
        self.vision_thread = threading.Thread(
            target=self._camera_worker,
            args=("attend", "", "", False),
            daemon=True,
            name="faceid-attendance-camera",
        )
        self.vision_thread.start()
        self.log("Đang khởi động điểm danh bằng camera.")
        self.emit("camera_started", "attend")
        return self.get_state()

    def stop_camera(self):
        if not self.camera_mode:
            return self.get_state()
        self.stop_event.set()
        self.capture_request.clear()
        self.camera_status = "Đang dừng camera..."
        self.emit("camera_stopping")
        return self.get_state()

    def capture_face(self):
        if self.camera_mode != "register":
            raise RuntimeError("Bắt đầu đăng ký Face ID trước khi chụp mẫu.")
        self.capture_request.set()
        return True

    def remove_person(self, student_id):
        if not self.gateway.is_manager or self.cloud_manager is None:
            raise PermissionError("Tài khoản này không có quyền Quản lý.")
        if self.camera_mode:
            raise RuntimeError("Dừng camera trước khi xóa Face ID.")
        student_id = str(student_id or "").strip()
        person = read_registry(DATA_FILE).get(student_id)
        if person is None:
            raise ValueError("Không tìm thấy Face ID đã chọn.")
        delete_person(DATA_FILE, student_id)
        self.refresh_people()
        self.cloud_on_change()
        self.log(f"Đã xóa mẫu Face ID: {person.get('name', '')} ({student_id}).")
        return self.get_state()

    def sync_person_from_form(self, student_id, name, origin="form"):
        if not self.gateway.is_manager:
            raise PermissionError("Tài khoản này không có quyền Quản lý.")
        if self.camera_mode:
            raise RuntimeError("Dừng camera trước khi đồng bộ danh sách.")
        if origin not in ("form", "registration"):
            raise ValueError("Nguồn đồng bộ người tập không hợp lệ.")
        student_id = str(student_id or "").strip()
        name = str(name or "").strip()
        if not student_id or not name:
            raise ValueError("Nhập đủ họ tên và MSSV.")
        return self._start_sheet_sync(student_id, name, origin)

    def _start_sheet_sync(self, student_id, name, origin):
        if self._sheet_sync_busy:
            self.log("Đang đồng bộ người khác, vui lòng thực hiện sau.")
            return False
        self._sheet_sync_busy = True
        self.log(
            f"Đang tìm MSSV {student_id} trong tab {self.cfg['worksheet_name']}..."
        )
        threading.Thread(
            target=self._sync_plan_worker,
            args=(student_id, name, origin),
            daemon=True,
            name="faceid-sheet-person-plan",
        ).start()
        return True

    def _sync_plan_worker(self, student_id, name, origin):
        try:
            service = SheetService(dict(self.cfg), APP_ROOT, self.gateway)
            state, row = service.plan_new_person(student_id, name)
            if state == "already":
                self._sheet_sync_busy = False
                self.log(
                    f"Google Sheet đã có {name} ({student_id}) ở hàng {row}; không thêm trùng."
                )
            else:
                self._pending_sheet_plan = {
                    "studentId": student_id,
                    "name": name,
                    "state": state,
                    "row": row,
                    "origin": origin,
                }
            self.emit("sync_plan", student_id, name, state, row, origin)
        except Exception as exc:
            self._sheet_sync_busy = False
            self.log("CHƯA THÊM ĐƯỢC VÀO GOOGLE SHEET: " + str(exc))
            self.emit("sync_error", str(exc), origin)

    def resolve_sheet_add(self, confirm):
        plan = self._pending_sheet_plan
        if plan is None:
            raise RuntimeError("Không còn thao tác thêm người đang chờ.")
        self._pending_sheet_plan = None
        if not confirm:
            self._sheet_sync_busy = False
            self.log("Đã hủy thêm người vào Google Sheet. Không thay đổi Face ID.")
            return False
        threading.Thread(
            target=self._sync_apply_worker,
            args=(
                plan["studentId"],
                plan["name"],
                plan["row"],
                plan["state"],
                plan["origin"],
            ),
            daemon=True,
            name="faceid-sheet-person-write",
        ).start()
        return True

    def _sync_apply_worker(self, student_id, name, expected_row, expected_state, origin):
        try:
            service = SheetService(dict(self.cfg), APP_ROOT, self.gateway)
            result, row = service.sync_new_person(
                student_id,
                name,
                expected_row=expected_row,
                expected_state=expected_state,
            )
            self._sheet_sync_busy = False
            self.log(
                f"Đồng bộ Sheet: {name} ({student_id}) ở hàng {row}: "
                + ("đã thêm" if result == "added" else "đã tồn tại")
            )
            self.emit("sync_result", student_id, name, result, row, origin)
        except Exception as exc:
            self._sheet_sync_busy = False
            self.log("CHƯA THÊM ĐƯỢC VÀO GOOGLE SHEET: " + str(exc))
            self.emit("sync_error", str(exc), origin)

    def sync_cloud(self):
        if not self.cloud_manager or not self.gateway.paired:
            raise PermissionError("Vui lòng đăng nhập trước khi đồng bộ.")
        if self._cloud_busy:
            raise RuntimeError("Đang đồng bộ Cloud.")
        self._cloud_busy = True

        def worker():
            try:
                result = self.cloud_manager.sync()
                if result.get("changed_local"):
                    self.refresh_people()
                    self.emit("cloud_changed", result["count"])
                self.log(f"Đồng bộ Cloud thành công: {result['count']} Face ID.")
            except Exception as exc:
                self.emit("error", str(exc))
            finally:
                self._cloud_busy = False

        threading.Thread(target=worker, daemon=True, name="faceid-manual-cloud-sync").start()
        return True

    def preview_sheet(self, link, tab):
        if not self.gateway.is_manager:
            raise PermissionError("Chỉ tài khoản quản lý mới đổi được Google Sheet.")
        if self.camera_mode or self._sheet_sync_busy:
            raise RuntimeError("Dừng camera và hoàn tất thao tác đang chạy trước.")
        link, tab = str(link or "").strip(), str(tab or "").strip()
        if not link or not tab:
            raise ValueError("Nhập link Google Sheet và tên tab.")
        result = self.gateway.preview_sheet(link, tab)
        self._sheet_preview = dict(result)
        self._sheet_preview["link"] = link
        return result

    def commit_sheet_switch(self):
        if not self.gateway.is_manager or self._sheet_preview is None:
            raise PermissionError("Kiểm tra một Sheet mới trước khi xác nhận.")
        if self.camera_mode or self._sheet_sync_busy:
            raise RuntimeError("Dừng camera và hoàn tất thao tác đang chạy trước.")
        preview = self._sheet_preview
        self._sheet_preview = None
        result = self.gateway.switch_sheet(
            preview["spreadsheet_id"],
            preview["tab"],
            preview["expected_version"],
            preview["fingerprint"],
        )
        self.update_sheet_info()
        self.log("Quản lý đã đổi Google Sheet dùng chung trên Cloud.")
        return result

    def test_connection(self):
        if not self.gateway.paired:
            raise PermissionError("Chưa đăng nhập.")

        def worker():
            try:
                data = self.gateway.sheet_check()
                self.log(
                    "Cloud kết nối OK | tab "
                    + str(data["tab"])
                    + " | Phiên bản "
                    + str(data["sheet"]["version"])
                )
            except Exception as exc:
                self.emit("error", str(exc))

        threading.Thread(target=worker, daemon=True, name="faceid-cloud-check").start()
        self.log("Đang kiểm tra Cloud và Google Sheets...")
        return True

    def open_google_sheet(self):
        if not self.gateway.paired:
            raise PermissionError("Chưa đăng nhập.")

        def worker():
            try:
                info = self.gateway.get_status()["sheet"]
                webbrowser.open(
                    "https://docs.google.com/spreadsheets/d/"
                    + info["spreadsheet_id"]
                    + "/edit"
                )
            except Exception as exc:
                self.emit("error", "Không lấy được Sheet hiện hành: " + str(exc))

        threading.Thread(target=worker, daemon=True, name="faceid-open-sheet").start()
        return True

    def set_camera_index(self, index):
        if self.camera_mode:
            raise RuntimeError("Dừng camera trước khi đổi camera.")
        try:
            index = int(index)
        except (TypeError, ValueError) as exc:
            raise ValueError("Chỉ số camera phải là số nguyên từ 0 đến 5.") from exc
        if not 0 <= index <= 5:
            raise ValueError("Chỉ số camera phải từ 0 đến 5.")
        self.cfg["camera_index"] = index
        save_config(self.cfg)
        self.log(f"Đã chọn camera số {index}.")
        return self.get_state()

    def _models_ready(self):
        return (
            (MODELS / "face_detection_yunet_2023mar.onnx").is_file()
            and (MODELS / "face_recognition_sface_2021dec.onnx").is_file()
        )

    def download_models(self):
        if self.camera_mode:
            raise RuntimeError("Dừng camera trước khi tải model AI.")
        if self._model_busy:
            return False
        self._model_busy = True
        self.log("Đang tải model AI về thư mục models (cần Internet)...")
        threading.Thread(
            target=self._download_models_worker,
            daemon=True,
            name="faceid-model-download",
        ).start()
        return True

    def _download_models_worker(self):
        try:
            from urllib.request import Request, urlopen

            MODELS.mkdir(exist_ok=True)
            items = [
                (
                    "face_detection_yunet",
                    "face_detection_yunet_2023mar.onnx",
                    100_000,
                ),
                (
                    "face_recognition_sface",
                    "face_recognition_sface_2021dec.onnx",
                    1_000_000,
                ),
            ]
            for folder, filename, minimum in items:
                target = MODELS / filename
                if target.exists() and target.stat().st_size > minimum:
                    self.log(f"Đã có model {filename}")
                    continue
                url = (
                    "https://github.com/opencv/opencv_zoo/raw/refs/heads/main/"
                    f"models/{folder}/{filename}"
                )
                request = Request(url, headers={"User-Agent": "Mozilla/5.0"})
                temp = MODELS / (filename + ".partial")
                try:
                    with urlopen(request, timeout=100) as response, temp.open("wb") as dest:
                        shutil.copyfileobj(response, dest)
                    if temp.stat().st_size < minimum:
                        raise ValueError("Tệp tải không hợp lệ")
                    temp.replace(target)
                finally:
                    temp.unlink(missing_ok=True)
                self.log(f"Đã tải {filename}")
            self.log("Model AI đã sẵn sàng.")
            self.emit("models_ready")
        except Exception as exc:
            self.emit("error", f"Không tải được model AI: {exc}")
        finally:
            self._model_busy = False

    def cloud_on_change(self):
        if not self.cloud_auto or self.cloud_manager is None:
            return

        def worker():
            try:
                result = self.cloud_manager.sync()
                self.log(f"Cloud tự đồng bộ OK ({result['count']} Face ID).")
            except Exception as exc:
                self.log(
                    f"Cloud chưa đồng bộ: {exc}. Nhấn Đồng bộ Cloud để xử lý."
                )

        threading.Thread(target=worker, daemon=True, name="faceid-cloud-change").start()

    def _camera_worker(self, mode, student_id, name, replace):
        import cv2

        from face_core import (
            FastFaceIndex,
            detect,
            embedding,
            index_registry,
            make_engine,
            open_camera,
        )

        cap = None
        try:
            cfg = dict(self.cfg)
            cv2.setNumThreads(2)
            detector, recognizer = make_engine(MODELS)
            indexed = []
            matcher = None
            if mode == "attend":
                people = read_registry(DATA_FILE)
                indexed = index_registry(people)
                matcher = FastFaceIndex(indexed)
                if not matcher.people:
                    raise RuntimeError("Chưa có dữ liệu khuôn mặt hợp lệ.")
                service = SheetService(cfg, APP_ROOT, self.gateway)
                service.connect()
                today = now_local(cfg).date()
                self.active_date = today
                self.emit("ready", today.strftime("%d/%m/%Y"), "Cloud", False)
                self.log(
                    f"Google Sheets sẵn sàng cho ngày {today.strftime('%d/%m/%Y')}."
                )
                self.writer_thread = threading.Thread(
                    target=self._writer_loop, args=(service,), daemon=True
                )
                self.writer_thread.start()
            cap = open_camera(cfg.get("camera_index", 0))
            self.emit(
                "state",
                "Camera đang chạy" if mode == "attend" else "Đang đăng ký Face ID",
                "#078653",
            )
            features = []
            last_sample = 0.0
            last_picture = 0.0
            last_inference = -1.0
            last_annotations = []
            ai_fps = max(3, min(15, int(cfg.get("ai_fps", 8))))
            preview_fps = max(4, min(20, int(cfg.get("preview_fps", 10))))
            preview_w = max(360, min(760, int(cfg.get("preview_width", 560))))
            inference_period = 1.0 / ai_fps
            preview_period = 1.0 / preview_fps
            streak = {person_id: 0 for person_id, _, _ in indexed}

            while not self.stop_event.is_set():
                success, frame = cap.read()
                if not success:
                    raise RuntimeError(
                        "Camera bị ngắt. Thử đóng các ứng dụng khác đang dùng camera."
                    )
                frame = cv2.flip(frame, 1)
                now_tick = time.monotonic()
                run_ai = (
                    now_tick - last_inference >= inference_period
                    or (
                        mode == "register"
                        and self.capture_request.is_set()
                        and now_tick - last_sample >= 0.55
                    )
                )
                if run_ai:
                    last_inference = now_tick
                    faces = detect(detector, frame)
                    last_annotations = []
                    seen = set()
                    if mode == "register":
                        for face in faces:
                            last_annotations.append((face, "FACE", (70, 200, 255)))
                        if (
                            self.capture_request.is_set()
                            and now_tick - last_sample >= 0.55
                        ):
                            self.capture_request.clear()
                            if len(faces) != 1:
                                self.emit(
                                    "log",
                                    "Hãy để đúng một khuôn mặt trong camera rồi chụp lại.",
                                )
                            else:
                                feat = embedding(recognizer, frame, faces[0]).reshape(-1)
                                features.append(feat.astype(float).tolist())
                                last_sample = now_tick
                                self.emit("captured", len(features))
                                if len(features) == 5:
                                    upsert_person(
                                        DATA_FILE,
                                        student_id,
                                        name,
                                        features,
                                        overwrite=replace,
                                    )
                                    self.refresh_people()
                                    self.emit("registered", student_id, name)
                                    self.cloud_on_change()
                                    self._start_sheet_sync(
                                        student_id, name, "registration"
                                    )
                                    break
                    else:
                        if self.active_date != now_local(cfg).date():
                            self.active_date = now_local(cfg).date()
                            with self.lock:
                                self.checked.clear()
                                self.pending.clear()
                                self.retry_after.clear()
                            streak = {key: 0 for key in streak}
                            self.emit(
                                "log",
                                "Đã qua ngày mới; sẽ tự tạo cột ngày khi có người điểm danh.",
                            )
                        for face in faces:
                            feat = embedding(recognizer, frame, face)
                            result = matcher.match(
                                feat,
                                float(cfg.get("recognition_threshold", 0.5)),
                                float(cfg.get("second_best_margin", 0.05)),
                            )
                            if not result:
                                last_annotations.append(
                                    (face, "UNKNOWN", (60, 70, 250))
                                )
                                continue
                            person_id, person, score = result
                            seen.add(person_id)
                            with self.lock:
                                done = (self.active_date, person_id) in self.checked
                            last_annotations.append(
                                (
                                    face,
                                    f"{person_id}: {'OK' if done else format(score, '.2f')}",
                                    (35, 200, 90),
                                )
                            )
                        for key in streak:
                            streak[key] = streak[key] + 1 if key in seen else 0
                        for person_id, person, _ in indexed:
                            if streak[person_id] < int(cfg.get("frames_required", 4)):
                                continue
                            with self.lock:
                                key = (self.active_date, person_id)
                                ready = (
                                    key not in self.checked
                                    and key not in self.pending
                                    and time.monotonic()
                                    >= self.retry_after.get(key, 0.0)
                                )
                                if ready:
                                    self.pending.add(key)
                            if ready:
                                self.mark_requests.put(
                                    (person_id, person, now_local(cfg).date())
                                )

                if now_tick - last_picture >= preview_period:
                    for face, label, color in last_annotations:
                        self._draw_face(cv2, frame, face, label, color)
                    cv2.putText(
                        frame,
                        "REGISTER" if mode == "register" else "ATTENDANCE",
                        (10, 26),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.55,
                        (225, 240, 250),
                        2,
                    )
                    height, width = frame.shape[:2]
                    fitted_width = min(
                        preview_w,
                        int(430 * width / max(1, height)),
                    )
                    preview = cv2.resize(
                        frame,
                        (
                            fitted_width,
                            max(1, int(fitted_width * height / width)),
                        ),
                        interpolation=cv2.INTER_AREA,
                    )
                    ok, encoded = cv2.imencode(
                        ".jpg",
                        preview,
                        [cv2.IMWRITE_JPEG_QUALITY, 78],
                    )
                    if ok:
                        data = "data:image/jpeg;base64," + base64.b64encode(
                            encoded
                        ).decode("ascii")
                        with self._frame_lock:
                            self._latest_frame = data
                            self._frame_sequence += 1
                    last_picture = now_tick
        except Exception as exc:
            self.emit("error", str(exc))
            self.emit(
                "log",
                "Chi tiết: " + traceback.format_exc().splitlines()[-1],
            )
        finally:
            if cap is not None:
                cap.release()
            self.stop_event.set()
            if self.writer_thread and self.writer_thread.is_alive():
                self.writer_thread.join(timeout=5)
            self.emit("stopped")

    @staticmethod
    def _draw_face(cv2, frame, face, label, color):
        x, y, width, height = map(int, face[:4])
        cv2.rectangle(frame, (x, y), (x + width, y + height), color, 2)
        cv2.putText(
            frame,
            label,
            (max(0, x), max(22, y - 8)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.62,
            color,
            2,
            cv2.LINE_AA,
        )

    def _writer_loop(self, service):
        while not self.stop_event.is_set() or not self.mark_requests.empty():
            try:
                student_id, name, today = self.mark_requests.get(timeout=0.3)
            except queue.Empty:
                continue
            try:
                result, address = service.mark(student_id, name, today)
                with self.lock:
                    self.checked.add((today, student_id))
                self.emit("attended", student_id, name, result, address)
                self.log(
                    f"{name} [{student_id}] · {address}: "
                    + ("đã ghi 1" if result == "new" else "đã có 1")
                )
            except Exception as exc:
                with self.lock:
                    self.retry_after[(today, student_id)] = time.monotonic() + 20
                self.log(
                    f"CHƯA GHI {name} ({student_id}): {exc}. "
                    "Sẽ thử lại khi còn nhận diện."
                )
            finally:
                with self.lock:
                    self.pending.discard((today, student_id))
                self.mark_requests.task_done()

    def close_window(self):
        self.is_closing = True
        self.stop_event.set()
        self.capture_request.clear()
        if not self.camera_mode:
            clear_session_key()
            self.gateway.logout()


def main():
    import webview

    index_file = UI_ROOT / "index.html"
    if not index_file.is_file():
        raise FileNotFoundError(
            "React UI is not built. Run `npm ci` and `npm run build` in "
            f"{APP_ROOT / 'ui'} before starting the app."
        )
    icon_file = ASSET_ROOT / "taekwondo_uit_logo.ico"
    app = FaceAttendanceApp()
    window = webview.create_window(
        "Face ID | Điểm danh tập luyện",
        url=index_file.resolve().as_uri(),
        js_api=app,
        width=1480,
        height=920,
        min_size=(760, 600),
        background_color="#f4f8fc",
        text_select=True,
    )
    window.events.closing += app.close_window
    webview.start(icon=str(icon_file), private_mode=True)
    if app.camera_mode:
        app.stop_event.set()
    if app.vision_thread and app.vision_thread.is_alive():
        app.vision_thread.join()
    clear_session_key()
    app.gateway.logout()


if __name__ == "__main__":
    main()
