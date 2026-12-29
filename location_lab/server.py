"""A loopback-only HTTP server for the Location Lab interface."""

from __future__ import annotations

import argparse
import json
import logging
import math
import mimetypes
import os
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen

from .device import DeviceBridge
from .routing import route as build_route


PROJECT_ROOT = Path(__file__).resolve().parent.parent
RESOURCE_ROOT = Path(getattr(sys, "_MEIPASS", PROJECT_ROOT))
UI_ROOT = RESOURCE_ROOT / "ui"
ICON_PATH = (
    RESOURCE_ROOT / "locationlab.ico"
    if getattr(sys, "frozen", False)
    else PROJECT_ROOT / "packaging" / "locationlab.ico"
)
MAX_REQUEST_BYTES = 8_192
APP_USER_MODEL_ID = "LocationLab.Desktop"
_WINDOW_ICON_HANDLES: list[int] = []


def _data_directory() -> Path:
    if sys.platform == "win32":
        base = os.environ.get("LOCALAPPDATA")
        return (Path(base) if base else Path.home() / "AppData" / "Local") / "LocationLab"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "LocationLab"
    base = os.environ.get("XDG_STATE_HOME")
    return (Path(base) if base else Path.home() / ".local" / "state") / "LocationLab"


LOG_PATH = _data_directory() / "LocationLab.log"
_LOG_STREAM: Any = None


def _configure_logging() -> None:
    global _LOG_STREAM
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    _LOG_STREAM = LOG_PATH.open("a", encoding="utf-8", buffering=1)
    sys.stdout = _LOG_STREAM
    sys.stderr = _LOG_STREAM
    logging.basicConfig(
        stream=_LOG_STREAM,
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(threadName)s %(name)s: %(message)s",
    )


class LocationLabServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, address: tuple[str, int], bridge: Any | None) -> None:
        self.bridge = bridge
        self.focus_window: Callable[[], None] | None = None
        super().__init__(address, RequestHandler)


class RequestHandler(BaseHTTPRequestHandler):
    server: LocationLabServer
    protocol_version = "HTTP/1.1"

    def do_GET(self) -> None:
        parsed = urlsplit(self.path)
        if parsed.path == "/api/status":
            if not self._check_local_request():
                self._json_response(403, {"ok": False, "error": "Open Location Lab on this computer."})
                return
            self._json_response(200, {"ok": True, "device": self.server.bridge.snapshot()})
            return
        if parsed.path == "/api/info":
            if not self._check_local_request():
                self._json_response(403, {"ok": False, "error": "Open Location Lab on this computer."})
                return
            self._json_response(200, {"ok": True, "log_file": str(LOG_PATH)})
            return
        if parsed.path == "/api/focus":
            if not self._check_local_request():
                self._json_response(403, {"ok": False, "error": "Open Location Lab on this computer."})
                return
            if not self.server.focus_window:
                self._json_response(409, {"ok": False, "error": "The existing instance has no app window to focus."})
                return
            self.server.focus_window()
            self._json_response(200, {"ok": True})
            return
        if parsed.path.startswith("/api/"):
            self._json_response(404, {"ok": False, "error": "Unknown API endpoint."})
            return
        self._serve_ui(parsed.path)

    def do_POST(self) -> None:
        if not self._check_local_request():
            self._json_response(403, {"ok": False, "error": "This app accepts commands from its local interface only."})
            return
        body = self._read_json()
        if body is None:
            return
        route = urlsplit(self.path).path
        try:
            if route == "/api/location":
                latitude = _coordinate(body, "latitude", -90, 90)
                longitude = _coordinate(body, "longitude", -180, 180)
                self.server.bridge.set_location(latitude, longitude)
                self._json_response(200, {"ok": True, "latitude": latitude, "longitude": longitude})
            elif route == "/api/route":
                self._json_response(200, {"ok": True, "points": build_route(body)})
            elif route == "/api/clear":
                self.server.bridge.clear()
                self._json_response(200, {"ok": True})
            else:
                self._json_response(404, {"ok": False, "error": "Unknown API endpoint."})
        except (ValueError, RuntimeError) as exc:
            self._json_response(
                409,
                {
                    "ok": False,
                    "error": str(exc),
                    "details": getattr(exc, "details", str(exc)),
                },
            )

    def do_OPTIONS(self) -> None:
        self._json_response(405, {"ok": False, "error": "This local endpoint does not accept cross-origin requests."})

    def log_message(self, fmt: str, *args: Any) -> None:
        if self.path.startswith("/api/"):
            logging.info("%s local API request", self.command)
        else:
            logging.info("HTTP %s %s", self.command, self.path)

    def _check_local_request(self) -> bool:
        origin = self.headers.get("Origin")
        host = self.headers.get("Host", "")
        expected = f"127.0.0.1:{self.server.server_port}"
        if host not in (expected, f"localhost:{self.server.server_port}"):
            return False
        if origin is None:
            return True
        return origin in (
            f"http://127.0.0.1:{self.server.server_port}",
            f"http://localhost:{self.server.server_port}",
        )

    def _read_json(self) -> dict[str, Any] | None:
        content_type = self.headers.get_content_type()
        if content_type != "application/json":
            self._json_response(415, {"ok": False, "error": "Send a JSON request from the local interface."})
            return None
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = MAX_REQUEST_BYTES + 1
        if length <= 0 or length > MAX_REQUEST_BYTES:
            self._json_response(413, {"ok": False, "error": "The request size is invalid."})
            return None
        try:
            data = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._json_response(400, {"ok": False, "error": "The request JSON could not be read."})
            return None
        if not isinstance(data, dict):
            self._json_response(400, {"ok": False, "error": "The request body must be an object."})
            return None
        return data

    def _json_response(self, status: int, data: dict[str, Any]) -> None:
        payload = json.dumps(data, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self._security_headers()
        self.end_headers()
        self.wfile.write(payload)

    def _serve_ui(self, requested_path: str) -> None:
        decoded = unquote(requested_path)
        if decoded in ("", "/"):
            decoded = "/index.html"
        candidate = (UI_ROOT / decoded.lstrip("/")).resolve()
        try:
            candidate.relative_to(UI_ROOT.resolve())
        except ValueError:
            self.send_error(404)
            return
        if not candidate.is_file():
            self.send_error(404)
            return
        content = candidate.read_bytes()
        content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        if candidate.suffix == ".js":
            content_type = "text/javascript"
        elif candidate.suffix.lower() == ".ico":
            content_type = "image/x-icon"
        self.send_response(200)
        if content_type.startswith("text/") or content_type in ("application/javascript", "application/json"):
            content_type = f"{content_type}; charset=utf-8"
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self._security_headers()
        self.end_headers()
        self.wfile.write(content)

    def _security_headers(self) -> None:
        port = self.server.server_port
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; "
            "img-src 'self' https://tile.openstreetmap.org data:; "
            "style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://photon.komoot.io; "
            "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        )


def _coordinate(body: dict[str, Any], name: str, minimum: float, maximum: float) -> float:
    value = body.get(name)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"{name.title()} must be a number.")
    number = float(value)
    if not minimum <= number <= maximum:
        raise ValueError(f"{name.title()} must be between {minimum:g} and {maximum:g}.")
    return number


