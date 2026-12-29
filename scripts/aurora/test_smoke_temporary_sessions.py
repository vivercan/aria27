"""Offline contracts for temporary QA credentials and artifact selection."""
import base64
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("temporary_session_qa", Path(__file__).with_name("temporary-session-qa.py"))
module = importlib.util.module_from_spec(SPEC); sys.modules[SPEC.name] = module; SPEC.loader.exec_module(module)

class TemporarySessionContracts(unittest.TestCase):
    def test_seed_exposes_only_hashes_and_has_distinct_short_lived_phase_tokens(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); folder = root / "private"; output = root / "output"
            with patch.dict(os.environ, {"GITHUB_RUN_ID": "12345", "GITHUB_RUN_ATTEMPT": "2", "GITHUB_OUTPUT": str(output)}), contextlib.redirect_stdout(io.StringIO()):
                module.prepare(folder)
            manifest = json.loads((folder / "manifest.json").read_text())
            public = output.read_text()
            tokens = []
            for phase in module.PHASES:
                file = folder / (phase + ".json"); self.assertEqual(file.stat().st_mode & 0o777, 0o600)
                config = module.read_private(file)
                for role in module.smoke.ROLES:
                    user = config["users"][role]; token = user["session_token"]; tokens.append(token)
                    self.assertNotIn(token, public)
                    self.assertEqual(hashlib.sha256(token.encode()).hexdigest(), manifest["users"][role]["token_hashes"][phase])
                    self.assertEqual(user["password"], manifest["password_placeholder"])
                    self.assertEqual(user["id"], manifest["users"][role]["id"])
            self.assertEqual(len(set(tokens)), 12)
            self.assertEqual(len({u["workspace_id"] for u in manifest["users"].values()}), 2)
            self.assertTrue(manifest["password_placeholder"].startswith("qa50-session-only:"))
            self.assertEqual(manifest["credential_version"], hashlib.sha256(manifest["password_placeholder"].encode()).hexdigest())

    def test_private_configuration_requires_owner_only_permissions(self):
        with tempfile.TemporaryDirectory() as temporary:
            file = Path(temporary) / "unsafe.json"
            file.write_text(json.dumps({"base_url": module.ORIGIN, "auth_mode": "temporary_sessions"})); file.chmod(0o644)
            with self.assertRaisesRegex(ValueError, "private_config_required"):
                module.read_private(file)

    def test_artifact_scan_rejects_any_opaque_token(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                folder = root / "private"; folder.mkdir(); reports = root / "reports"; reports.mkdir()
                config = {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions", "users": {"admin": {"session_token": "e" * 64}}}
                module.write_private(folder / "ui.json", config)
                (reports / "invalid.json").write_text(json.dumps({"unexpected": "e" * 64}))
                log = io.StringIO()
                with contextlib.redirect_stdout(log), self.assertRaisesRegex(ValueError, "artifact_contains_session_token"):
                    module.prepare_artifact(folder, reports)
                self.assertNotIn("AURORA_QA_REPORT", log.getvalue())
                self.assertTrue((folder / "ui.json").exists())
                (reports / "invalid.json").write_text('{"unexpected":"' + "\\u0065" * 64 + '"}')
                escaped_log = io.StringIO()
                with contextlib.redirect_stdout(escaped_log), self.assertRaisesRegex(ValueError, "artifact_contains_escaped_session_token"):
                    module.prepare_artifact(folder, reports)
                self.assertNotIn("AURORA_QA_REPORT", escaped_log.getvalue())
            finally:
                os.chdir(previous)


    def test_verified_reports_reach_logs_and_size_limits_are_explicit(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                folder = root / "private"; folder.mkdir(); reports = root / "reports"; reports.mkdir()
                config = {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions", "users": {"admin": {"session_token": "e" * 64}}}
                module.write_private(folder / "ui.json", config)
                (reports / "rh-production.json").write_text(json.dumps({"summary": {"pass": 2, "fail": 1}, "checks": [{"check": "synthetic", "result": "fail"}]}))
                (reports / "oversized.json").write_text(json.dumps({"summary": {"fail": 1}, "large": "x" * (65 * 1024)}))
                log = io.StringIO()
                with contextlib.redirect_stdout(log):
                    module.prepare_artifact(folder, reports)
                lines = log.getvalue().splitlines()
                emitted = [json.loads(line.removeprefix("AURORA_QA_REPORT ")) for line in lines if line.startswith("AURORA_QA_REPORT ")]
                self.assertEqual(len(emitted), 1)
                self.assertEqual(emitted[0]["file"], "rh-production.json")
                self.assertEqual(emitted[0]["report"]["summary"]["fail"], 1)
                limited = [json.loads(line.removeprefix("AURORA_QA_REPORT_LIMIT ")) for line in lines if line.startswith("AURORA_QA_REPORT_LIMIT ")]
                self.assertEqual(len(limited), 1)
                self.assertEqual(limited[0]["file"], "oversized.json")
                self.assertTrue(limited[0]["full_report_preserved_in_artifact"])
                self.assertEqual(limited[0]["summary"]["fail"], 1)
                self.assertNotIn("e" * 64, log.getvalue())
                self.assertFalse((folder / "ui.json").exists())
                self.assertTrue((reports / "oversized.json").exists())
            finally:
                os.chdir(previous)


    def test_playwright_embedded_json_png_and_owned_path_are_preserved(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"; private.mkdir(); reports = root / "reports"
                output = root / "_local" / "playwright-output"; output.mkdir(parents=True)
                owned = output / "coverage.json"; owned.write_text('{"pages":17}')
                attachments = [
                    {"name": "zip-evidence", "contentType": "application/json", "body": base64.b64encode(b'{"hashes_verified":true}').decode()},
                    {"name": "screen", "contentType": "image/png", "body": base64.b64encode(b"\x89PNG\r\n\x1a\nsynthetic-test").decode()},
                    {"name": "coverage", "contentType": "application/json", "path": str(owned)},
                    {"name": "trace", "contentType": "application/zip", "body": "invalid-ignored"},
                ]
                document = {"stats": {"expected": 1}, "suites": [{"title": "UI", "specs": [{"title": "archive", "tests": [
                    {"projectName": "tablet-simulated", "status": "expected", "results": [{"status": "passed", "attachments": attachments}]}]}]}]}
                (root / "_local" / "playwright-results.json").write_text(json.dumps(document))
                log = io.StringIO()
                with contextlib.redirect_stdout(log):
                    module.prepare_artifact(private, reports)
                summary = json.loads((reports / "ui-summary.json").read_text())
                self.assertEqual(len(summary["attachments"]), 3)
                self.assertTrue(all(x["project"] == "tablet-simulated" for x in summary["attachments"]))
                for item in summary["attachments"]:
                    content = (reports / item["file"]).read_bytes()
                    self.assertEqual(hashlib.sha256(content).hexdigest(), item["sha256"])
                    self.assertEqual(len(content), item["bytes"])
                self.assertIn('"hashes_verified":true', log.getvalue())
                self.assertIn('"pages":17', log.getvalue())
                self.assertNotIn("invalid-ignored", log.getvalue())
            finally:
                os.chdir(previous)

    def test_encoded_attachment_secret_blocks_all_report_emission(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                folder = root / "private"; folder.mkdir(); reports = root / "reports"
                module.write_private(folder / "ui.json", {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions",
                    "users": {"admin": {"session_token": "a" * 64}}})
                local = root / "_local"; local.mkdir()
                secret_json = ('{"secret":"' + "\\u0061" * 64 + '"}').encode()
                document = {"suites": [{"specs": [{"tests": [{"results": [{"attachments": [
                    {"name": "encoded", "contentType": "application/json", "body": base64.b64encode(secret_json).decode()}
                ]}]}]}]}]}
                (local / "playwright-results.json").write_text(json.dumps(document))
                log = io.StringIO()
                with contextlib.redirect_stdout(log), self.assertRaisesRegex(ValueError, "artifact_contains_escaped_session_token"):
                    module.prepare_artifact(folder, reports)
                self.assertNotIn("AURORA_QA_REPORT", log.getvalue())
                self.assertTrue((folder / "ui.json").exists())
            finally:
                os.chdir(previous)

    def test_attachment_paths_cannot_read_outside_runner_output_or_follow_symlinks(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); output = root / "output"; output.mkdir()
            outside = root / "outside.json"; outside.write_text('{"private":true}')
            linked = output / "linked.json"; linked.symlink_to(outside)
            for path in (outside, linked):
                document = {"suites": [{"specs": [{"tests": [{"results": [{"attachments": [
                    {"name": "unsafe", "contentType": "application/json", "path": str(path)}
                ]}]}]}]}]}
                with self.assertRaisesRegex(ValueError, "unsafe_attachment_path"):
                    module.collect_playwright_attachments(document, root / "reports", output)

    def test_attachment_content_must_match_explicit_safe_format(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for attachment in (
                {"name": "bad-json", "contentType": "application/json", "body": base64.b64encode(b"not-json").decode()},
                {"name": "bad-png", "contentType": "image/png", "body": base64.b64encode(b"not-png").decode()},
                {"name": "bad-base64", "contentType": "image/png", "body": "invalid*"},
            ):
                document = {"suites": [{"specs": [{"tests": [{"results": [{"attachments": [attachment]}]}]}]}]}
                with self.assertRaises(ValueError):
                    module.collect_playwright_attachments(document, root / "reports", root / "output")

if __name__ == "__main__":
    unittest.main()
