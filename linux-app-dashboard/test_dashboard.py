import http.client
import json
import subprocess
import threading
import unittest
from unittest.mock import patch

import server


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.httpd = server.create_server(0, server.ROOT / "apps.json")
        self.worker = threading.Thread(target=self.httpd.serve_forever)
        self.worker.start()
        self.addCleanup(self.worker.join)
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(self.httpd.shutdown)
        self.origin = f"http://127.0.0.1:{self.httpd.server_port}"

    def request(self, method, path, headers=None):
        client = http.client.HTTPConnection("127.0.0.1", self.httpd.server_port, timeout=3)
        try:
            client.request(method, path, headers=headers or {})
            response = client.getresponse()
            return response.status, response.read()
        finally:
            client.close()

    def test_static_assets_and_health(self):
        for path in ("/", "/health", "/dashboard.js", "/dashboard.css"):
            with self.subTest(path=path):
                self.assertEqual(self.request("GET", path)[0], 200)

    @patch("server.systemctl")
    def test_inventory(self, ctl):
        ctl.return_value = subprocess.CompletedProcess([], 0, "LoadState=loaded\nActiveState=active\n")
        status, raw = self.request("GET", "/api/apps")
        self.assertEqual(status, 200)
        data = json.loads(raw)
        apps = {app["id"]: app for app in data["apps"]}
        self.assertEqual(apps["wallprint"]["status"], "active")
        self.assertEqual(apps["kd-training"]["status"], "unconfigured")
        self.assertGreater(data["diskTotal"], 0)

    @patch("server.systemctl")
    def test_lifecycle(self, ctl):
        ctl.return_value = subprocess.CompletedProcess([], 0, "LoadState=loaded\nActiveState=active\n")
        for action in ("start", "stop", "restart"):
            with self.subTest(action=action):
                result, _ = self.request("POST", f"/api/apps/wallprint/{action}", {"Origin": self.origin})
                self.assertEqual(result, 200)
                ctl.assert_any_call(action, "wallprint-studio.service")

    @patch("server.systemctl")
    def test_foreign_and_unconfigured_requests(self, ctl):
        self.assertEqual(self.request("GET", "/", {"Host": "example.org"})[0], 403)
        self.assertEqual(self.request("POST", "/api/apps/wallprint/stop")[0], 403)
        self.assertEqual(self.request("POST", "/api/apps/kd-training/start", {"Origin": self.origin})[0], 404)
        ctl.assert_not_called()

    @patch("server.systemctl", side_effect=FileNotFoundError)
    def test_systemd_unavailable(self, ctl):
        status, _ = self.request("POST", "/api/apps/wallprint/restart", {"Origin": self.origin})
        self.assertEqual(status, 409)


if __name__ == "__main__":
    unittest.main()
