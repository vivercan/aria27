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
from unittest.mock import patch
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


def zip_result(originals, mutate_index=None, extras=None):
    buffer = io.BytesIO()
    rows = [["Archivo", "ID", "Vinculo", "Bytes", "SHA256", "Huella original"]]
    files = {"informe.pdf": b"%PDF-synthetic", "LEEME.txt": b"Synthetic acceptance fixture"}
    for document_id, content in originals.items():
        name = "originales/" + document_id + ".txt"
        digest = hashlib.sha256(content).hexdigest()
        files[name] = content
        rows.append([name, document_id, "synthetic", str(len(content)), digest, digest])
    if mutate_index:
        mutate_index(rows)
    index = io.StringIO(); csv.writer(index).writerows(rows)
    files["indice.csv"] = index.getvalue().encode("utf-8-sig")
    files.update(extras or {})
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_STORED) as archive:
        for name, content in files.items():
            archive.writestr(name, content)
    return smoke.Result(200, buffer.getvalue(), {"content-type": "application/zip", "cache-control": "private, no-store"}, 1)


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
        result = zip_result(originals)
        facts = smoke.validate_archive(result, originals)
        self.assertGreater(facts["bytes"], 4.5 * 1024 * 1024)
        self.assertEqual(facts["originals_verified"], 2)
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_original_bytes_changed"):
            smoke.validate_archive(result, {key: b"Changed" for key in originals})
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_unexpected_or_missing_originals"):
            smoke.validate_archive(result, {})

    def test_zip_rejects_unindexed_entries_even_when_all_expected_files_match(self):
        originals = {str(uuid.uuid4()): b"Authorized synthetic original"}
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_unindexed_entry"):
            smoke.validate_archive(zip_result(originals, extras={"originales/unindexed.txt": b"Unrelated synthetic original"}), originals)

    def test_zip_rejects_duplicate_ids_in_csv_instead_of_collapsing_them(self):
        originals = {str(uuid.uuid4()): b"Authorized synthetic original"}
        result = zip_result(originals, mutate_index=lambda rows: rows.append(rows[1].copy()))
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_duplicate_index_id"):
            smoke.validate_archive(result, originals)

    def test_zip_validates_study_link_and_reported_size(self):
        document_id = str(uuid.uuid4()); originals = {document_id: b"Study original"}
        self.assertEqual(smoke.validate_archive(zip_result(originals), originals, {document_id: "synthetic"})["originals_verified"], 1)
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_dossier_link_mismatch"):
            smoke.validate_archive(zip_result(originals), originals, {document_id: "evaluacion:wrong-synthetic-id"})
        result = zip_result(originals, mutate_index=lambda rows: rows[1].__setitem__(3, "0"))
        with self.assertRaisesRegex(smoke.CheckFailure, "zip_index_bytes_mismatch"):
            smoke.validate_archive(result, originals)

    def test_resume_keeps_only_verified_known_large_originals(self):
        with tempfile.TemporaryDirectory() as folder:
            runner = smoke.Smoke(fake_config(), Path(folder) / "report.json")
            document_id = runner.ident("large_1"); content = runner.large_original_bytes(1)
            row = {"id": document_id, "candidate_id": runner.ident("candidate"), "evaluation_id": None,
                   "name": "synthetic-large-1.txt", "mime_type": "text/plain", "size_bytes": len(content), "content_sha256": hashlib.sha256(content).hexdigest()}
            class Existing:
                def request(self, method, path):
                    self.asserted = method == "GET" and path.startswith("/api/aurora/documents?id=")
                    return smoke.Result(200, json.dumps({"item": row}).encode(), {}, 1) if document_id in path else smoke.Result(404, b"{}", {}, 1)
            client = Existing(); runner.clients["admin"] = client
            runner.resume_large_originals(); runner.resume_large_originals()
            self.assertTrue(client.asserted)
            self.assertEqual(runner.bytes, {document_id: content})
            self.assertEqual(runner.links, {document_id: "candidato:" + runner.ident("candidate")})
            row["content_sha256"] = "0" * 64
            with self.assertRaisesRegex(smoke.CheckFailure, "existing_large_original_mismatch"):
                runner.resume_large_originals()

    def test_signed_original_has_no_app_credentials_or_redirects(self):
        workspace, document_id = str(uuid.uuid4()), str(uuid.uuid4())
        url = f"https://synthetic.supabase.co/storage/v1/object/sign/aurora-rh/documents/{workspace}/{document_id}.txt?token=private-test-token"
        content = b"Authorized synthetic original"
        class Response(io.BytesIO):
            status = 200
        class Opener:
            def open(self, request, timeout):
                self.request = request; self.timeout = timeout
                return Response(content)
        opener = Opener()
        with patch.object(smoke.urllib.request, "build_opener", return_value=opener) as build:
            facts = smoke.read_signed_original(url, workspace, document_id, content)
        self.assertIsInstance(build.call_args.args[0], smoke.NoSignedRedirect)
        self.assertIsNone(opener.request.get_header("Cookie")); self.assertIsNone(opener.request.get_header("Authorization"))
        self.assertEqual(opener.timeout, 90); self.assertEqual(facts["bytes"], len(content))
        self.assertNotIn("private-test-token", json.dumps(facts))
        with self.assertRaisesRegex(smoke.CheckFailure, "signed_original_redirect_blocked"):
            smoke.NoSignedRedirect().redirect_request(None, None, 302, "", {}, "https://other.invalid/")

    def test_signed_original_rejects_other_paths_hosts_and_cleartext(self):
        workspace, document_id = str(uuid.uuid4()), str(uuid.uuid4())
        path = f"/storage/v1/object/sign/aurora-rh/documents/{workspace}/{document_id}.txt?token=synthetic"
        for url in ("http://synthetic.supabase.co" + path, "https://other.invalid" + path,
                    "https://user:secret@synthetic.supabase.co" + path, "https://synthetic.supabase.co/wrong" + path):
            with self.assertRaises(smoke.CheckFailure):
                smoke.read_signed_original(url, workspace, document_id, b"Synthetic")

    def test_resume_after_date_change_only_updates_own_marked_appointment(self):
        with tempfile.TemporaryDirectory() as folder:
            runner = smoke.Smoke(fake_config(), Path(folder) / "report.json")
            previous = {"id": runner.ident("agenda"), "title": runner.marker + " interview", "candidate_id": runner.ident("candidate"),
                        "vacancy_id": runner.ident("vacancy"), "created_by": runner.users["admin"]["username"], "updated_at": "2026-01-01T00:00:00+00:00"}
            class ExistingAgenda:
                def __init__(self):
                    self.posts = []
                def request(self, method, path, body=None):
                    if method == "POST":
                        self.posts.append(body)
                        return smoke.Result(409, b"{}", {}, 1) if len(self.posts) == 1 else smoke.Result(200, json.dumps({"item": previous}).encode(), {}, 1)
                    return smoke.Result(200, json.dumps({"items": [previous], "next": None}).encode(), {}, 1)
            client = ExistingAgenda(); runner.clients["admin"] = client
            facts = {}
            def one_check(name, callback, needed=()):
                if name == "agenda_create_repeat_and_list":
                    facts.update(callback())
            runner.check = one_check; runner.run()
            self.assertTrue(facts["resumed_existing"])
            self.assertEqual(client.posts[1]["updated_at"], previous["updated_at"])
            self.assertEqual(client.posts[1]["values"]["starts_at"], str(runner.day) + "T10:00:00-06:00")
            self.assertEqual([body["id"] for body in client.posts], [previous["id"]] * 3)
            previous["title"] = "Unrelated synthetic appointment"
            client.posts.clear()
            with self.assertRaisesRegex(smoke.CheckFailure, "resume_agenda_marker_mismatch"):
                runner.run()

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

    def test_settings_roundtrip_first_save_isolation_and_safe_resume(self):
        with tempfile.TemporaryDirectory() as folder:
            runner = smoke.Smoke(fake_config(), Path(folder) / "report.json")
            state = {role: {"settings": {"company_name": "", "departments": [], "phone": ""}, "updated_at": None} for role in ("admin", "foreign")}
            writes = []
            class Settings:
                def __init__(self, role):
                    self.role = role
                def request(self, method, path, body=None):
                    self_scope = "foreign" if self.role == "foreign" else "admin"
                    status = 200
                    if method == "PATCH":
                        if self.role in ("peer", "viewer"):
                            status = 403
                        elif body["updated_at"] != state[self_scope]["updated_at"]:
                            status = 409
                        else:
                            writes.append(self_scope)
                            state[self_scope] = {"settings": body["values"].copy(), "updated_at": "2026-01-01T00:00:" + str(len(writes)).zfill(2) + "+00:00"}
                    return smoke.Result(status, json.dumps(state[self_scope]).encode(), {"cache-control": "private, no-store"}, 1)
            runner.clients = {role: Settings(role) for role in smoke.ROLES}
            initial = runner.settings_roundtrip()
            self.assertEqual(initial["first_saves_verified"], 2)
            self.assertEqual(writes, ["admin", "foreign", "admin"])
            self.assertEqual(state["admin"]["settings"]["company_name"], runner.marker + " principal")
            self.assertEqual(state["foreign"]["settings"]["company_name"], runner.marker + " externa")
            resumed = runner.settings_roundtrip()
            self.assertEqual(resumed["first_saves_verified"], 0)
            self.assertEqual(resumed["nonadmin_writes_denied"], 2)
            self.assertEqual(writes, ["admin", "foreign", "admin"] * 2)

    def test_settings_preflights_both_companies_before_writing_and_refuses_unrelated_values(self):
        with tempfile.TemporaryDirectory() as folder:
            runner = smoke.Smoke(fake_config(), Path(folder) / "report.json")
            calls = []
            class Unrelated:
                def __init__(self, role):
                    self.role = role
                def request(self, method, path, body=None):
                    calls.append((self.role, method))
                    company = "Existing unrelated company" if self.role == "foreign" else ""
                    data = {"settings": {"company_name": company, "departments": []}, "updated_at": "2026-01-01T00:00:00+00:00" if company else None}
                    return smoke.Result(200, json.dumps(data).encode(), {"cache-control": "private, no-store"}, 1)
            runner.clients = {role: Unrelated(role) for role in smoke.ROLES}
            with self.assertRaisesRegex(smoke.CheckFailure, "settings_workspace_not_blank_or_owned_by_run"):
                runner.settings_roundtrip()
            self.assertEqual(calls, [("admin", "GET"), ("foreign", "GET")])

    def test_settings_database_failure_remains_a_failed_check_without_saving_defaults(self):
        with tempfile.TemporaryDirectory() as folder:
            runner = smoke.Smoke(fake_config(), Path(folder) / "report.json")
            calls = []
            class Failed:
                def request(self, method, path, body=None):
                    calls.append(method)
                    return smoke.Result(500, b'{"error":"Database failure"}', {"cache-control": "private, no-store"}, 1)
            runner.clients["admin"] = Failed()
            with self.assertRaisesRegex(smoke.CheckFailure, "settings_initial_read_failed"):
                runner.settings_roundtrip()
            self.assertEqual(calls, ["GET"])

    def test_rejects_misconfigured_workspace_accounts_before_any_request(self):
        with tempfile.TemporaryDirectory() as folder:
            config = fake_config()
            config["users"]["foreign"]["workspace_id"] = config["users"]["admin"]["workspace_id"]
            with self.assertRaisesRegex(smoke.CheckFailure, "invalid_test_workspace_layout"):
                smoke.Smoke(config, Path(folder) / "report.json")


    def test_temporary_sessions_require_explicit_opt_in_and_canonical_origin(self):
        with tempfile.TemporaryDirectory() as folder:
            config = fake_config(); config["auth_mode"] = "temporary_sessions"
            with self.assertRaisesRegex(smoke.CheckFailure, "temporary_sessions_need_explicit_opt_in"):
                smoke.Smoke(config, Path(folder) / "report.json")
            config["allow_temporary_sessions"] = True
            with self.assertRaisesRegex(smoke.CheckFailure, "temporary_sessions_canonical_origin_required"):
                smoke.Smoke(config, Path(folder) / "report.json")

    def test_temporary_cookie_is_secure_host_only_and_never_forwarded(self):
        connection = smoke.Client("https://aurora.jjcrm27.com")
        smoke.bind_temporary_session(connection, "1" * 64)
        cookie = list(connection.cookies)[0]
        self.assertTrue(cookie.secure); self.assertFalse(cookie.domain_specified)
        self.assertEqual(cookie.name, "__Host-aurora_session"); self.assertEqual(cookie.path, "/")
        outside = urllib.request.Request("https://other.example.invalid/api/aurora/session")
        connection.cookies.add_cookie_header(outside)
        self.assertIsNone(outside.get_header("Cookie"))
        with self.assertRaises(smoke.CheckFailure):
            smoke.bind_temporary_session(smoke.Client("https://other.example.invalid"), "1" * 64)

    def test_temporary_login_verifies_real_session_and_workspace_without_password_post(self):
        with tempfile.TemporaryDirectory() as folder:
            config = fake_config(); config.update(base_url="https://aurora.jjcrm27.com", auth_mode="temporary_sessions", allow_temporary_sessions=True)
            for role in smoke.ROLES:
                config["users"][role].update(username="qa50_test_" + role, session_token="1" * 64)
            runner = smoke.Smoke(config, Path(folder) / "report.json")
            calls = []
            def request(method, path):
                calls.append((method, path))
                if path == "/api/aurora/session":
                    data = {"user": {"email": config["users"]["admin"]["username"], "role": "admin", "individual": True}}
                else:
                    data = {"workspace_id": config["users"]["admin"]["workspace_id"], "items": [
                        {"id": config["users"][r]["id"], "username": config["users"][r]["username"], "active": True} for r in ("admin", "peer", "viewer")]}
                return smoke.Result(200, json.dumps(data).encode(), {}, 1)
            with patch.object(runner.clients["admin"], "request", side_effect=request):
                runner.login("admin")
            self.assertTrue(all(method == "GET" for method, _ in calls))
            self.assertIn("admin", runner.authenticated)
            self.assertEqual(runner.report["authentication_scope"], "server_provisioned_temporary_sessions_not_password_login")
            runner.flush(); self.assertNotIn("1" * 64, runner.report_path.read_text())


if __name__ == "__main__":
    unittest.main()
