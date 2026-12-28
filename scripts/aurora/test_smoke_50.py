"""Local-only functional checks; never reads credentials or contacts production."""
import csv
import hashlib
import http.server
import importlib.util
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import urllib.request
import uuid
import zipfile

SPEC = importlib.util.spec_from_file_location("aurora_smoke50", Path(__file__).with_name("smoke-50.py"))
smoke = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = smoke
SPEC.loader.exec_module(smoke)


class Api(http.server.BaseHTTPRequestHandler):
    destination = ""
    foreign_hits = 0

    def log_message(self, *_args):
        pass

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Set-Cookie", "aurora-synthetic=session-synthetic; HttpOnly; Path=/")
        self.end_headers()
        self.wfile.write(b'{"ok":true}')

    def do_GET(self):
        if self.path == "/api/aurora/redirect":
            self.send_response(302)
            self.send_header("Location", self.destination)
            self.end_headers()
            return
        if self.path == "/api/aurora/foreign":
            type(self).foreign_hits += 1
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"cookie_present": self.headers.get("Cookie") == "aurora-synthetic=session-synthetic"}).encode())


def fake_config():
    first, second = str(uuid.uuid4()), str(uuid.uuid4())
    users = {role: {"username": "synthetic." + role, "password": "synthetic-private-value", "id": str(uuid.uuid4()), "workspace_id": second if role == "foreign" else first} for role in smoke.ROLES}
    return {"base_url": "https://synthetic.example.invalid/aurora-rh", "run_id": "local-test-run", "users": users}


class SmokeTests(unittest.TestCase):
    def test_real_http_cookie_session_and_cross_origin_redirect_block(self):
        first = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Api)
        second = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Api)
        for server in (first, second):
            threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            base = f"http://127.0.0.1:{first.server_port}"
            Api.destination = f"http://127.0.0.1:{second.server_port}/api/aurora/foreign"
            Api.foreign_hits = 0
            client = smoke.Client(base)
            self.assertEqual(client.request("POST", "/api/aurora/auth", {"username": "synthetic", "password": "synthetic"}).status, 200)
            client.next_request = 0
            self.assertTrue(client.request("GET", "/api/aurora/session").json()["cookie_present"])
            client.next_request = 0
            with self.assertRaisesRegex(smoke.CheckFailure, "redirect_blocked"):
                client.request("GET", "/api/aurora/redirect")
            self.assertEqual(Api.foreign_hits, 0)
        finally:
            first.shutdown(); second.shutdown(); first.server_close(); second.server_close()

    def test_refuses_cleartext_remote_or_embedded_credentials(self):
        for value in ("http://example.invalid", "https://name:secret@example.invalid", "file:///tmp/test"):
            with self.assertRaises(smoke.CheckFailure):
                smoke.origin_of(value)

    def test_multipart_preserves_file_bytes_and_rejects_header_injection(self):
        body, kind = smoke.multipart({"category": "CV"}, "synthetic.txt", b"Synthetic\r\noriginal\n")
        self.assertIn(b"Synthetic\r\noriginal\n", body)
        self.assertIn("boundary=AuroraSynthetic", kind)
        with self.assertRaises(smoke.CheckFailure):
            smoke.multipart({}, 'bad"\r\nX-Header: bad', b"Synthetic")

    def test_zip_over_payload_limit_checks_exact_bytes_index_and_hashes(self):
        originals = {str(uuid.uuid4()): b"A" * (3 * 1024 * 1024), str(uuid.uuid4()): b"B" * (3 * 1024 * 1024)}
        buffer = io.BytesIO()
        index = io.StringIO()
        writer = csv.writer(index)
        writer.writerow(["Archivo", "ID", "Vinculo", "Bytes", "SHA256", "Huella original"])
        with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_STORED) as archive:
            archive.writestr("informe.pdf", b"%PDF-synthetic")
            for document_id, content in originals.items():
                name = "originales/" + document_id + ".txt"
                digest = hashlib.sha256(content).hexdigest()
                archive.writestr(name, content)
                writer.writerow([name, document_id, "synthetic", len(content), digest, digest])
            archive.writestr("indice.csv", index.getvalue().encode("utf-8-sig"))
        result = smoke.Result(200, buffer.getvalue(), {"content-type": "application/zip", "cache-control": "private, no-store"}, 1)
        facts = smoke.validate_archive(result, originals)
        self.assertGreater(facts["bytes"], 4.5 * 1024 * 1024)
        self.assertEqual(facts["originals_verified"], 2)
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_original_bytes_changed"):
            smoke.validate_archive(result, {key: b"Changed" for key in originals})
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_unexpected_or_missing_originals"):
            smoke.validate_archive(result, {})

    def test_reports_no_credentials_and_continues_independent_checks(self):
        with tempfile.TemporaryDirectory() as folder:
            report = Path(folder) / "report.json"
            runner = smoke.Smoke(fake_config(), report)
            def fail():
                raise ValueError("synthetic-private-value; response/cookie must not be emitted")
            runner.check("failure", fail)
            runner.check("dependent", lambda: {}, ("candidate",))
            runner.check("independent", lambda: {"status": 200})
            data = report.read_text()
            self.assertNotIn("synthetic-private-value", data)
            self.assertNotIn("response/cookie", data)
            self.assertEqual([c["result"] for c in json.loads(data)["checks"]], ["fail", "blocked", "pass"])
            self.assertEqual(report.stat().st_mode & 0o777, 0o600)
            self.assertEqual(runner.ident("candidate"), runner.ident("candidate"))
            self.assertNotEqual(runner.ident("candidate"), runner.ident("document"))

    def test_rejects_misconfigured_workspace_accounts_before_any_request(self):
        with tempfile.TemporaryDirectory() as folder:
            config = fake_config()
            config["users"]["foreign"]["workspace_id"] = config["users"]["admin"]["workspace_id"]
            with self.assertRaisesRegex(smoke.CheckFailure, "invalid_test_workspace_layout"):
                smoke.Smoke(config, Path(folder) / "report.json")


if __name__ == "__main__":
    unittest.main()
