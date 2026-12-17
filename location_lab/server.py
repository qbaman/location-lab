"""A loopback-only HTTP server for the Location Lab interface."""

from __future__ import annotations

import argparse
import json
import math
import mimetypes
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

from .device import DeviceBridge


PROJECT_ROOT = Path(__file__).resolve().parent.parent
UI_ROOT = Path(getattr(sys, "_MEIPASS", PROJECT_ROOT)) / "ui"
MAX_REQUEST_BYTES = 8_192


class LocationLabServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, address: tuple[str, int], bridge: DeviceBridge) -> None:
        self.bridge = bridge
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
            elif route == "/api/clear":
                self.server.bridge.clear()
                self._json_response(200, {"ok": True})
            else:
                self._json_response(404, {"ok": False, "error": "Unknown API endpoint."})
        except (ValueError, RuntimeError) as exc:
            self._json_response(409, {"ok": False, "error": str(exc)})

    def do_OPTIONS(self) -> None:
        self._json_response(405, {"ok": False, "error": "This local endpoint does not accept cross-origin requests."})

    def log_message(self, fmt: str, *args: Any) -> None:
        # Keep precise coordinates out of routine console logging.
        if self.path.startswith("/api/"):
            print(f"[location-lab] {self.command} local API request")
        else:
            super().log_message(fmt, *args)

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
        self.send_response(200)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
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


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Location Lab local device companion.")
    parser.add_argument("--port", type=int, default=8765, help="Local interface port (default: 8765).")
    parser.add_argument("--no-browser", action="store_true", help="Do not open the interface automatically.")
    args = parser.parse_args()

    bridge = DeviceBridge()
    try:
        server = LocationLabServer(("127.0.0.1", args.port), bridge)
    except OSError as exc:
        bridge.close()
        raise SystemExit(f"Could not start on 127.0.0.1:{args.port}: {exc}") from exc

    print(f"Location Lab is running at http://127.0.0.1:{server.server_port}/")
    print("Device commands stay on this PC and its USB-connected device.")
    if not args.no_browser:
        _open_browser(server.server_port)
    try:
        server.serve_forever(poll_interval=0.4)
    except KeyboardInterrupt:
        print("\nStopping Location Lab. A simulated location may remain set; restart the device or toggle Location Services to reset it.")
    finally:
        server.server_close()
        bridge.close()


if __name__ == "__main__":
    main()