def _open_browser(port: int) -> None:
    url = f"http://127.0.0.1:{port}/"
    threading.Timer(0.7, lambda: webbrowser.open(url)).start()


class WindowApi:
    def __init__(self, server: LocationLabServer) -> None:
        self.server = server
        self.window: Any = None
        self.exit_confirmed = False
        self.ui_loaded = False
        self.pending_exit_request = False

    def confirm_exit(self) -> bool:
        self.exit_confirmed = True
        return True

    def on_loaded(self) -> None:
        self.ui_loaded = True
        if sys.platform == "win32":
            try:
                _set_windows_window_icon(self.window)
            except Exception:
                logging.exception("Could not apply the Location Lab window icon")
        if self.pending_exit_request:
            self._request_exit_in_ui()

    def on_closing(self) -> bool:
        if self.exit_confirmed or not self.server.bridge.snapshot()["simulation_active"]:
            return True
        self.pending_exit_request = True
        if self.ui_loaded:
            self._request_exit_in_ui()
        return False

    def _request_exit_in_ui(self) -> None:
        self.pending_exit_request = False
        try:
            self.window.evaluate_js("window.locationLab.requestExitFromHost()")
        except Exception:
            logging.exception("Could not display the close confirmation in the app window")

    def focus(self) -> None:
        try:
            self.window.restore()
            self.window.show()
            self.window.on_top = True
            self.window.on_top = False
        except Exception:
            logging.exception("Could not focus the existing app window")


def _run_native_window(server: LocationLabServer) -> bool:
    try:
        import webview
    except ImportError:
        logging.info("pywebview is unavailable; using the browser interface")
        return False

    api = WindowApi(server)
    try:
        if sys.platform == "win32":
            _set_windows_app_user_model_id()
        window = webview.create_window(
            "Location Lab",
            f"http://127.0.0.1:{server.server_port}/",
            width=1440,
            height=940,
            min_size=(900, 650),
            js_api=api,
        )
        api.window = window
        window.events.loaded += api.on_loaded
        window.events.closing += api.on_closing
        server.focus_window = api.focus
        options = {
            "private_mode": False,
            "storage_path": str(_data_directory() / "WebViewData"),
        }
        if sys.platform == "win32":
            options["icon"] = str(ICON_PATH)
        webview.start(**options)
        return True
    except Exception:
        logging.exception("Could not start the native app window")
        return False


def _set_windows_app_user_model_id() -> None:
    import ctypes

    shell32 = ctypes.WinDLL("shell32", use_last_error=True)
    set_app_id = shell32.SetCurrentProcessExplicitAppUserModelID
    set_app_id.argtypes = [ctypes.c_wchar_p]
    set_app_id.restype = ctypes.c_long
    result = set_app_id(APP_USER_MODEL_ID)
    if result != 0:
        logging.error("Could not set the Windows AppUserModelID (HRESULT 0x%08X)", result & 0xFFFFFFFF)


