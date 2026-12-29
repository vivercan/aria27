"""Offline contracts for temporary QA credentials and artifact selection."""
import base64
import contextlib
from datetime import datetime, timedelta, timezone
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
            remaining = (datetime.fromisoformat(manifest["expires_at"]) - datetime.now(timezone.utc)).total_seconds()
            self.assertGreater(remaining, 0)
            self.assertLessEqual(remaining, 30 * 60)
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
                self.assertEqual(len(emitted), 3)
                by_name = {item["file"]: item["report"] for item in emitted}
                self.assertEqual(by_name["rh-production.json"]["summary"]["fail"], 1)
                self.assertFalse(by_name["ui-summary.json"]["evidence_validation"]["passed"])
                self.assertIn("ui_report_missing", by_name["ui-summary.json"]["evidence_validation"]["reasons"])
                self.assertEqual(by_name["ui-summary-compact.json"]["evidence_validation"], by_name["ui-summary.json"]["evidence_validation"])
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


class FreshUiEvidenceContracts(unittest.TestCase):
    def setUp(self):
        self.now = datetime.now(timezone.utc)
        self.run_id = "gh12345a2"

    def document(self, projects=None):
        projects = projects or sorted(module.UI_PROJECTS)
        return {"stats": {"startTime": (self.now - timedelta(seconds=30)).isoformat(),
                          "duration": 10000, "expected": len(projects), "unexpected": 0, "flaky": 0, "skipped": 0},
                "errors": [], "suites": [{"title": "Synthetic real-mode contract", "specs": [
                    {"title": "archive", "tests": [
                        {"projectName": project, "status": "expected", "results": [
                            {"status": "passed", "duration": 10, "workerIndex": 0, "errors": [],
                             "startTime": (self.now - timedelta(seconds=29-i)).isoformat()}]}
                        for i, project in enumerate(projects)]}]}]}

    def evaluate(self, document, outcome="success", marker_run=None, old_mtime=False):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"; reports = root / "reports"; reports.mkdir()
                config = {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions", "run_id": self.run_id,
                          "users": {"admin": {"session_token": "f" * 64}}}
                module.write_private(private / "ui.json", config)
                module.write_private(private / "ui-start.json", {**config, "users": {},
                    "format": "aurora-ui-execution-v1", "run_id": marker_run or self.run_id,
                    "started_at": (self.now - timedelta(seconds=60)).isoformat()})
                local = root / "_local"; local.mkdir()
                report = local / "playwright-results.json"
                if document is not None:
                    report.write_text(json.dumps(document))
                    if old_mtime:
                        stamp = (self.now - timedelta(seconds=120)).timestamp()
                        os.utime(report, (stamp, stamp))
                for name in ("rh-production.json", "legal-production.json"):
                    (reports / name).write_text(json.dumps({"summary": {"pass": 1, "fail": 0}}))
                (reports / "session-cleanup.json").write_text(json.dumps({"all_sessions_rejected": True}))
                log = io.StringIO()
                with patch.dict(os.environ, {"GITHUB_RUN_ID": "12345", "GITHUB_RUN_ATTEMPT": "2",
                                             "GITHUB_WORKSPACE": str(root), "AURORA_UI_STEP_OUTCOME": outcome}), contextlib.redirect_stdout(log):
                    module.prepare_artifact(private, reports)
                    summary = json.loads((reports / "ui-summary.json").read_text())
                    # assess must recompute, not trust this cached acceptance indicator.
                    tampered = {**summary, "evidence_validation": {"passed": True}}
                    (reports / "ui-summary.json").write_text(json.dumps(tampered))
                    code = module.assess(reports)
                self.assertNotIn("f" * 64, log.getvalue())
                return summary, code, log.getvalue()
            finally:
                os.chdir(previous)

    def test_old_list_report_with_zero_expected_and_all_skipped_is_not_green(self):
        document = self.document()
        document["stats"].update({"startTime": (self.now - timedelta(minutes=4)).isoformat(),
                                  "duration": 0, "expected": 0, "skipped": 24})
        document["suites"][0]["specs"][0]["tests"] = [
            {"projectName": sorted(module.UI_PROJECTS)[i % 3], "status": "skipped", "results": []}
            for i in range(24)]
        summary, code, _ = self.evaluate(document)
        self.assertEqual(code, 1)
        self.assertIn("ui_report_start_not_fresh", summary["evidence_validation"]["reasons"])
        self.assertIn("ui_listing_or_no_execution", summary["evidence_validation"]["reasons"])
        self.assertIn("ui_no_executed_passing_tests", summary["evidence_validation"]["reasons"])

    def test_stale_passing_report_is_rejected_even_with_fresh_file_mtime(self):
        document = self.document()
        document["stats"]["startTime"] = (self.now - timedelta(minutes=4)).isoformat()
        summary, code, _ = self.evaluate(document)
        self.assertEqual(code, 1)
        self.assertIn("ui_report_start_not_fresh", summary["evidence_validation"]["reasons"])

    def test_missing_report_exports_diagnostic_and_fails_assessment(self):
        summary, code, log = self.evaluate(None, outcome="failure")
        self.assertEqual(code, 1)
        self.assertFalse(summary["execution"]["report_present"])
        self.assertIn("ui_report_missing", summary["evidence_validation"]["reasons"])
        self.assertIn("ui_step_not_successful", summary["evidence_validation"]["reasons"])
        self.assertIn('"file":"ui-summary.json"', log)

    def test_failed_or_timed_out_step_cannot_pass_with_green_statistics(self):
        for outcome in ("failure", "cancelled", "skipped", ""):
            with self.subTest(outcome=outcome):
                summary, code, _ = self.evaluate(self.document(), outcome=outcome)
                self.assertEqual(code, 1)
                self.assertEqual(summary["stats"]["unexpected"], 0)
                self.assertIn("ui_step_not_successful", summary["evidence_validation"]["reasons"])

    def test_fresh_executed_passes_in_all_three_viewports_are_accepted(self):
        summary, code, _ = self.evaluate(self.document())
        self.assertEqual(code, 0)
        self.assertTrue(summary["evidence_validation"]["passed"])
        self.assertEqual(summary["evidence_validation"]["executed_tests"], 3)
        self.assertEqual(summary["evidence_validation"]["passed_projects"], sorted(module.UI_PROJECTS))
        self.assertEqual(summary["execution"]["run_id"], self.run_id)

    def test_fresh_all_skipped_and_zero_tests_are_rejected(self):
        for empty in (False, True):
            with self.subTest(empty=empty):
                document = self.document()
                document["stats"].update({"expected": 0, "skipped": 0 if empty else 3})
                if empty:
                    document["suites"] = []
                else:
                    for test in document["suites"][0]["specs"][0]["tests"]:
                        test.update({"status": "skipped", "results": []})
                summary, code, _ = self.evaluate(document)
                self.assertEqual(code, 1)
                self.assertIn("ui_no_executed_passing_tests", summary["evidence_validation"]["reasons"])

    def test_missing_viewport_and_other_run_marker_are_rejected(self):
        summary, code, _ = self.evaluate(self.document(["desktop", "mobile-simulated"]))
        self.assertEqual(code, 1)
        self.assertEqual(summary["evidence_validation"]["missing_projects"], ["tablet-simulated"])
        summary, code, _ = self.evaluate(self.document(), marker_run="gh12345a1")
        self.assertEqual(code, 1)
        self.assertIn("ui_run_identity_mismatch", summary["evidence_validation"]["reasons"])

    def test_old_result_or_old_report_file_cannot_claim_fresh_execution(self):
        document = self.document()
        document["suites"][0]["specs"][0]["tests"][0]["results"][0]["startTime"] = (self.now - timedelta(minutes=4)).isoformat()
        summary, code, _ = self.evaluate(document)
        self.assertEqual(code, 1)
        self.assertIn("ui_test_result_not_fresh", summary["evidence_validation"]["reasons"])
        summary, code, _ = self.evaluate(self.document(), old_mtime=True)
        self.assertEqual(code, 1)
        self.assertIn("ui_report_file_not_fresh", summary["evidence_validation"]["reasons"])

    def test_ui_start_removes_only_owned_previous_json_and_binds_current_run(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"
                module.write_private(private / "ui.json", {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions",
                                                         "run_id": self.run_id, "expires_at": (self.now + timedelta(minutes=29)).isoformat(), "users": {}})
                local = root / "_local"; local.mkdir()
                stale = local / "playwright-results.json"; stale.write_text('{"stale":true}')
                sibling = local / "keep.json"; sibling.write_text('{"keep":true}')
                with patch.dict(os.environ, {"GITHUB_RUN_ID": "12345", "GITHUB_RUN_ATTEMPT": "2",
                                             "GITHUB_WORKSPACE": str(root)}), contextlib.redirect_stdout(io.StringIO()):
                    module.start_ui(private)
                self.assertFalse(stale.exists())
                self.assertEqual(sibling.read_text(), '{"keep":true}')
                marker = module.read_private(private / "ui-start.json")
                self.assertEqual(marker["run_id"], self.run_id)
                self.assertGreaterEqual(module.parse_time(marker["started_at"]), self.now)
                self.assertEqual((private / "ui-start.json").stat().st_mode & 0o777, 0o600)
            finally:
                os.chdir(previous)

    def test_ui_start_rejects_symlinks_without_deleting_their_targets(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"
                module.write_private(private / "ui.json", {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions",
                                                         "run_id": self.run_id, "expires_at": (self.now + timedelta(minutes=29)).isoformat(), "users": {}})
                local = root / "_local"; local.mkdir()
                target = root / "outside.json"; target.write_text('{"keep":true}')
                linked = local / "playwright-results.json"; linked.symlink_to(target)
                with patch.dict(os.environ, {"GITHUB_RUN_ID": "12345", "GITHUB_RUN_ATTEMPT": "2",
                                             "GITHUB_WORKSPACE": str(root)}):
                    with self.assertRaisesRegex(ValueError, "unsafe_playwright_report_path"):
                        module.start_ui(private)
                self.assertTrue(linked.is_symlink())
                self.assertEqual(target.read_text(), '{"keep":true}')
            finally:
                os.chdir(previous)

    def test_workflow_lists_without_json_and_propagates_raw_ui_outcome(self):
        workflow = Path(__file__).resolve().parents[2] / ".github/workflows/aurora-real-acceptance.yml"
        text = workflow.read_text()
        self.assertIn("playwright test --list --reporter=list", text)
        self.assertNotIn("playwright test --list\n", text)
        self.assertLess(text.index("temporary-session-qa.py ui-start"), text.index("npm run test:ui"))
        self.assertEqual(text.count("AURORA_UI_STEP_OUTCOME: " + "$" + "{{ steps.ui.outcome }}"), 2)
        self.assertNotIn("steps.ui.conclusion", text)
        ui = text[text.index("        id: ui"):text.index("      - name: Revoke every temporary")]
        self.assertIn("timeout-minutes: 18", ui)
        self.assertEqual(module.UI_TIMEOUT_SECONDS, 18 * 60)
        self.assertEqual(module.UI_MIN_REMAINING_SECONDS, 20 * 60)
        cleanup = text[text.index("      - name: Revoke every temporary"):text.index("      - name: Select and check evidence")]
        self.assertIn("if: always() && steps.prepare.outcome == 'success'", cleanup)
        self.assertIn("temporary-session-qa.py close", cleanup)


    def test_ui_budget_accepts_twenty_minutes_and_rejects_insufficient_or_extended_ttl(self):
        for seconds, expected in ((1200, "ready"), (1800, "ready"), (1199.9, "blocked"),
                                  (0, "blocked"), (-10, "blocked"), (1800.1, "blocked")):
            with self.subTest(seconds=seconds):
                config = {"expires_at": (self.now + timedelta(seconds=seconds)).isoformat()}
                before = dict(config)
                budget = module.ui_session_budget(config, now=self.now)
                self.assertEqual(budget["status"], expected)
                self.assertEqual(budget["required_remaining_seconds"], 1200)
                self.assertEqual(budget["ui_timeout_seconds"], 1080)
                self.assertEqual(budget["cleanup_reserve_seconds"], 120)
                self.assertEqual(config, before)
                if seconds < 1200:
                    self.assertEqual(budget["error_code"], "ui_session_budget_insufficient")
                elif seconds > 1800:
                    self.assertEqual(budget["error_code"], "ui_session_expiry_invalid")

    def test_ui_budget_rejects_missing_invalid_or_timezone_free_expiration(self):
        for expiry in (None, "invalid", self.now.replace(tzinfo=None).isoformat()):
            with self.subTest(expiry=expiry):
                budget = module.ui_session_budget({"expires_at": expiry}, now=self.now)
                self.assertEqual(budget["status"], "blocked")
                self.assertEqual(budget["error_code"], "ui_session_expiry_invalid")
                self.assertIsNone(budget["remaining_seconds"])

    def test_insufficient_ttl_blocks_ui_with_safe_diagnostic_without_modifying_sessions(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"; reports = root / "reports"
                secret_token, secret_password = "c" * 64, "SYNTHETIC_PASSWORD_NEVER_LOG"
                config = {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions", "run_id": self.run_id,
                          "expires_at": (self.now + timedelta(minutes=19)).isoformat(),
                          "users": {"admin": {"username": "SYNTHETIC_USERNAME_NEVER_LOG",
                                              "session_token": secret_token, "password": secret_password}}}
                module.write_private(private / "ui.json", config)
                original = (private / "ui.json").read_bytes()
                local = root / "_local"; local.mkdir()
                previous_report = local / "playwright-results.json"; previous_report.write_text('{"old_report":true}')
                stdout, stderr = io.StringIO(), io.StringIO()
                with patch.dict(os.environ, {"GITHUB_RUN_ID": "12345", "GITHUB_RUN_ATTEMPT": "2",
                                             "GITHUB_WORKSPACE": str(root)}), patch.object(sys, "argv", [
                        "temporary-session-qa.py", "ui-start", "--private-dir", str(private), "--reports", str(reports)
                    ]), contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                    self.assertEqual(module.main(), 2)
                self.assertFalse((private / "ui-start.json").exists())
                self.assertEqual((private / "ui.json").read_bytes(), original)
                self.assertEqual(previous_report.read_text(), '{"old_report":true}')
                budget = json.loads((reports / "ui-budget.json").read_text())
                self.assertEqual(budget["status"], "blocked")
                self.assertEqual(budget["error_code"], "ui_session_budget_insufficient")
                self.assertEqual(budget["required_remaining_seconds"], 1200)
                self.assertLess(budget["remaining_seconds"], 1200)
                visible = stdout.getvalue() + stderr.getvalue() + (reports / "ui-budget.json").read_text()
                for secret in (secret_token, secret_password, "SYNTHETIC_USERNAME_NEVER_LOG", config["expires_at"]):
                    self.assertNotIn(secret, visible)
                self.assertNotIn('"users"', visible)
                self.assertIn("AURORA_QA_UI_BUDGET", stdout.getvalue())
                self.assertIn("ui_session_budget_insufficient", stdout.getvalue())
            finally:
                os.chdir(previous)

    def test_close_still_revokes_and_checks_all_twelve_sessions(self):
        class Connection:
            def __init__(self): self.calls = []
            def request(self, method, path):
                self.calls.append((method, path))
                return type("Response", (), {"status": 200 if method == "DELETE" else 401})()
        connections = []
        def make_client(_user):
            connection = Connection(); connections.append(connection); return connection
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); private = root / "private"
            for phase in module.PHASES:
                module.write_private(private / (phase + ".json"), {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions",
                    "users": {role: {"session_token": "synthetic"} for role in module.smoke.ROLES}})
            report = root / "cleanup.json"
            with patch.object(module, "client", side_effect=make_client), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(module.close(private, report), 0)
            result = json.loads(report.read_text())
            self.assertEqual(len(connections), 12)
            self.assertEqual(len(result["checks"]), 12)
            self.assertTrue(result["all_sessions_rejected"])
            self.assertTrue(result["account_retirement_required_by_operator"])
            self.assertTrue(all(c.calls == [("DELETE", "/api/aurora/auth"), ("GET", "/api/aurora/session")] for c in connections))


class CompactUiSummaryContracts(unittest.TestCase):
    def test_projection_matches_every_result_and_digest_covers_exact_utf8_bytes(self):
        full = {"scope": "synthetic_ui", "execution": {"run_id": "gh123a1", "step_outcome": "failure"},
                "stats": {"expected": 1, "unexpected": 1, "skipped": 1},
                "evidence_validation": {"passed": False, "reasons": ["ui_step_not_successful"]},
                "global_errors": 2, "attachments": [{"name": "ATTACHMENT_MUST_NOT_BE_PROJECTED", "large": "x" * 20000}],
                "tests": [
                    {"title": "Prueba número " + str(i), "project": project, "status": outcome,
                     "results": [{"status": status, "duration_ms": i + 0.25, "started_at": "2026-12-29T00:00:00Z",
                                  "worker_index": i, "errors": [{"message": "ERROR_DETAILS_MUST_NOT_BE_PROJECTED" * 100}] * i},
                                 {"status": "skipped", "duration_ms": 0, "started_at": None, "worker_index": -1, "errors": []}]}
                    for i, (project, outcome, status) in enumerate([
                        ("desktop", "expected", "passed"), ("mobile-simulated", "unexpected", "timedOut"),
                        ("tablet-simulated", "skipped", "skipped")])]}
        full_bytes = (json.dumps(full, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        compact = module.compact_ui_summary(full_bytes)
        self.assertEqual(json.loads(full_bytes), full)
        for key in ("scope", "execution", "stats", "evidence_validation"):
            self.assertEqual(compact[key], full[key])
        self.assertEqual(compact["global_error_count"], 2)
        self.assertEqual(compact["full_report"], {"file": "ui-summary.json", "sha256": hashlib.sha256(full_bytes).hexdigest(),
                                                 "bytes": len(full_bytes)})
        self.assertEqual(len(compact["tests"]), len(full["tests"]))
        for expected, actual in zip(full["tests"], compact["tests"]):
            for key in ("title", "project", "status"):
                self.assertEqual(actual[key], expected[key])
            self.assertEqual(len(actual["results"]), len(expected["results"]))
            for original, result in zip(expected["results"], actual["results"]):
                self.assertEqual(result, {**{key: original[key] for key in ("status", "duration_ms", "started_at", "worker_index")},
                                          "errors_count": len(original["errors"])})
        encoded = json.dumps(compact, ensure_ascii=False)
        self.assertNotIn("ATTACHMENT_MUST_NOT_BE_PROJECTED", encoded)
        self.assertNotIn("ERROR_DETAILS_MUST_NOT_BE_PROJECTED", encoded)
        self.assertNotIn("attachments", compact)
        # Formatting bytes matter too: a semantically identical file has its own digest.
        changed = module.compact_ui_summary(full_bytes + b" ")
        self.assertNotEqual(changed["full_report"]["sha256"], compact["full_report"]["sha256"])
        self.assertEqual(changed["full_report"]["bytes"], len(full_bytes) + 1)

    def test_large_full_summary_stays_intact_while_compact_reaches_logs_under_same_cap(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"; private.mkdir(); reports = root / "reports"
                local = root / "_local"; local.mkdir()
                document = {"stats": {"expected": 0, "unexpected": 27, "flaky": 0, "skipped": 0},
                            "errors": [], "suites": [{"title": "Synthetic volume", "specs": [
                    {"title": "Prueba número " + str(i), "tests": [
                        {"projectName": sorted(module.UI_PROJECTS)[i % 3], "status": "unexpected",
                         "results": [{"status": "failed", "duration": 10, "workerIndex": 0,
                                      "errors": [{"message": "LONG_ERROR_DETAIL_" + "x" * 4000}]}]}]}
                    for i in range(27)]}]}
                (local / "playwright-results.json").write_text(json.dumps(document))
                log = io.StringIO()
                with contextlib.redirect_stdout(log):
                    module.prepare_artifact(private, reports)
                full_bytes = (reports / "ui-summary.json").read_bytes()
                full = json.loads(full_bytes)
                compact = json.loads((reports / "ui-summary-compact.json").read_bytes())
                self.assertGreater(len(full_bytes), 64 * 1024)
                self.assertEqual(full_bytes, (json.dumps(full, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
                self.assertEqual(len(full["tests"]), 27)
                self.assertEqual(len(compact["tests"]), 27)
                self.assertEqual(compact["full_report"]["sha256"], hashlib.sha256(full_bytes).hexdigest())
                self.assertEqual(compact["full_report"]["bytes"], len(full_bytes))
                self.assertTrue(all(test["results"][0]["errors_count"] == 1 for test in compact["tests"]))
                emitted = [json.loads(line.removeprefix("AURORA_QA_REPORT ")) for line in log.getvalue().splitlines()
                           if line.startswith("AURORA_QA_REPORT ")]
                compact_payload = next(item for item in emitted if item["file"] == "ui-summary-compact.json")
                self.assertEqual(compact_payload["report"], compact)
                self.assertLess(len(json.dumps(compact_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")), 64 * 1024)
                limited = [json.loads(line.removeprefix("AURORA_QA_REPORT_LIMIT ")) for line in log.getvalue().splitlines()
                           if line.startswith("AURORA_QA_REPORT_LIMIT ")]
                full_limit = next(item for item in limited if item["file"] == "ui-summary.json")
                self.assertEqual(full_limit["per_file_limit"], 64 * 1024)
                self.assertTrue(full_limit["full_report_preserved_in_artifact"])
                self.assertNotIn("LONG_ERROR_DETAIL_", log.getvalue())
            finally:
                os.chdir(previous)

    def test_secret_present_only_in_full_summary_blocks_all_report_emission(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                private = root / "private"; reports = root / "reports"
                token = "d" * 64
                module.write_private(private / "ui.json", {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions",
                                                          "users": {"admin": {"session_token": token}}})
                local = root / "_local"; local.mkdir()
                document = {"suites": [{"title": "UI", "specs": [{"title": "secret scan", "tests": [
                    {"projectName": "desktop", "status": "unexpected",
                     "results": [{"status": "failed", "duration": 1, "workerIndex": 0,
                                  "errors": [{"message": "PRIVATE_ERROR_ONLY " + token}]}]}]}]}]}
                (local / "playwright-results.json").write_text(json.dumps(document))
                log = io.StringIO()
                with contextlib.redirect_stdout(log), self.assertRaisesRegex(ValueError, "artifact_contains_session_token"):
                    module.prepare_artifact(private, reports)
                self.assertIn(token, (reports / "ui-summary.json").read_text())
                self.assertNotIn(token, (reports / "ui-summary-compact.json").read_text())
                compact = json.loads((reports / "ui-summary-compact.json").read_text())
                self.assertEqual(compact["tests"][0]["results"][0]["errors_count"], 1)
                self.assertNotIn("AURORA_QA_REPORT", log.getvalue())
                self.assertNotIn(token, log.getvalue())
                self.assertTrue((private / "ui.json").exists())
            finally:
                os.chdir(previous)

    def test_assessment_reads_full_summary_and_never_falls_back_to_green_compact(self):
        with tempfile.TemporaryDirectory() as temporary:
            reports = Path(temporary)
            for name in ("rh-production.json", "legal-production.json"):
                (reports / name).write_text(json.dumps({"summary": {"pass": 1, "fail": 0}}))
            (reports / "session-cleanup.json").write_text(json.dumps({"all_sessions_rejected": True}))
            full = {"scope": "FULL_REPORT", "stats": {"unexpected": 0}, "tests": []}
            compact = {"scope": "COMPACT_REPORT", "stats": {"expected": 27, "unexpected": 0},
                       "evidence_validation": {"passed": True}}
            (reports / "ui-summary.json").write_text(json.dumps(full))
            (reports / "ui-summary-compact.json").write_text(json.dumps(compact))
            with patch.object(module, "validate_ui_evidence", wraps=module.validate_ui_evidence) as validate, contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(module.assess(reports), 1)
                self.assertEqual(validate.call_args.args[0], full)
            (reports / "ui-summary.json").unlink()
            with patch.object(module, "validate_ui_evidence", wraps=module.validate_ui_evidence) as validate, contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(module.assess(reports), 1)
                validate.assert_not_called()

if __name__ == "__main__":
    unittest.main()
