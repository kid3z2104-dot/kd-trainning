import argparse
import json
import os
import re
import shutil
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
UNIT = re.compile(r"[a-z][a-z0-9-]{0,60}\.service")
ACTIONS = {"start", "stop", "restart"}
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/dashboard.js": ("dashboard.js", "text/javascript; charset=utf-8"),
    "/dashboard.css": ("dashboard.css", "text/css; charset=utf-8"),
}


def systemctl(action, unit):
    return subprocess.run(
        ["systemctl", "--user", action, unit],
        capture_output=True, text=True, timeout=8, check=False,
    )


def service_status(unit):
    if not unit:
        return "unconfigured"
    try:
        result = systemctl("show", unit)
    except (OSError, subprocess.TimeoutExpired):
        return "unavailable"
    if result.returncode:
        return "unavailable"
    properties = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
    if properties.get("LoadState") != "loaded":
        return "unconfigured"
    return properties.get("ActiveState", "unavailable")


def load_apps(path):
    apps = json.loads(path.read_text(encoding="utf-8"))["apps"]
    by_id = {}
    for app in apps:
        app_id = app["id"]
        unit = app.get("unit")
        if not re.fullmatch(r"[a-z][a-z0-9-]{0,60}", app_id) or app_id in by_id:
            raise ValueError(f"Invalid or duplicate app ID: {app_id}")
        if unit is not None and not UNIT.fullmatch(unit):
            raise ValueError(f"Invalid systemd unit for {app_id}")
        by_id[app_id] = {key: app[key] for key in ("id", "name", "note")}
        by_id[app_id]["unit"] = unit
    return by_id


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, payload, content_type="application/json; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def json(self, status, payload):
        self.reply(status, json.dumps(payload, ensure_ascii=False).encode())

    def local_host(self):
        return self.headers.get("Host") in self.server.local_hosts

    def do_GET(self):
        if not self.local_host():
            return self.json(403, {"error": "Host không được phép."})
        path = urlsplit(self.path).path
        if path in ASSETS:
            filename, content_type = ASSETS[path]
            return self.reply(200, (ROOT / filename).read_bytes(), content_type)
        if path == "/health":
            return self.json(200, {"ok": True})
        if path == "/api/apps":
            apps = [
                {**app, "status": service_status(app["unit"])}
                for app in self.server.apps.values()
            ]
            disk = shutil.disk_usage(self.server.config_dir)
            return self.json(200, {"apps": apps, "diskFree": disk.free, "diskTotal": disk.total})
        return self.json(404, {"error": "Không tìm thấy."})

    def do_POST(self):
        host = self.headers.get("Host")
        if not self.local_host() or self.headers.get("Origin") != f"http://{host}":
            return self.json(403, {"error": "Yêu cầu phải đến từ dashboard."})
        route = re.fullmatch(r"/api/apps/([a-z0-9-]+)/(start|stop|restart)", self.path)
        if not route:
            return self.json(404, {"error": "Không tìm thấy thao tác."})
        app = self.server.apps.get(route[1])
        unit = app and app["unit"]
        if not unit or route[2] not in ACTIONS:
            return self.json(404, {"error": "App chưa có cấu hình chạy."})
        if service_status(unit) in {"unconfigured", "unavailable"}:
            return self.json(409, {"error": "Systemd chưa sẵn sàng cho app này."})
        try:
            result = systemctl(route[2], unit)
        except (OSError, subprocess.TimeoutExpired):
            return self.json(503, {"error": "Không nhận được phản hồi từ systemd. Hãy cập nhật trạng thái."})
        if result.returncode:
            return self.json(409, {"error": "Systemd từ chối thao tác. Kiểm tra nhật ký dịch vụ."})
        return self.json(200, {"status": service_status(unit)})


def create_server(port, config_path):
    apps = load_apps(config_path)
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.apps = apps
    server.config_dir = config_path.resolve().parent
    port = server.server_port
    server.local_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Dashboard điều khiển app Linux")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--config", type=Path, default=ROOT / "apps.json")
    args = parser.parse_args()
    with create_server(args.port, args.config) as server:
        print(f"http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()