def _set_windows_window_icon(window: Any) -> None:
    import ctypes
    from ctypes import wintypes

    if not ICON_PATH.is_file():
        raise FileNotFoundError(ICON_PATH)
    native_window = getattr(window, "native", None)
    if native_window is None:
        raise RuntimeError("The native app window is not available yet.")
    hwnd = int(native_window.Handle.ToInt64())
    if not hwnd:
        raise RuntimeError("The native app window has no Windows handle.")

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    user32.GetSystemMetrics.argtypes = [ctypes.c_int]
    user32.GetSystemMetrics.restype = ctypes.c_int
    user32.LoadImageW.argtypes = [
        wintypes.HINSTANCE,
        wintypes.LPCWSTR,
        wintypes.UINT,
        ctypes.c_int,
        ctypes.c_int,
        wintypes.UINT,
    ]
    user32.LoadImageW.restype = wintypes.HANDLE
    user32.SendMessageW.argtypes = [
        wintypes.HWND,
        wintypes.UINT,
        ctypes.c_size_t,
        ctypes.c_ssize_t,
    ]
    user32.SendMessageW.restype = ctypes.c_ssize_t
    user32.DestroyIcon.argtypes = [wintypes.HANDLE]
    user32.DestroyIcon.restype = wintypes.BOOL

    icon_path = str(ICON_PATH)
    load_from_file = 0x0010
    large_icon = user32.LoadImageW(
        None,
        icon_path,
        1,
        user32.GetSystemMetrics(11) or 32,
        user32.GetSystemMetrics(12) or 32,
        load_from_file,
    )
    small_icon = user32.LoadImageW(
        None,
        icon_path,
        1,
        user32.GetSystemMetrics(49) or 16,
        user32.GetSystemMetrics(50) or 16,
        load_from_file,
    )
    if not large_icon or not small_icon:
        if large_icon:
            user32.DestroyIcon(large_icon)
        if small_icon:
            user32.DestroyIcon(small_icon)
        raise ctypes.WinError(ctypes.get_last_error())

    user32.SendMessageW(hwnd, 0x0080, 1, large_icon)
    user32.SendMessageW(hwnd, 0x0080, 0, small_icon)
    _WINDOW_ICON_HANDLES.extend((large_icon, small_icon))
    logging.info("Applied the Location Lab icon to the native window")


def _focus_existing_instance(port: int) -> bool:
    url = f"http://127.0.0.1:{port}/api/focus"
    for _ in range(20):
        try:
            with urlopen(url, timeout=1) as response:
                return response.status == 200 and json.loads(response.read()).get("ok") is True
        except HTTPError as exc:
            if exc.code == 404:
                return False
            time.sleep(0.25)
        except URLError:
            time.sleep(0.25)
        except ValueError:
            return False
    return False


def _show_startup_error(message: str) -> None:
    full_message = f"{message}\n\nLocation Lab log: {LOG_PATH}"
    if sys.platform == "win32":
        try:
            import ctypes

            ctypes.windll.user32.MessageBoxW(None, full_message, "Location Lab", 0x10)
            return
        except Exception:
            logging.exception("Could not display the startup error dialog")
    print(full_message, file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Location Lab local device companion.")
    parser.add_argument("--port", type=int, default=8765, help="Local interface port (default: 8765).")
    parser.add_argument("--no-browser", action="store_true", help="Run the local server without opening a window or browser.")
    args = parser.parse_args()

    try:
        _configure_logging()
    except OSError as exc:
        _show_startup_error(f"Location Lab could not create its log file: {exc}")
        return

    try:
        server = LocationLabServer(("127.0.0.1", args.port), None)
    except OSError as exc:
        if _focus_existing_instance(args.port):
            return
        logging.exception("Could not bind the local interface")
        _show_startup_error(f"Could not start on 127.0.0.1:{args.port}: {exc}")
        return
    try:
        server.bridge = DeviceBridge()
    except Exception as exc:
        server.server_close()
        logging.exception("Could not start the device service")
        _show_startup_error(f"Location Lab could not start its device service: {exc}")
        return

    logging.info("Location Lab is running at http://127.0.0.1:%s/", server.server_port)
    logging.info("Device commands stay on this PC and its USB-connected device.")
    server_thread = threading.Thread(
        target=server.serve_forever,
        kwargs={"poll_interval": 0.4},
        name="location-http",
        daemon=True,
    )
    server_thread.start()
    try:
        if args.no_browser:
            server_thread.join()
        elif not _run_native_window(server):
            if sys.platform == "win32":
                _show_startup_error("Location Lab could not open its app window. Install or update the Microsoft WebView2 Runtime.")
            else:
                logging.info("Opening the browser fallback")
                server.focus_window = lambda: webbrowser.open(f"http://127.0.0.1:{server.server_port}/")
                _open_browser(server.server_port)
                server_thread.join()
    except KeyboardInterrupt:
        logging.info("Stopping Location Lab; a simulated location may remain set")
    finally:
        if server_thread.is_alive():
            server.shutdown()
        server.server_close()
        server.bridge.close()


if __name__ == "__main__":
    main()
